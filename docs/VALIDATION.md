# ADui SCADA · 文档校验机制

> 2026-11-27 原生收敛： PR #249：Windows 28+64+65=157 项全部通过，621 文件格式化、459 文件无警告/类型错误，中文检查486文件、文档97份；真实 PG19 只读烟测四项原生标志均 true，指纹与 12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释保持一致，退出 0。验收 HEAD `567ca65e392db29c16abf61106df444abad1c120`。后续删除旧数据库路径的分支尚未通过 Windows 构建、测试、依赖锁刷新或真实烟测。

> 2026-11-27 最新决策：维护者已删除旧开发数据库环境，停止历史迁移接管及专用实例实验。后续以 [ADR-0073](adr/0073-prisma8-fresh-install.md) 为准；下文旧实验记录仅供追溯，不是当前验收前置条件。

## 执行

```powershell
pnpm run docs:check
# 或
node scripts/validate-docs.mjs
```

脚本仅使用 Node.js 内置模块，无额外依赖。

## 自动检查范围

1. 核心文档、ADR 和脚本是否存在。
2. Markdown 相对链接路径是否存在。
3. 需求表中 FR-NNN / NFR-NNN 编号是否重复。
4. ADR 文件编号、状态是否有效。
5. `skills-lock.json` 的技能是否有对应 `.agents/skills/<name>/SKILL.md`。

错误显示文件及原因，退出码非零。外部 URL、Markdown 锚点语义、实际图片/图表渲染不在此脚本范围。

## 必须进行的人工或运行验证

需求与 SDD 是否语义一致、Mermaid 是否正常渲染、代码与命令能否执行、Skills 的许可及安全性、工业协议兼容、控制写入边界、性能与现场认证，均不能由文件存在性检查证明。

文档、需求编号、Skills 或 ADR 结构变化时同步更新脚本与本说明；CI 只有在实际测试和维护条件具备后再配置。

## 编辑器浏览器几何和交互检查

`pnpm run test:browser` 是独立的本地浏览器冒烟检查，不属于 `pnpm run ready` 默认链路。需要启动 React/Vue 开发服务器并安装 Chrome/Edge；测试使用隔离浏览器数据，不访问生产设备。详见 [Harness](HARNESS.md) 的 V0.2 浏览器交互回归小节。

## V0.3 第三批：本地版本仓储检查范围

除既有 `pnpm run ready` 质量链外，新增 `packages/draft-storage/test/indexeddb-version.test.ts` 验证实际 fake-indexeddb 事务并发、历史不覆盖、数据库重新打开、工程隔离、列表分页、数据库损坏与哈希校验。测试使用工作区现有 `dexie@4.4.7` 和 `fake-indexeddb@6.2.8`，不新增依赖。正式端到端服务器存储、运行时发布指针、RBAC 及 Tauri 仍不在本批验证范围。

## V0.3 第四批：本地历史版本 UI 验收

`pnpm run test:versions` 独立于 `ready`，沿用无新依赖的 Chrome/Edge DevTools Protocol；要求 React/Vue 开发服务器同时运行。测试会使用临时隔离浏览器数据目录创建真实 IndexedDB 历史，检查历史版本恢复的确认与取消分支、JSON 无损恢复及两次版本创建后的倒序列表。另用共享 Core 的 `project-version-compare.test.ts` 覆盖 4 种内容比较边界。手动核对当前浏览器自动保存的停写和版本历史持久性；正式发布/回滚未纳入此批。

## V0.3 第五批：浏览器恢复与异常回归

新增 `test:versions:safety` 基于真实浏览器、实际 IndexedDB 草稿，验证恢复过程中自动保存不会覆盖历史、历史恢复不会覆盖草稿、刷新后版本仍存、不同 Origin 隔离和存储异常可观察且可恢复。测试以隔离浏览器目录启动，不访问真实用户数据；模拟 `IDBFactory.open` 权限失败并在 `finally` 还原。另新增 Core 自动保存会话停写等待与失败回收测试，运行 `ready` 后需单独启动 React/Vue dev 服务执行浏览器验收。自动化覆盖不等于跨设备/正式服务端版本管理验证。

## V0.3 第六批：并发与重试边界

Core 新增两项自动保存会话回归：停写必须等待正在执行的事务并取消尚未开始的排队写入；暂时写入失败可通过新的同会话调用重试，修订号不提前推进。Dexie 新增两项 `fake-indexeddb` 事务回归：已有修订号的两个实例竞争时仅一个成功；保存与清除并发时不能双成功，清除重建也不复用旧修订号。

以上是**模拟仓储实例和事务的自动化回归**，不等于真实双标签页浏览器测试。仍需在工作区实际运行 `pnpm run ready`，不能预先宣称通过；不替代真实配额异常、Tauri WebView2 或跨设备验证。

## V0.3 第七批：真实双标签页浏览器验收

`pnpm run test:multitab` 需要两套 Web 开发服务器和 Chrome/Edge，同时在同一个临时 profile 内打开两个真实同源标签页；测试用 DOM 操作与 IndexedDB 只读回查区分“当前画面”和“真正提交的草稿”。覆盖 BroadcastChannel 通知、无广播时 CAS 拒绝覆盖、清除重建的修订号水位、模拟 IndexedDB 草稿对象仓库 `put()` 写入失败及恢复。React 与 Vue 分别执行，不在两个不同 Origin 间共享数据库。失败必须返回非零退出码。**测试代码与静态语法验证不能替代 Windows 真实浏览器实测**；不包含真实浏览器配额耗尽、Tauri/工业现场安全认证。

## V0.3 第八批：服务端工程请求边界

`packages/core/test/server-project-contract.test.ts` 验证普通对象与字段白名单、首次/更新预期修订号、工程 ID 路由一致性、严格当前 Schema、独立工程副本、UTF-8 2 MiB 上限和客户端伪造身份字段拒绝。该校验不能证明服务端已经实现身份认证、项目授权、数据库 CAS、审计或发布；现有 NestJS 不开放相关工程 API。新增 2 项 NestJS E2E 验证当前工程版本 GET/POST 路由仍返回 404，防止在认证和数据库尚未落地时意外开放接口。需执行 `pnpm run ready` 并检查实际结果。

## V0.3 第九批：服务端权限与 PostgreSQL 方案边界

`apps/server/src/projects/project-access-policy.spec.ts` 随根 `pnpm run test:unit` 执行，检查可信主体、工程范围、显式权限、默认拒绝与跨租户/工程/主体负例。原有 4 项 NestJS E2E 仍应确保未开放的工程版本读写和设备写入接口返回 404。ADR-0041 的候选 PostgreSQL DDL、事务 CAS 与成功审计规则目前仅做设计审查，**没有实际数据库、迁移、事务冲突测试或真实身份认证**；`pnpm run ready` 不能证明这些生产能力已实现。

## V0.3 第十批：Prisma PostgreSQL 配置与真实迁移

采用 Prisma ORM 7.10.1 稳定版和独立 PostgreSQL。完成 `pnpm install` 后，`pnpm run db:validate` 检查 Prisma 模型；`pnpm run db:generate` 生成服务端专用客户端。数据库迁移只能在明确核对 `SCADA_DATABASE_URL` 指向隔离本地实例之后执行 `db:migrate:deploy`，再检查 `db:migrate:status`。首次 SQL 迁移含 Prisma Schema 未声明的 PostgreSQL CHECK 约束，应核对实际库中的约束和 Schema 漂移，不能直接把文件存在解释为真实迁移通过。现有 323 项单测和 4 项 E2E 只是第九批验收基线，本批需重新执行；真实并发 CAS 和审计一致性待后续实现。

## V0.3 第十批：Prisma 生成目录排除规则回归

`pnpm run db:generate` 会在 `apps/server/src/generated/prisma/` 生成第三方自动维护的 TypeScript 和英文注释。中文检查、Format 和 Lint 必须只排除该**精确生成目录**，不能全局跳过 `generated` 目录或任何项目自有注释、异常与日志。`.env.example` 中注释形式的 `# SCADA_DB_PORT=5432` 属于环境变量示例，不应误判为英文文案。Windows 与 POSIX 路径分隔符均需支持；完整验证仍以维护者 Windows 的 `pnpm run ready` 为准。

## V0.3 第十批：开发 PostgreSQL Compose 与 Prisma URL 一致性

本地 PostgreSQL Compose 使用子目录 `deploy/docker/compose.postgres.dev.yaml`。根命令 `db:dev:up/down` 必须显式传入 `--env-file .env`，避免 Compose 基于首个 `-f` 文件目录选择错误的环境文件。环境配置脚本要求 `.env.example` 默认端口与配置契约匹配；当本地 `.env` 提供 `SCADA_DATABASE_URL` 时，须验证 PostgreSQL 协议、DB 主机、端口、库名、账号及密码和单独配置字段一致，**错误输出不能泄漏 URL 或密码**。当前本地 PostgreSQL 映射端口为 15432，`SCADA_DATABASE_URL` 必须指向该端口。仓库静态校验不代表 Docker 实际启动和 Prisma 数据库迁移完成。

## V0.3 第十一批：Prisma 事务仓储两级测试

普通 `pnpm run ready` 新增 14 项模拟数据库事务单测，验证无身份/无授权、请求白名单、过期 CAS、事务调用顺序、审计异常传播、安全整数上界及已授权版本读取时的 SHA-256/元数据复核。**模拟对象不能证明 PostgreSQL 真正加锁或回滚。**

另外提供 `pnpm run test:db` 的 5 项 PostgreSQL 集成测试，严格要求显式 `SCADA_TEST_DATABASE_URL`，URL 主机必须为本地回环、数据库名必须为 `adui_scada_test`；不自动创建/迁移数据库。真实测试包括持久化版本/审计、同一预期修订号并发双写仅一项成功、跨租户隔离、完整读取、摘要篡改拒读。权限撤销与保存竞态、数据库异常回滚、断网、RLS 与性能压力测试仍待后续专项实现/验证。

## 第十一批补充：Prisma 与 PostgreSQL 中文注释验收

- `apps/server/src/database/prisma-schema-comments.spec.ts` 自动遍历全部 Prisma `model`、属性及关联关系，检查每个模型和属性的中文 `///` 文档注释；同时从版本化 Prisma 迁移中核对每个业务表和物理字段的中文 `COMMENT ON`。未来新增字段或模型遗漏注释时，应使普通 `pnpm run ready` 检查失败。
- 真实数据库测试查询 PostgreSQL `obj_description` / `col_description`，验证四张业务表和全部字段的中文注释已经被迁移写入。测试必须在 `adui_scada_test` 隔离库中运行，迁移应用前不应误判通过。
- 检查 `vp check` 已消除 7 处缺少 Mock 泛型的警告；`pnpm run ready` 和新增迁移仍须维护者 Windows 实际执行，不能以模拟检查替代。
- 不修改已生效的 `20261112000000_init_scada_projects`，新增 `20261112170000_add_chinese_table_comments` 为纯注释迁移，不影响现有业务数据。

## 第十一批补充：共享 Core 与 NestJS NodeNext 兼容

验证 `pnpm run build:core` 生成 Core 的 Node ESM `dist/index.js` 和类型声明 `dist/index.d.ts`，且编译后相对路径为 `.js`。在 `pnpm run typecheck:server` 中确保 NestJS 不将 Core 源码作为带显式 `.ts` 后缀的外部 TS 文件重新编译，拒绝 `TS5097` 与 `TS6059`。独立 `pnpm run build:server` 确保 NestJS `rootDir` 不被工作区外源码污染；React/Vue 原始类型检查和构建仍须通过。Docker 最终层须包含 Core `dist/`，不能依赖旧 `src/` 路径。此配置修复不代表新的数据库迁移或隔离并发事务测试已经运行。

## V0.3 第十二批：真实安全失败路径与容器验收

- `pnpm run ready`：预计 340 项常规单测、4 项 NestJS E2E，必须保留 Vue/React/Core、Prisma Client、NestJS 类型与构建、中文文案、格式和文档校验。
- `pnpm run test:db`：预计 9 项隔离 PostgreSQL 真库测试；新增审计 `CHECK` 约束失败的完整回滚（版本、head 和成功审计均无残留，原修订号可重试）、工程行锁下撤销授权后保存拒绝、连接不可达失败及资源释放。严格保留 `SCADA_TEST_DATABASE_URL` 的本机 `adui_scada_test` 守卫。
- `pnpm run test:docker:server`：构建仅用于本地验证的服务端镜像，容器运行强制 `--network none`、无宿主端口映射；验证 Core/Prisma 模块加载、健康路由与未开放业务接口的 404。**不运行 Docker 生产发布或设备写入**。
- 后续需继续补充双向授权竞态压力测试、数据库崩溃/恢复、长期连接池监控、RLS、备份恢复和生产镜像供应链校验。本次没有实现认证 Guard，也没有提交数据库迁移。

以上新测试未实际执行，结果须根据维护者 Windows 终端输出更新。

## V0.3 第十三批：可信身份前置能力验收

普通 `ready` 预计 350 单测和 5 项 E2E，覆盖 32 字节高熵令牌只存摘要、无效/停用主体拒绝签发、会话过期/撤销、异常 Bearer 请求头拒绝、服务端主体写入请求上下文、工程 ACL 默认拒绝、跨租户和精确操作权限。现有完整 Vue/React/Core 与 NestJS 类型/构建不可回退。

隔离 `adui_scada_test` 在应用新迁移后预计 11 项 PostgreSQL 测试，新增令牌摘要持久化与即时撤销、主体禁用与过期。完整业务表和字段中文注释继续由 Prisma 模型静态测试与 SQL 元数据查询覆盖；新迁移不覆盖历史迁移。容器测试确保登录/签发路由仍未开放。

所有新增测试尚需 Windows 实测。未覆盖密码/OIDC 登录、生产 TLS、令牌被盗响应、MFA、身份审计、长期会话清理、Redis 分布式限流及生产工业安全认证。

## V0.3 第十四批：结构化日志、OpenAPI 与 Helmet 安全回归

上一批维护者已在 Windows 实测 `ready` 350 项普通单测、5 项 E2E、隔离 PostgreSQL 11/11 和 Docker 服务端烟测通过。第十四批新增 4 项 Pino 日志配置单测（含测试运行器 Pretty Transport 隔离）、2 项 Swagger 访问策略单测以及 3 项 E2E（Helmet/请求 ID、Swagger 默认 404、仅本机显式开启且只描述健康接口），实测 **356 项常规单测、8 项 E2E**；真实数据库逻辑未修改，原有 **11 项隔离回归**未在本批重新执行。

2026-11-13 Windows 已通过 pnpm 12.18.0 生成并提交锁文件。首轮 `ready` 静态检查无警告、单测 355/355，但 E2E 的 `beforeAll` 超时导致整条链路中断。排除测试环境 Pretty Transport 后，维护者再次实测：单独 `pnpm run test:e2e:server` **8/8 通过、退出码 0**；完整 `pnpm run ready` **退出码 0**，包含单测 **356/356**、E2E **8/8**、格式文件 **219/219**、100 个受检代码文件零错误/警告、62 份 Markdown 静态检查以及 React、Vue、NestJS 构建通过。本批 Docker 隔离镜像烟测已在上一轮实测退出码 0。

仍待开展的生产安全审计包括：真正登录事件持久化、异常访问告警、日志脱敏压力与攻击输入回归、跨节点请求追踪、日志保留与删除策略、CSP 针对前端的细化、生产 TLS 与真实身份提供方。

### 第十四批 E2E 初始化修复补丁

本次补丁排除 Vitest 测试环境的 `pino-pretty` 工作线程，并为实际日志选项补充测试断言。Windows 修复后单元测试 **356/356**、单独 E2E **8/8**、完整 `ready` **退出码 0**。现象已消失，未提高 hook 超时；这证明补丁后验收成功，不等于获得了导致此前超时的独立性能剖析证据。

## V0.3 第十五批：启动配置与 Pino 环境时序安全回归

第十四批 Windows 基线为 356/356 项单测、8/8 项 NestJS E2E 和 `pnpm run ready` 退出码 0。本批新增 5 项启动配置单测；维护者已在 Windows 实测 **361/361 单测、8/8 NestJS E2E**，完整 `pnpm run ready` **退出码 0**。

`apps/server/src/config/server-startup.config.spec.ts` 验证本机默认监听、SCADA 专用配置优先于通用配置、端口上下界、非法监听地址拒绝，以及文档在生产和 0.0.0.0 监听下保持关闭。根 `env:check` 增加静态加载顺序校验，防止回退为环境变量尚未加载就静态初始化 `AppModule`。运行 `vp check`、`pnpm run env:check`、`pnpm run ready`，并按需进行独立 `pnpm run test:docker:server` 验证。

2026-11-13 Windows 验收记录：依赖 Catalog、共享配置、环境变量和中文文案检查通过；`vp check` 检查 **222 个文件格式全部正确**，102 个源文件无警告、Lint 错误或类型错误；Prisma Client 7.10.1 生成、React/Vue/Server 类型检查及构建通过；27 个测试文件共 **361/361 单测**，NestJS E2E **8/8**，63 份 Markdown 文档静态检查通过；`ready` 最终退出码 **0**。独立 `pnpm run test:docker:server` 完成镜像构建和隔离运行，退出码 **0**，健康接口正常且未开放的工程/设备接口继续返回 404。新增配置修改不涉及数据库；本批未单独运行 `pnpm run test:db`，也不代表真实工业现场或生产认证已完成。以上结果来自维护者提供的 Windows 终端与 Docker 日志，记录性文档提交后仍建议复验 `vp check`、`pnpm run docs:check`。

## V0.3 第十六批：身份 Guard 安全事件诊断与脱敏验收

第十五批 Windows `ready` 基线为 361/361 单测、8/8 NestJS E2E。第十六批新增 `scada-security-audit.spec.ts` 的 4 项白名单/非法事件/恶意输入测试与 `scada-identity.spec.ts` 的 2 项 Guard 审计测试，Windows 已实测 **367/367 项单测** 和 **8/8 项 NestJS E2E**，完整 `pnpm run ready` 退出码 **0**。验证必须确认完整令牌、Authorization、Cookie、请求体、项目路径、主体信息和动态异常对象均无法进入安全审计记录；授权拒绝 HTTP 状态和未开放 API 的 404 不变。

2026-11-13 Windows 验收：`vp check` 检查 **225 个文件格式正确**、104 个受检代码文件零警告、零 Lint 错误及类型错误；28 个单测文件 **367/367**、NestJS E2E **8/8**、Prisma Client 7.10.1 生成、Vue/React/NestJS 类型检查与构建、64 份 Markdown 静态检查完成；完整 `ready` 退出码 **0**。独立 Docker 构建成功，`pnpm install --frozen-lockfile` 和服务端构建正常；容器隔离烟测验证健康接口及未开放工程和设备接口，**退出码 0**。

此阶段的事件只写安全白名单诊断日志，不含归责必需的可信主体，不依赖真实数据库；旧隔离 PostgreSQL 11 项测试与本批实现无直接数据模型关联，未重新执行不得称为通过。正式身份审计持久化、日志失败处置、保留和风险告警仍待后续专项验证。

## V0.3 第十七批：Zod 与 NestJS 12 原生 Standard Schema 验收

第十六批 Windows 基线：367/367 单测、8/8 E2E、完整 `ready` 退出码 0，Docker 独立隔离烟测通过。

**本批第一次 Windows 实测失败**（2026-11-13）：Catalog 检查 51 项、文案检查 131 个文件、`vp check` 格式 227/227、105 个受检文件零警告或错误，类型检查通过；普通单测阶段 370 项通过、1 项失败，另有一套件导入报错，因此 `ready` 中断，未执行该轮 E2E、文档检查和全部构建。失败原因：

1. `server-startup.config.spec.ts` 测试非法 `null` 值时，旧实现 `??` 将其当作未配置，错误回退到默认端口。已改为仅在环境值为 `undefined` 时回退，确保 `null` 进入 Zod 校验并按固定中文消息拒绝。
2. `nest-zod-integration.spec.ts` 在 `@ZSerialize` 的 OpenAPI Schema 生成阶段导入失败（`TypeError: Property description must be an object: undefined`）；上游缺少继承的 `safeParse` 属性描述符恢复保护，且官方发行包 Peer 未声明支持 NestJS 12。已撤销该测试及 `nest-zod` 依赖声明，替换为 NestJS 12 官方 Standard Schema 集成测试。

**修复后已完成 Windows 验收**：保留 `zod@4.6.7`，新增 4 项启动配置回归及 4 项只在测试模块注册的 `standard-schema-integration.spec.ts`。维护者实测普通单测 **375/375 项**、NestJS E2E **8/8 项**，完整 `pnpm run ready` **退出码 0**。测试覆盖非法环境值、优先级、中文错误不泄密、`StandardSchemaValidationPipe` 请求体/查询转换、`StandardSchemaSerializerInterceptor` 响应字段过滤及 Swagger 12 文档。

维护者已通过 pnpm 重新生成并推送 `pnpm-lock.yaml`，GitHub 核对确认锁文件不再包含 `nest-zod`，仅保留 Zod 4.6.7。修复后 Windows：依赖检查 11 个清单/50 项 Catalog、中文文案检查 131 个文件，`vp check` 格式 **227/227**、105 个受检源文件无告警/错误，29 个测试文件 **375/375 单测**、NestJS E2E **8/8**、65 份 Markdown 静态检查，React/Vue/NestJS 类型检查与构建全部通过，`ready` **退出码 0**。独立 `pnpm run test:docker:server` 构建通过，包含 `pnpm install --frozen-lockfile`，容器内健康接口为 200、未开放工程/设备接口保持 404，Docker **退出码 0**。本批未重新运行 PostgreSQL 真库回归，也未进行工业现场验证；记录性文档更新后建议复验 `vp check` 与 `pnpm run docs:check`。

## V0.3 第十八批：HTTP 存活和就绪探针验收

第十七批维护者 Windows 基线：**375/375 单测、8/8 NestJS E2E**、完整 `ready` 退出码 0，Docker 隔离镜像烟测退出码 0。本批新增 3 项 `HttpReadinessIndicator` 单测，NestJS E2E 新增 2 项；**2026-11-13 Windows 实测 378/378 单测（30 个文件）、10/10 E2E**，完整 `pnpm run ready` **退出码 0**。

验证重点：`GET /health` 仍为 200 且响应完全不变；`GET /health/ready` 仅在 HTTP 应用完成初始化时返回 200、禁止缓存，返回 `http.status="up"`、`scope="http"`、`dependencies="not_checked"`；生命周期转入关闭时就绪接口返回 503，但存活接口不修改。Swagger 受控本机开发文档包含新探针，生产文档依然不可访问。Docker `--network none` 烟测验证服务端可加载 `@nestjs/terminus` 且探针可正常响应，未开放工程/登录/设备写入继续保持 404。

**实际验收记录**：维护者已在 Windows 用 pnpm 正式更新并提交 `pnpm-lock.yaml`，远程 PR #40 已核实包含 `@nestjs/terminus@12.1.0`。Catalog 11 个清单/51 项依赖、中文文案检查 134 个文件、`vp check` 231 个文件格式正确且 108 个检查文件无告警/错误；Vue/React/NestJS 类型检查及构建通过、Prisma Client 7.10.1 生成正常、66 份 Markdown 静态检查通过。独立 Docker 镜像构建包含 `pnpm install --frozen-lockfile` 且成功，`--network none` 容器烟测确认 `/health`、`/health/ready` 均返回 200，未开放的 Swagger/工程/登录/设备接口仍返回 404，**Docker 退出码 0**。E2E 日志中的 Terminus `Health Check has failed!` / HTTP 503 来自**主动模拟关闭流程的负面测试**，10/10 均通过，不能误记为程序故障。PostgreSQL 真库、Redis 及工业现场设备仍未在本批验证；验收后只追加文档，建议最终复查 `vp check` 与 `pnpm run docs:check`。

## V0.3 第十九批：HTTP 请求接收边界与关闭阶段防护

基线：第十八批 Windows `ready` **378/378 单测、10/10 NestJS E2E、退出码 0**，Docker 镜像冻结安装及 `--network none` 隔离烟测退出码 0。本批新增 3 项 `http-server-policy.spec.ts` 单测、2 项 `http-server-policy.e2e-spec.ts`；维护者 Windows 实测 **381/381 单测（31 个文件）、12/12 E2E（2 个文件）**，完整 `pnpm run ready` **退出码 0**。

验收关注：Node `Server` 请求头/完整请求接收时限、Keep-Alive 空闲和 Header/Socket 请求数量确实固定且非零；`server.timeout` 未被配置成全局响应超时。NestJS 启动选项明确 `return503OnClosing:true`、不启用强制销毁连接。E2E 使用 `ShutdownBarrier.onModuleDestroy()` 持有关闭过程，验证新请求收到 503、`Connection: close`；`finally` 必须释放屏障并等待应用关闭，不能残留端口或句柄。Docker 使用相同的正式配置验证 Server 属性，原健康接口 200、Swagger 默认不可见、未开放业务接口 404。

仅检查 HTTP 入口保护，不表示生产网络的反 DDoS、限流、Nginx 摘流、Linux SIGTERM 超时排空、SSE/WS 断线重连或工业网关事务已验证。Windows 对 SIGTERM 的限制使本批采用 `app.close()` 验证原生关闭生命周期；真实 Linux 容器信号回归和 PostgreSQL 真库测试均未在本批执行。E2E 中 Terminus 的 `Health Check has failed!` 与 HTTP 503 是此前就绪探针主动模拟关闭的**预期负面测试**，12/12 E2E 全部通过。

第十九批没有新增依赖，`pnpm-lock.yaml` 和 Catalog 不发生修改。维护者 Windows 已完成依赖/配置/环境/中文文案检查（11 个 Manifest、51 项 Catalog、137 个自有文件），`vp check` **235/235 文件格式正确、111 个受检文件零警告或错误**，Core 构建与 React/Vue/服务端 TypeScript 检查通过，Prisma Client 7.10.1 正常生成、67 份 Markdown 静态检查通过、Web 双端及 NestJS 均构建通过，完整 `ready` **退出码 0**。独立 Docker 镜像冻结安装及服务端构建成功，隔离烟测验证 HTTP 资源与关闭策略已加载、健康/就绪返回 200、未开放工程/设备接口仍为 404，**Docker 退出码 0**。本轮没有真正验证 Linux SIGTERM 或工业现场。记录性文档更新后建议仅复查 `vp check` 与 `pnpm run docs:check`。

## V0.3 第二十批：Linux Docker 正式进程 SIGTERM 退出验收

第十九批基线：Windows `pnpm run ready` **381/381 单测、12/12 E2E、退出码 0**，独立 Docker `test:docker:server` 退出码 0。本批不增加 Vitest 测试文件、不新增依赖，预计普通单测 **381**、E2E **12**，待维护者实际复验。新增的信号回归位于 Docker 构建后的第二阶段，不能只执行 `ready` 就宣称第二十批全部通过。

Docker 隔离测试应依次验证：

1. 已有容器模块加载、HTTP 安全、健康/就绪 200、未开放 API 404，继续通过。
2. `--network none`、无端口映射的正式服务端容器作为 Node PID 1 启动；`docker exec` 在容器回环接口等待 `/health/ready` 200，确认 `/health` 200、设备写入 404。
3. `docker stop --signal SIGTERM --timeout 10` 向真正的 Linux PID 1 发送信号，`docker inspect` 核对退出码 **0**，排除超时 SIGKILL 或清理失败。
4. `finally` 中强制移除测试容器，测试失败后也不得遗留后台容器；任何阶段失败必须使根脚本退出非零。

`enableShutdownHooks([], { useProcessExit: true })` 与原默认 143 退出码语义不同，已经在 ADR-0052 明确；不能通过放宽退出码断言取代真实测试。本批没有验证在途事务排空、Linux 编排滚动升级、SSE/WS 或工业网关联锁。

维护者首次 Windows 和 Docker 实测（本机 Swagger 启动日志追加之前）均已通过：Catalog 11 个清单、51 项依赖，`vp check` **237 个文件格式正确、112 个受检文件零告警/错误**；31 个测试文件 **381/381 单测**、2 个 E2E 文件 **12/12 E2E**，68 份 Markdown 检查及 Web/Server 类型检查与构建均成功，完整 `pnpm run ready` **退出码 0**。独立 Docker 构建冻结安装成功，原隔离烟测通过；新增正式 Node PID 1 Linux 容器接收 SIGTERM 并以退出码 **0** 正常结束，Docker 根命令 **退出码 0**。此前 Terminus 503 日志仍为故意模拟关闭的成功负面测试。

**后续增量变更（待重新验证）**：根据维护者要求，在 Swagger 仅本机显式启用的情况下，NestJS 完成监听后使用 Pino 输出 `http://127.0.0.1:<port>/api/docs`。将 `api/docs` 路由路径复用为常量，新增 2 项普通单测，预期最新版普通单测 **383 项**、E2E **12 项**；新代码尚未实际重新运行。必须再次执行 `vp check`、`pnpm run ready`、`pnpm run test:docker:server` 并核对退出码，不能将上轮 381/381 结果当作最新 383 项测试已通过。文档默认关闭、生产与非回环禁用策略不变，禁止在日志输出密钥或设备信息。

## V0.3 第二十一批：本机只读 Tag 演示接入验证（Windows / Docker 已通过）

本批以已合并的第二十批为基线，保留 HTTP 安全头、Swagger 默认关闭、完整 `ready` 和 Linux Docker SIGTERM 测试。新增 2 项启用策略、4 项共享模拟服务测试、1 项正式默认模块 404 E2E、4 项本机演示模块 E2E。维护者 2026-11-13 Windows 实测：**389/389 单测（33 个测试文件）、17/17 NestJS E2E（3 个测试文件）**；此前 `vitest(expect-expect)` 警告修复后，`vp check` **245/245 个文件格式正确、119 个受检文件零警告/零错误**。

应重点确认严格的三条件白名单（独立开关 true、非 production、127.0.0.1）；默认 AppModule 真实不存在 `/api/dev/demo/*` 路由；显式开发模块只含已标注为模拟的工程、Tag 快照和 SSE；Swagger 本机 OpenAPI 不出现身份签发、工程版本或设备写入能力；TagStore 初始快照及 delta、断线 STALE 与恢复时 sequence 单调递增、客户端取消订阅与模块关闭定时器清理。

完整 Windows `pnpm run ready` **退出码 0**：11 个 Manifest / 51 项 Catalog 依赖检查成功，中文文案检查 145 个自有文件，Prisma Client 7.10.1 生成成功，Core、React/Vue、Draft Storage、NestJS 类型检查及构建通过，**69 个 Markdown 文件**静态检查成功。独立 Docker 镜像构建包含 `pnpm install --frozen-lockfile` 和服务端构建；隔离烟测中存活与 HTTP 就绪探针 200，未开放的工程/工业设备接口保持 404；正式 Node PID 1 容器接收 Linux SIGTERM 后退出码 **0**，`pnpm run test:docker:server` **退出码 0**。E2E 中 Terminus `Health Check has failed!` / HTTP 503 是模拟关闭状态的**预期负面测试**，17/17 E2E 通过，并非非预期故障。

本批没有执行 PostgreSQL 真库回归、工业现场验证或手工交互式浏览器 Swagger/SSE 验证；自动化 E2E 已覆盖模拟工程、Tag 快照、只读 Swagger 路由、SSE 首条 snapshot 与关闭连接。记录性文档更新在上述实测之后，建议最新 HEAD 复查 `vp check` 和 `pnpm run docs:check`。

## V0.3 第二十二批：Runtime 数据源抽象与会话隔离（Windows / Docker 已通过）

第二十一批维护者 Windows 基线为 **389/389 单测（33 文件）**、**17/17 NestJS E2E（3 文件）**。第二十二批新增 4 项 `tag-source.test.ts` 与 7 项 `tag-source-runtime.test.ts`，维护者在 Windows 已实测 **Runtime 专项 21/21（3 文件）、全量单测 400/400（35 文件）、NestJS E2E 17/17（3 文件）**，全部通过。此前 `erasableSyntaxOnly` 的 TS1294 参数属性报错已修复；独立 `vp check` 和完整 `ready` 内的检查均显示 **249 个文件格式正确、122 个源文件无类型/Lint 警告或错误**。

重点验收固定同源路由预设与拒绝外部 URL、工程 HTTP/Content-Type/AbortSignal、snapshot→delta 共享协议校验、断线 STALE/新 snapshot 恢复、首次 delta 拒绝、非法消息关闭连接、stop 中止请求、旧代次回调隔离、同步订阅错误回收。生产默认 Nest API、Vue/React Web 默认 `/demo`、Tauri 离线模拟均保持不变；不新增设备写入、认证接口或外网接入。

维护者 Windows **完整 `pnpm run ready` 退出码 0**：11 个 Manifest / 51 项 Catalog 依赖检查通过，中文文案检查 148 个自有文件，Prisma Client 7.10.1 生成成功，Core、Vue、React、Draft Storage、NestJS 类型检查与构建通过，**70 份 Markdown** 静态检查通过。独立 Docker 镜像执行 `pnpm install --frozen-lockfile` 和服务端构建，隔离 HTTP 烟测的健康/就绪接口正常，未开放工程及工业设备接口仍为 404；正式 Linux Node PID 1 接收 SIGTERM 后退出码 0，**`pnpm run test:docker:server` 退出码 0**。E2E 中 Terminus `Health Check has failed!` 和 HTTP 503 是预期关闭状态负面测试。Docker 验证的是既有服务端安全与关闭机制，不应当作 Runtime 本身的容器端到端测试。

本批**未验证** PostgreSQL 真库、工业现场、生产鉴权、SSE 并发背压、浏览器切换到 Nest 数据源，也没有收到人工 Vue/React 页面断连演练记录。验收文档补写后建议重新执行 `vp check` 和 `pnpm run docs:check`，不能把本次记录性提交当作已重跑质量链。

## V0.3 第二十三批：SSE 具名心跳与 Tag 数据静默回归（Windows / Docker 已通过）

本批从维护者已实测的第二十二批 **400 单测、17 NestJS E2E** 基线出发，新增 5 项 SSE 适配器测试、3 项 Runtime 数据质量测试、1 项 NestJS SSE 心跳资源测试。维护者 2026-11-13 Windows 实测：**Runtime 专项 29/29（3 个文件）、Server 专项 79/79（16 个文件）、全量单测 409/409（36 个文件）、NestJS E2E 17/17（3 个文件）**。此前新增的 SSE 控制器测试中 Vitest Mock 泛型和 NestJS MessageEvent 类型问题已修复；`vp check` 检查 **251 个文件格式正确、123 个受检文件零警告、零错误**。

验证范围：原独立 SSE 与 NestJS 本机受控 SSE 具名 heartbeat 每 5 秒发送、停机/取消订阅清理；适配器保持固定同源路由和既有 EventSource 原生重连，15 秒完全静默后强制新建流，禁止旧流消息；Runtime 只有收到通过 Core 校验的非空快照或被 TagStore 接受的新序列增量才刷新 12 秒数据时钟，上游 STALE、空 delta、重复旧序列、断线及数据沉默不能展示伪造 GOOD，恢复后按序列号和新会话快照重新计算状态。原 8 秒数据暂停保留，正常心跳不会错误取消过期质量。

维护者 Windows **完整 `pnpm run ready` 退出码 0**：11 个 Manifest、51 项 Catalog 依赖检查通过；中文文案检查 149 个自有文件；Prisma Client 7.10.1 生成成功；Core、Vue、React、Draft Storage、NestJS 类型检查与构建均通过；**71 个 Markdown** 文档静态检查通过。独立 Docker 构建执行 `pnpm install --frozen-lockfile` 与 NestJS 构建，隔离烟测验证存活/就绪接口 200、工程及设备写入等未开放接口 404；正式 Linux Node PID 1 接收 SIGTERM 后正常退出码 **0**，`pnpm run test:docker:server` **退出码 0**。E2E 中 Terminus `Health Check has failed!` / HTTP 503 是主动模拟关闭的预期负面用例，并非失败。Docker 验证的是服务端容器隔离与退出机制，**不等同于浏览器 Runtime 的真实 SSE 长连接测试**。

尚未收到人工浏览器心跳可见性、异常断线恢复演练记录；SSE 长时间压力、浏览器后台定时器节流、Nginx 反向代理、生产身份权限、PostgreSQL 真库和现场工业设备仍未验证。本次验收记录在上述实测后更新，建议最新 HEAD 复查 `vp check` 与 `pnpm run docs:check`；不能将记录性文档变更视为已重复执行全量质量链。

## 2026-11-13 · V0.3 第二十四批验证清单（Windows 自动化已通过）

- [x] 独立环境验证新增 `scripts/test-runtime-sse-browser.mjs` 可以通过 `node --check`；此检查只覆盖 JavaScript 语法。
- [x] `pnpm run test:runtime`：维护者 Windows 实测 32/32 通过（3 个文件），退出码 0；包含后台标签页恢复前台和多 Tag 独立质量恢复。
- [x] `pnpm run test:sse:browser`：维护者 Windows 实测 React（127.0.0.1:15173）和 Vue（127.0.0.1:15174）均输出心跳保活、Tag 过期、静默重连、资源清理通过；退出码 0。需保持本机 Demo、React、Vue 服务运行。
- [x] `vp check`：253 个文件格式正确、124 个受检文件零警告/零错误；`pnpm run docs:check`：72 份 Markdown 通过；完整 `pnpm run ready` 退出码 0，包含全量单测 412/412（36 文件）、NestJS E2E 17/17（3 文件）、双 Web/NestJS 类型检查与构建。
- [ ] Windows Chrome/Edge 人工后台标签页恢复以及 Nginx 代理断流现场演练。
- [ ] 真实高并发 SSE、生产鉴权、PostgreSQL 真库与工业网关现场验收；均不属当前原型完成范围。

本批测试脚本的故障注入只屏蔽 EventSource 回调而非真实网络报文；不能把浏览器脚本通过解释为代理断流、半开 TCP 和工业现场稳定性已经验收。详见 [ADR-0056](adr/0056-sse-browser-visibility-recovery.md)。

### 第二十四批首轮 Windows 反馈与定向修复（2026-11-13）

维护者实际执行 `pnpm run test:runtime`：**30/31 通过（3 个文件），退出码 1**，新增“后台标签页返回前台”用例在本地过期后收到 `sequence=2` 仍为 `stale`。经代码检查，原 Runtime 调用 `TagStore.markDisconnected()` 生成合成过期事件并递增序列，导致上游下一条真实递增序列与合成序列冲突。现修正为 **仅在 Runtime 展示层逐 Tag 标记过期**，旧上游序列不恢复、实际接受的新序列仅恢复对应 Tag，新增多 Tag 部分恢复回归；保留网络断连必须新 snapshot 的规则。

维护者实际执行 `pnpm run test:sse:browser`：预检查报告 `fetch failed`，**退出码 1**；未提供三项本机服务的运行日志，不能推定具体端口或代理根因。脚本现按根 `.env` 解析开发端口，分别检查页面和模拟工程接口，报错包含 URL、底层错误及必要启动命令。上述两项修复提交后 **尚未收到重新执行结果**，不得标记通过。维护者下次需分别在三个终端启动 Demo、React、Vue 后，再运行浏览器回归及 Runtime 单测，最后执行 `vp check`、`pnpm run docs:check` 和 `pnpm run ready`。

### 第二十四批第二轮 Windows 自动化复验（2026-11-13）

维护者上传的 15:32 左右实际测试日志确认：**本批原先两处阻塞均已消除**。

- `pnpm run test:sse:browser`：先检查 React `http://127.0.0.1:15173` 与 Vue `http://127.0.0.1:15174`，两端分别报告 SSE 心跳保活、Tag 过期、静默重连和资源清理通过；**退出码 0**。
- `pnpm run test:runtime`：**32/32 通过（3 文件），退出码 0**。此前 STALE 与上游 sequence 冲突已由共享 Runtime 展示层隔离解决，补充的多 Tag 独立恢复用例通过。
- `vp check`：**253 个文件格式正确**，124 个受检文件**无警告、Lint 或类型错误**。
- `pnpm run docs:check`：**72 份 Markdown 文件通过**。
- `pnpm run ready`：**退出码 0**。全量单元测试 **412/412（36 文件）**，NestJS E2E **17/17（3 文件）**；11 个清单/51 项 Catalog 依赖检查、9 个 TSConfig 共享配置检查、根环境和 LF 检查、150 个自有文件中文文案检查、Prisma Client 7.10.1 生成、Vue/React/NestJS 类型检查及构建成功。
- E2E 中 Terminus 的预期 HTTP 503 / `Health Check has failed!` 是故意模拟服务关闭的负面测试，**不是未通过项**；构建中的 Rolldown 性能分析提示也不是失败。

**边界：** 本次浏览器脚本在真实 Chrome/Edge 与原生 SSE 上运行，但故障注入仅屏蔽 EventSource 回调；没有验证真实 TCP 断网、Nginx 半开连接、高并发/背压、人工后台标签页节流、生产鉴权、PostgreSQL 真库、Docker 本批增量回归或工业现场。该次日志对应文档记录性更新前的已验收代码；本次更新文档本身尚未重新执行 `vp check` 和 `pnpm run docs:check`。PR #46 继续 Draft，等待维护者明确合并授权。

## 2026-11-13 · V0.3 第二十五批验收清单（待维护者执行）

- [x] 协作容器内 Node 内置测试器对隔离代码副本执行八项连接资源单测：**8/8 通过**（包括真实本机 HTTP 32 路、超额 503 与释放后重连）；这不是 Windows 仓库全量质量链结果。
- [x] `pnpm run test:sse:clients`：维护者 Windows 仓库实测 **8/8 通过，0 失败**，包含真实回环 HTTP 32 路上限、第 33 路 503、断开重入、背压及响应异常。
- [x] `pnpm run test:sse:network`：维护者 Windows 实测独立模拟服务 `127.0.0.1:14178/events`，六路快照、heartbeat、单路断开隔离与重新订阅通过，**退出码 0**。
- [x] `pnpm run test:sse:proxy`：修正 Docker Compose 根 `.env` 读取后，维护者 Windows 实测 React `127.0.0.1:18080/demo/events` 与 Vue `127.0.0.1:18081/demo/events` 均通过六路快照、heartbeat、断开隔离与重新订阅，**退出码 0**；Docker Demo/Server 为 Healthy。
- [x] `vp check`：257 个文件格式正确、127 个受检文件零告警/错误、退出码 0；`pnpm run docs:check`：73 份 Markdown 通过、退出码 0；`pnpm run ready`：退出码 0，全量 Vitest 412/412（36 文件）、SSE Node 8/8、NestJS E2E 17/17（3 文件），Vue/React/NestJS 类型检查及构建通过。
- [ ] 真实代理断网/半开、慢客户端长时负载、持续 32 路连接压力、Windows 长时间后台页恢复、生产认证、PostgreSQL 真库和工业现场：均未验证（短时 32 路 HTTP 上限与 503 已在 Node 回归中验证）。

本批固定 32 路/64 KiB 仅为本机模拟服务防护；直接网络烟测和 Docker Nginx 代理烟测不代表工业现场连接容量或生产容灾性能。参见 [ADR-0057](adr/0057-local-sse-capacity-and-proxy-validation.md)。

### 第二十五批首轮 Windows 格式/Lint 反馈与修复（2026-11-13）

维护者执行 `vp check --fix` 后报告 **0 个错误、9 个警告（127 个受检文件）**，同时提示格式修复已完成。警告均出自本批新增的两个测试文件：

- `examples/water-treatment/sse-clients.test.mjs`：8 次 `node:test` 顶层 `test(...)` 返回 `Promise<void>` 未显式处理，触发 `typescript(no-floating-promises)`；已统一修改为顶层 `await test(...)`，逐项等待测试完成，并保留全部断言和连接清理。
- `scripts/test-runtime-sse-network.mjs`：测试客户端对象的 `task: null` 使类型分析无法确认它是 Promise，触发 `typescript(await-thenable)`；现以 `Promise.resolve()` 初始化，随后赋值实际异步读取任务，`close()` 继续等待任务退出。

两个文件的修改后源码已做静态 JavaScript 语法解析；隔离环境也确认 `node:test` 返回可等待的 Promise，顶层 `await test` 会继续运行后续测试并准确报告失败。**修复后的 Windows `vp check`、`test:sse:clients`、`test:sse:network`、`test:sse:proxy` 和完整 `ready` 尚待维护者执行，不得将本轮 Lint 报告视为修复后通过。**

### 第二十五批 Windows Docker Nginx 代理端口漂移（2026-11-13）

维护者实际执行了 `pnpm run test:sse:clients`：Node 资源测试 **8/8 通过**；`pnpm run test:sse:network`：本机 `127.0.0.1:14178/events` 六路快照、具名心跳、单路断开隔离及重订阅通过，**退出码 0**。`pnpm run docker:demo:up` 已完成四个镜像构建，Demo 和 NestJS 容器为 Healthy，React/Vue 容器已启动。

但 `pnpm run test:sse:proxy` 在首个 React 代理入口 `127.0.0.1:18080/demo/events` 返回 **ECONNREFUSED，退出码 1**，没有运行到 Vue 代理。Docker Desktop 显示实际宿主机发布端口为 React `8080`、Vue `8081`；维护者根目录 `.env` 则配置 `18080`、`18081`。检查发现 Docker 演示脚本的 Compose 命令缺少显式 `--env-file .env`，且 `scripts/check-env-config.mjs` 与 Compose 内端口回退值同根模板存在漂移。

本批补丁仅修复 Docker 配置读取：演示栈 `up/down/logs` 与新增 `ps` 命令统一显式加载仓库根 `.env`；Compose 四组端口回退值同步为根 `.env.example` 默认值；`env:check` 强制验证脚本及四组默认值，防止再次静默降级到旧端口。**没有修改 SSE 服务、NestJS 或 Vue/React 业务代码，也未执行 Docker 或重启维护者计算机上的容器。**

维护者同步分支后，建议在仓库根目录执行 `pnpm run env:check`、`pnpm run docker:demo:up`、`pnpm run docker:demo:ps` 和 `pnpm run test:sse:proxy`；`docker:demo:ps` 的宿主机端口应分别显示 `127.0.0.1:18080->8080/tcp` 和 `127.0.0.1:18081->8080/tcp`。如仍不一致，需检查 PowerShell 是否存在 `SCADA_REACT_PORT`/`SCADA_VUE_PORT` 同名进程环境变量覆盖；切勿粘贴完整 `docker compose config --environment`，其中可能包含凭据。修复后的 Windows Docker Nginx 代理烟测、`vp check`、`docs:check` 和完整 `ready` 尚未实测。

### 第二十五批 Docker Nginx 双框架第二轮验收通过（2026-11-13）

维护者上传 PowerShell 实测：`pnpm run env:check` 检查根目录环境配置、LF 均通过；`pnpm run docker:demo:up` **四个镜像构建完成、四个容器启动**，其中 Demo/Server 为 Healthy。`pnpm run docker:demo:ps` 显示宿主机真实端口为 React `127.0.0.1:18080->8080/tcp`、Vue `127.0.0.1:18081->8080/tcp`，与根 `.env` 一致。

`pnpm run test:sse:proxy` 先访问 React `18080/demo/events` 再访问 Vue `18081/demo/events`，**两端均验证六路 snapshot、具名 heartbeat、单路断开不影响其他连接与重订阅，退出码 0**。这证实前一轮 `ECONNREFUSED` 的端口漂移问题已在本机修复；该实测验证的是运行中的 Docker Nginx 代理，未模拟真实网卡断开、代理半开或长时间高并发压测。

上一份 Windows 实测还确认 `test:sse:clients` **8/8** 与 `test:sse:network` **退出码 0**。**本次附件没有给出最新 `vp check`、`pnpm run docs:check` 或完整 `pnpm run ready` 日志，仍保持待验收状态**。本段验收记录提交后的文档/格式检查亦尚未执行；PR #47 继续保持 Draft，未经明确授权不合并。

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

## 2026-11-13 · V0.3 第二十六批 TCP SSE 故障与长连接验收清单（待维护者执行）

- [x] 协作环境 Node 原生 HTTP/TCP 故障代理模块隔离测试 **3/3 通过**：非法外部目标拒绝、普通 HTTP 透传、真实 SSE 下行字节阻断且 socket 保持开放、其他订阅继续接收、连接关闭后重订阅。
- [x] 新增 JS 文件及修改后的网络/浏览器脚本完成静态 JavaScript 语法解析，根 `package.json` JSON 检查通过；**这不等同于 Vite+ Lint 或真实浏览器运行通过**。
- [x] `pnpm run test:sse:fault:unit`：维护者 Windows 通过完整 `ready` 执行，**4/4 通过**，包含真实 Keep-Alive 重用后 SSE 分类与阻断回归。
- [x] `pnpm run test:sse:fault:browser`：维护者 Windows 实测 React、Vue 均打印真实 TCP 下行阻断、STALE、主动重连及连接回收通过，**退出码 0**。
- [x] `pnpm run test:sse:fault:proxy`：维护者 Windows Docker/Nginx 实测 React、Vue 均完成真实 TCP 下行阻断、STALE、主动重连和连接回收，**退出码 0**；测试进程未修改容器配置。
- [x] `pnpm run test:sse:soak` 和 `pnpm run test:sse:soak:proxy`：维护者 Windows 实测独立 Demo 及 Docker React/Vue 代理分别六路持续收到至少 12 次 heartbeat 和新 delta，断开与资源清理通过，**两个命令退出码均为 0**。
- [x] `vp check`：**260 个文件格式正确、129 个受检文件零告警/错误，退出码 0**；`pnpm run docs:check`：**74 个 Markdown 文件通过**；完整 `pnpm run ready` **退出码 0**，包含全量 Vitest 412/412（36 文件）、Node SSE 资源 8/8、Node 故障代理 4/4、NestJS E2E 17/17（3 文件），Vue/React/NestJS 类型检查与构建通过。
- [ ] 真实 Nginx 半开故障、长时间高并发与慢消费者压力、生产鉴权、PostgreSQL 真库及工业现场：不属于当前可证实交付范围。

本批仅在本机 `127.0.0.1` 注入 TCP **下行静默样式**故障，不能声称已造成生产线路半开；临时测试代理可视为测量工具而不是 SCADA 部署组件。见 [ADR-0058](adr/0058-tcp-sse-fault-and-soak-tests.md)。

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

## 2026-11-13 · V0.3 第二十七批共享 Runtime 诊断验收清单（待执行）

- [x] `pnpm run test:runtime`：维护者 Windows 实测退出码 0；新增 `diagnostics.test.ts` **5/5 通过**，并覆盖共享 Runtime、TagSource 与离线 Runtime。
- [x] `vp check`：维护者 Windows 实测 **263 个文件格式正确、131 个受检文件零警告/错误，退出码 0**。
- [x] `pnpm run docs:check`：维护者 Windows 实测 **75 个 Markdown 文件通过，退出码 0**。
- [x] `pnpm run ready`：维护者 Windows 实测 **退出码 0**；全量 Vitest **417/417（37 文件）**、Node SSE 资源 **8/8**、TCP 故障代理 **4/4**、NestJS E2E **17/17（3 文件）**，Vue/React/NestJS 类型检查与构建通过。
- [x] `pnpm run test:sse:browser` 与 `pnpm run test:sse:fault:browser`：维护者 Windows 实测 React、Vue 均通过，两个命令退出码均为 0；浏览器自动化检查诊断面板存在、四种质量数量之和与可见 Tag 数一致、STALE 质量统计及重连计数。**手工视觉验收仍未单独报告。**
- [ ] Tauri 桌面端离线页面人工确认；当前仅安排 OfflineDemoRuntime 单元测试，不宣称 MSI 或桌面安装包已验收。
- [ ] 真实 PLC/DCS 采集延时、经校时的端到端 RTT、生产鉴权、PostgreSQL 真库、长期高并发与工业现场：不属于本批交付范围。

本批只新增浏览器本地内存的实时诊断快照。测试通过不得据此推断工业网关、生产可用性、故障报警历史、数据持久化或设备写入已完成。详见 [ADR-0059](adr/0059-runtime-local-diagnostics.md)。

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

## 2026-11-13 · V0.3 第二十八批状态事件时间线验收清单（待实测）

- [ ] `pnpm run test:runtime`：`RuntimeStatusHistory` 相同状态去重、20 条容量、同毫秒唯一序号、状态快照隔离、重新启动清空及离线 simulation 回归。
- [ ] `vp check`：格式、Lint、类型检查零告警、零错误。
- [ ] `pnpm run docs:check`：工程 Markdown 静态链接及结构检查通过。
- [ ] `pnpm run ready`：全量 Vitest、Node SSE 资源和 TCP 故障代理、NestJS E2E、Vue/React/NestJS 类型检查与构建通过；记录实际退出码。
- [x] `pnpm run test:sse:browser`：维护者 Windows 实测 React/Vue 两端均输出心跳、Tag 过期、静默重连及资源清理通过，**命令退出码 0**；浏览器脚本包含 live → stale → reconnecting → live 与事件上限断言。
- [x] `pnpm run test:sse:fault:browser`：维护者 Windows 日志显示 React/Vue 两端均输出 TCP 下行阻断、STALE、主动重连与连接回收通过；**未提供该命令的独立退出码**，待补充确认。
- [ ] Tauri 桌面端人工视觉验收与实际部署；单元测试不等于 MSI 安装已验证。
- [ ] 工业报警持久历史、生产身份鉴权、真库、PLC 时钟同步、长时高并发及工业现场：本批未验证。

本次状态事件仅是当前本机会话内存中的有界观察结果；不得宣传为工业报警中心、生产审计记录或真实设备事件历史。见 [ADR-0060](adr/0060-runtime-session-status-history.md)。

### 第二十八批 Windows 双框架 SSE 浏览器回归（2026-11-14）

维护者提供 PowerShell 实测日志，当前分支针对第二十八批状态时间线功能执行：

- `pnpm run test:sse:browser`：React `127.0.0.1:15173` 与 Vue `127.0.0.1:15174` 均输出“浏览器 SSE 心跳保活、Tag 过期、静默重连、资源清理通过”，**明确退出码 0**。脚本额外断言共享状态时间线初始 live、Tag 过期 stale、传输静默 reconnecting 与快照恢复 live，以及会话内事件上限。
- `pnpm run test:sse:fault:browser`：React/Vue 两端均输出“真实 TCP 下行阻断、STALE、主动重连及连接回收通过”。提供的输出到此结束，**未附 `Write-Host "TCP 故障退出码：$LASTEXITCODE"`**，因此只确认两端成功信息及脚本未输出错误，**暂不记录该命令的实际退出码**。

**仍待 Windows 实测**：`pnpm run test:runtime`、`vp check`、`pnpm run docs:check`、完整 `pnpm run ready`；以及手工 UI 和 Tauri 桌面验证。上述浏览器测试不能证明 Node/Vitest、Lint、类型、全量构建、真实工业网络、生产报警持久化已完成。

本次仅补充验收文档与 PR 说明，无业务代码变更。新增文档提交后的格式及文档静态检查仍待执行；PR #50 保持 Draft，需维护者明确授权方能合并。

## 2026-11-14 · V0.3 第二十九批 Tag 定义目录验收清单（待执行）

- [x] `pnpm run test:unit`：维护者 Windows 实测 **426/426（38 文件），退出码 0**；新增 Tag 定义测试 **6/6**，覆盖定义白名单、稳定 ID、目录副本、类型与质量独立和原子拒绝。
- [x] `pnpm run test:runtime`：维护者 Windows 实测 **40/40（4 文件），退出码 0**；诊断测试 **8/8**，包含 Runtime 收到不匹配类型后进入 error。
- [x] `vp check`：维护者 Windows 实测 **267 个文件格式正确，133 个受检文件零警告/错误**；完整 `ready` 内同项再次通过。
- [x] `pnpm run docs:check`：维护者 Windows 实测 **77 个 Markdown 文件通过**；完整 `ready` 内再次通过。
- [x] `pnpm run ready`：维护者 Windows 实测 **退出码 0**；全量 Vitest **426/426**、SSE 资源 **8/8**、TCP 故障代理 **4/4**、NestJS E2E **17/17**，React/Vue/NestJS 类型检查与构建通过。
- [ ] React/Vue Studio 人工检查三项演示 Tag 的数据类型、单位、描述与稳定 ID 显示一致，绑定/撤销/导入导出不变。
- [x] `pnpm run test:sse:browser` 与 `pnpm run test:sse:fault:browser`：维护者 Windows 实测 React/Vue 均通过心跳、Tag 过期、静默重连、TCP 阻断、STALE 及连接回收，两项命令**退出码均为 0**。
- [ ] 项目级 Tag 元数据持久化、Schema 迁移、地址映射、驱动配置、PLC/DCS、工业现场：不属于本批交付。

本批 FR-004 仅部分实现；代码内演示目录的重命名不持久化，TagQuality 仍属于动态 TagValue，不得把元数据校验宣传为生产 Tag 配置中心。详见 [ADR-0061](adr/0061-tag-definition-catalog.md)。

### 第二十九批首轮 Windows 格式检查阻塞与修复（2026-11-14）

维护者运行 `vp check --fix` 时，React Studio `StudioPage.tsx:2016` 出现 JSX 解析错误：`bindingSlot` 三元表达式的分支中相邻的 `label` 和条件段落未使用单一根节点，导致格式检查在解析阶段失败。**本次检查未通过，也没有执行后续 Lint、类型或构建验收**。

现已在 PR #51 分支用 React Fragment 包裹两段 JSX，并同步整理缩进。额外修正 Core 测试对 `readonly displayName` 的直接写入，以及 Vue 未选 Tag 时的错误提示。修复已提交 GitHub，**维护者尚未重新执行 `vp check --fix` / `vp check` / `pnpm run ready`**；不得宣称修复已经通过 Windows 实测。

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

## 2026-11-14 · V0.3 第三十批：项目级 Tag 定义持久化与 Schema 0.3.0（待 Windows 验收）

实施分支：`feat/v0.3-project-tag-definitions`。基线为第二十九批 PR #51 合并提交 `69f36d6`。本批首次将项目 Tag 定义写入工程 Schema；**不得沿用第二十九批的 426/426、40/40、17/17 或 SSE 浏览器结果作为本批验收证据**。

- [x] `pnpm run test:unit`：Windows 单独实测 438/438 通过（38 文件），验证 0.1.0/0.2.0 历史工程迁移、0.3.0 Tag 目录白名单、绑定引用完整性、Tag 编辑命令撤销/重做、历史快照摘要与本地草稿恢复。
- [x] `pnpm run test:runtime`：Windows 单独实测 40/40 通过（4 文件），验证在线 Runtime、离线模拟和独立演示服务均使用当前工程 Tag 目录，实时值类型拒绝保持原子性，TagQuality 仍由 TagValue 动态表达。
- [x] `pnpm run test:e2e:server`：Windows 单独实测 17/17 通过（3 文件），确认现有 NestJS 只读边界和健康检查无回归；不把 E2E 结果解释为生产数据库或工业网关已实现。
- [x] `vp check`：Windows 实测 268 个文件格式正确、133 个受检文件零警告、Lint 和 TypeScript 错误。
- [x] `pnpm run docs:check`：Windows 实测 78 份 Markdown 文档静态检查通过（最新验收文档追加后尚未重跑）。
- [x] `pnpm run ready`：Windows 日志已执行至最终 NestJS 构建完成，期间 438/438 Vitest、Node SSE 8/8、TCP 故障 4/4、NestJS E2E 17/17、React/Vue/NestJS 类型检查与构建全部完成；未单独打印最终退出码，不将其记作显式证据。
- [ ] `pnpm run test:sse:browser`：React/Vue 心跳、Tag 过期、静默重连和连接回收通过。
- [ ] `pnpm run test:sse:fault:browser`：React/Vue TCP 故障注入、STALE、主动重连和连接回收通过。
- [ ] 人工检查 React/Vue Studio：绑定候选来自当前工程目录；按共享槽位类型筛选；展示名称、稳定 ID、类型、单位和描述一致；历史 unknown Tag 不作为新绑定候选；导入/导出往返保留 tags 与原绑定。
- [ ] 历史兼容检查：0.1.0/0.2.0 工程升级后原绑定不变、unknown 占位不猜测类型；未来版本和非法结构明确拒绝；IndexedDB 迁移事务推进 revision；历史快照原始摘要校验不被绕过。

**当前验收状态：** 维护者在 Windows 提供本批第三十批完整测试日志，单测、Runtime、E2E、Vite+ 检查、文档检查及完整 `ready` 已通过各自输出；浏览器 SSE 两条命令因旧的 0.2.0 模拟服务而在 React 预检查阶段失败，尚未运行至 Vue 回归。人工 UI、历史持久化实环境集成及本节新增文档的最终静态复验仍待执行。

**明确不属于本批：** 完整 Tag 管理表单、Prisma Tag 表、生产项目保存 API、身份认证/多人协作、OPC UA/Modbus/MQTT 地址映射、工业网关和设备写入；Tauri 安装包也不作为本批自动化验收结论。

### 第三十批首次 Windows `vp check --fix` 类型检查阻塞及修复（2026-11-14）

维护者执行 `vp check --fix` 后，工具报告格式化处理已完成，但类型检查失败（**2 个错误、0 个警告**）：

- `packages/core/src/project-snapshot.ts:260`：`TS2345`，历史快照迁移分支构造的 `snapshot` 与 `ProjectSnapshot` 参数类型不一致。
- `packages/core/src/project-snapshot.ts:261`：`TS2322`，`deepFreeze(snapshot)` 的结果类型无法赋值给 `ProjectSnapshot`。
- **共同根因**：原迁移分支的 `payload` 对象属性 `migratedFrom` 被拓宽推断为 `string`，而公共快照契约仅允许 `"0.1.0" | "0.2.0"`。

已在 PR #52 中仅将该分支声明改为 `const payload: Omit<ProjectSnapshot, "contentHash"> = { ... }`，不改变历史源 SHA-256 校验、迁移元数据、快照大小约束或业务流程。修复提交为 `757d5012`。独立 TypeScript 5.8.3 严格编译最小复现确认原始类型拓宽报错与显式约束方案的编译行为，**不能替代完整仓库检查**。

**待复验**：同步最新分支后重跑 `vp check`、`pnpm run test:unit`、`pnpm run docs:check` 与 `pnpm run ready`。本批所有完整质量链与浏览器验收仍保持待执行；不可将格式化完成视为类型检查通过。

### 第三十批 Windows 完整质量链首次复验失败与修复（2026-11-14）

维护者提供完整 PowerShell 日志；该轮执行发生在本节修复提交之前：

- **通过**：`vp check` 显示 **268 个文件格式正确、133 个受检文件零警告/Lint/类型错误**；`pnpm run docs:check` **78 份 Markdown 通过**。`ready` 内依赖 Catalog 11 个清单 / 51 项、共享配置 9 个 TSConfig、环境与 LF、中文文案 159 个文件、Prisma Client 7.10.1、Core 构建、React/Vue/Draft Storage/NestJS 类型检查均已通过。
- **`ready` 未通过**：全量 Vitest 报 **38 个文件中 36 通过、2 失败；433 个测试中 432 通过、1 失败**。其中 `packages/core/test/svg.test.ts` 在加载时因当前 0.3.0 测试文档缺少必填 `tags` 导致测试套件失败（0 项测试运行）；`packages/core/test/document.test.ts` 的历史工程测试将版本设为 0.1.0 但仍保留 0.3.0 的 `tags`，被严格根字段校验优先拒绝，未执行至预期的非法组合断言。后续 SSE 资源测试、NestJS E2E、Web/Server 构建没有运行到完成，不得标记通过。
- **浏览器 SSE 未通过**：`test:sse:browser` 与 `test:sse:fault:browser` 都在 React 启动阶段进入 `error`，EventSource 连接列表为空且 Tag 数量为 0，两个命令均以失败结束，**未执行到 Vue 回归**。从未创建 EventSource 只能判断故障位于订阅启动之前；旧模拟进程返回上一版 Schema 只是可能原因，尚无接口内容证据，不能直接归因。
- **已提交修复**：在 `svg.test.ts` 增加符合 Schema 0.3.0 的 Tag 定义；在 `document.test.ts` 正确移除旧工程不支持的根 `tags` 字段，同时调整其他旧版夹具，避免假阳性；在 `test-runtime-sse-browser.mjs` 校验 `/demo/project` 返回的版本和 Tag 目录，超时诊断附带实际 Runtime 错误消息。未放宽工程解析安全边界，也未更改生产 Tag 质量或设备访问。
- **待复验**：维护者同步最新分支后重新执行 `pnpm run test:unit`、`vp check`、`pnpm run docs:check`、`pnpm run ready`；停止旧的 `dev:demo` 进程后重新启动当前分支模拟服务、React/Vue 开发服务，分别复测 `pnpm run test:sse:browser`、`pnpm run test:sse:fault:browser`。应记录 `/demo/project` 实际 Schema 和错误消息，不得在 SSE 故障未定位前称本批验收完成。

本记录仅使用维护者日志描述修复前的结果；新增提交后的完整质量链尚未在本协作环境实测。PR #52 继续保持 Draft、指派 `@adui-dev`，未经授权不得合并。

### 第三十批 Windows 第二轮质量链通过，SSE 旧服务版本已明确（2026-11-14）

维护者在 `feat/v0.3-project-tag-definitions` 提供最新 PowerShell 实测日志：

- `pnpm run test:unit`：**38 文件、438/438 测试通过**，之前 `svg.test.ts` 加载失败和 `document.test.ts` 历史夹具失败均已消除。
- `pnpm run test:runtime`：**4 文件、40/40 通过**；单独 `pnpm run test:e2e:server`：**3 文件、17/17 通过**。E2E 日志中的 HTTP 503 和 Health Check 失败是主动模拟的负面用例，最终测试结果仍通过。
- `vp check`：**268 文件格式正确，133 个受检文件零警告、Lint 或类型错误**。`pnpm run docs:check`：**78 份 Markdown 通过**。
- `pnpm run ready` 从依赖 Catalog 11 个清单/51 项、配置 9 个 TSConfig、环境、中文文案、Prisma Client 7.10.1、Core/双端/NestJS 类型检查开始，完成全量 Vitest **438/438**、Node SSE 资源 **8/8**、TCP 故障代理 **4/4**、NestJS E2E **17/17**、React 构建 **3900 模块**、Vue 构建 **3845 模块**及最后的 NestJS 服务构建；日志未再报告失败。**此轮未附独立的 `ready` 退出码打印**，不把未展示的退出码记为实测数值。
- `pnpm run test:sse:browser` 和 `pnpm run test:sse:fault:browser` **仍失败（退出码 1）**。新预检查直接读取 `http://127.0.0.1:15173/demo/project`，发现实际返回 **Schema `0.2.0` 且缺少 `tags`**，与当前 `0.3.0` 工程契约不一致。两项测试在 React 预检查即停止，**未进入 Vue 浏览器验收、故障注入和回收阶段**。
- 目前确定的是**当前 Vite 代理所连接的模拟服务返回旧版工程文档**，而不是 Core 解析器需要放宽校验；是否因旧 Node 进程、代理指向错误目录或端口不匹配仍需本机进程信息才能进一步确认。应先核对监听进程及当前 `/demo/project` 响应，停掉确认属于该工程的旧 Demo 进程并重启 `pnpm run dev:demo`。再次确认模拟接口 Schema 为 `0.3.0`、包含三项 Tag 定义后，分别重跑两项 SSE 浏览器脚本。

**未完成**：React/Vue 双端 SSE 浏览器专项；Studio 人工查看、0.1/0.2 工程导入导出、真实旧 IndexedDB/localStorage 草稿与历史快照迁移体验、Tauri 人工验收。该日志不代表生产数据库、工业网关、现场设备或设备写入已验收。以上是维护者在文档更新前的 Windows 实测；此文档更新后的静态检查尚未重跑。PR #52 继续 Draft、Assignee `@adui-dev`，没有合并授权。

### 第三十批 Windows 最终自动化验收通过（2026-11-14）

维护者在本地 Windows 提供第三十批最新复验日志（先前 Schema `0.2.0` 的旧 Demo 服务已排除）。本节是**维护者执行记录**，并非 GitHub 文档提交后的自动化重新执行：

- `pnpm run test:unit`：38 文件，**438/438 通过**；`pnpm run test:runtime`：4 文件，**40/40 通过**；`pnpm run test:e2e:server`：3 文件，**17/17 通过**。
- `vp check`：268 个文件格式正确，133 个受检文件零格式、Lint、类型错误；`pnpm run docs:check`：78 个 Markdown 文件通过。
- `pnpm run ready`：从依赖目录、共享配置、环境、中文文案、Prisma 生成、Core 构建与全栈类型检查，执行至单测（438/438）、SSE 客户端资源测试（8/8）、TCP 故障代理（4/4）、NestJS E2E（17/17）、React（3900 模块）和 Vue（3845 模块）构建及最后 NestJS build，日志无失败。此轮并未单独打印 `ready` 的退出码，不额外编造。
- **`pnpm run test:sse:browser`**：React 和 Vue 都明确输出心跳保活、Tag 过期、静默重连、资源清理通过。
- **`pnpm run test:sse:fault:browser`**：React 和 Vue 都明确输出真实 TCP 下行阻断、STALE、主动重连及连接回收通过，两个浏览器脚本最后的 `$LASTEXITCODE` 为 **0**。因此上一轮因模拟工程接口返回 0.2.0 导致的浏览器回归阻塞已在重启正确版本的服务后解除。
- NestJS E2E 期间出现的预期 HTTP 503 / Health Check 失败属于负面测试分支，不是 E2E 总体失败。

**仍需独立验收（不阻止维护者本次明确授权的代码合并）**：Vue/React Studio 手工目录与绑定交互、历史 Schema JSON 跨框架导入导出、真正旧浏览器 IndexedDB/localStorage 草稿和历史快照迁移体验。真实工业网关、生产采集、现场控制、设备写入不在第三十批范围。

本节只更新验收事实与 PR 描述，不更改已通过测试的业务代码；文档更新后的 `vp check` / `docs:check` 未重新执行。

## 2026-11-14 · V0.3 第三十一批：项目 Tag 双框架可视化管理（待验收）

基线：PR #52 已合并到 main（5781d690）；实施分支为 feat/v0.3-studio-project-tag-management。第三十批 438/438 等通过记录不能沿用为第三十一批新增 UI 的验证结果。

- [ ] vp check：新建 React TSX、Vue SFC、Studio 接线、CSS 与脚本的格式、Lint、TypeScript 检查。
- [ ] pnpm run docs:check：检查本批新增 ADR 与相关文档。
- [ ] pnpm run test:unit：原有共享 Editor Tag CRUD 与 Schema 校验回归。
- [ ] pnpm run ready：React/Vue/NestJS 类型检查、单测、E2E 和 Web/Server 构建全链。
- [ ] pnpm run test:tags:browser：React/Vue 两端 Tag 新建、编辑、删除保护、删除及实际工程 JSON 断言。
- [ ] pnpm run test:interop：React→Vue→React 项目 JSON 往返，包括 tags 稳定 ID 和元数据。
- [ ] 人工 UI：表单控件、暗/亮主题、键盘焦点、ID 禁止修改、unknown 类型确认、非法字段/重复 ID/类型不兼容提示、删除确认。
- [ ] 草稿与历史：Tag 变更撤销重做、浏览器草稿保存恢复、实际旧 0.1/0.2 工程与旧 IndexedDB/localStorage 草稿迁移。
- [ ] 与第三十批 SSE 运行时互不干扰（按需要复跑 test:sse:browser 与 test:sse:fault:browser）。

**验收状态**：本协作环境已经完成分支上的实现和静态代码审查，未运行本批 Windows Vite+ 测试或真实浏览器自动化，不报告测试通过。生产工业协议、现场设备与写入仍不在范围。Draft PR 未经授权不得合并。

### 第三十一批 Windows 首轮质量链通过与 Tag 浏览器测试时序修复（2026-11-14）

维护者提供 Windows PowerShell 实测日志：

- `vp check`：271 个文件格式正确，135 个受检文件零警告、Lint 或 TypeScript 错误。
- `pnpm run docs:check`：79 份 Markdown 通过。
- `pnpm run ready`：依赖目录 11 清单/51 项、共享配置 9 TSConfig、环境与 LF、中文文案 161 文件、Prisma Client 7.10.1、Core 构建、React/Vue/Draft Storage/Server 类型检查、Vitest **438/438**、SSE 客户端 **8/8**、TCP 故障代理 **4/4**、NestJS E2E **17/17**、React 构建 **3901 模块**、Vue 构建 **3847 模块**和 NestJS 构建均完成；日志末尾未报告失败。
- `pnpm run test:interop`：React → Vue、Vue → React 的工程 JSON / 页面 / 图元 / Tag 绑定往返通过，双端非法 JSON 导入保护通过，退出码 **0**。
- `pnpm run test:tags:browser`：React 新增、编辑、导出 JSON、绑定 Tag 删除保护检查中失败，输出 `React 未说明已绑定 Tag 的删除保护`，退出码 **1**。这不是完整 Tag UI 通过记录，也没有执行到 Vue。
- **根因（测试断言时序）**：测试点击删除绑定中的 `water.level` 后先导出 JSON，再读取状态栏提示。导出操作会更新状态栏成功文案，覆盖之前的 Core 删除拒绝提示；测试因此读取到导出提示，而不是 `Tag water.level 仍被 1 个图元槽绑定`。Core `DocumentEditor.removeTagDefinition` 仍在删除前统计所有页面绑定并拒绝删除，业务逻辑无需放宽。
- **已提交修复**：`scripts/test-studio-browser.mjs` 在点击删除后轮询并先断言状态栏包含“仍被…绑定”，捕获提示后再导出 JSON 检查 Tag 仍存在；失败信息附带实际状态栏文案。该修复仅调整浏览器测试时序，不改变 UI 或 Core 行为。

**待复验**：维护者同步最新提交后重跑 `pnpm run test:tags:browser`，确认 React 与 Vue 两端均输出成功；随后重跑 `vp check`、`pnpm run docs:check`（本记录更新后）及必要的 `pnpm run ready`。本协作环境未执行本批本地命令，不把修复提交视为测试通过。第三十一批仍保持 Draft。

### 第三十一批最终 Windows Tag 管理浏览器回归通过（2026-11-14）

维护者在修复浏览器断言时序后重新执行并提供实测日志：

- `pnpm run test:tags:browser`：React 项目 Tag 新增、编辑、绑定删除保护、删除与 JSON 往返通过；Vue 同样通过；命令退出码 **0**。
- `vp check`：**271 个文件格式正确，135 个受检文件零警告、Lint 或 TypeScript 错误**。
- `pnpm run docs:check`：**79 个 Markdown 文件通过**（本节验收记录追加后尚未重新执行）。
- 此前同一分支的 `pnpm run ready` 已执行完成，Vitest 438/438、SSE 客户端 8/8、TCP 故障代理 4/4、NestJS E2E 17/17、React/Vue 类型检查和构建均通过；`pnpm run test:interop` 双框架工程 JSON 往返及非法导入保护通过，退出码 0。

本批浏览器 CRUD 专项此前的失败是脚本先导出 JSON、再读取状态栏，导出提示覆盖删除拒绝提示；修复后已由 React、Vue 两端真实浏览器操作复验通过。Core 删除保护没有放宽。

**尚未单独完成的人工验收**：键盘无障碍与视觉细节、真正旧 0.1/0.2 工程和历史 IndexedDB/localStorage 草稿迁移的用户体验复验。以上不改变本次已通过的自动化结果。工业现场设备、网关、设备写入不属于本批。

## 2026-11-14 · V0.3 第三十二批：旧工程与浏览器持久化迁移（待 Windows 验收）

实施分支：feat/v0.3-browser-legacy-project-migration，基线为 PR #53 合并提交 7fccc1e2。

- [ ] vp check：新浏览器脚本格式、Lint、类型检查。
- [ ] pnpm run docs:check：ADR-0064 与本批文档静态检查。
- [ ] pnpm run test:unit：现有 Core 迁移、Project Snapshot 摘要和 Dexie 事务回归。
- [ ] pnpm run ready：完整依赖、类型、单测、E2E 与双框架构建。
- [ ] pnpm run test:legacy:browser：React/Vue 的 localStorage 0.2.0 草稿迁移、旧副本清理、IndexedDB revision 4→5 事务迁移、旧 Project Snapshot SHA-256 校验与只读归一化。
- [ ] pnpm run test:interop：迁移后的工程 JSON 双向互通。
- [ ] 人工确认历史 unknown Tag 明确显示待确认，不推断类型/单位；旧快照原记录保持不变；迁移失败保留原始数据。
- [ ] 视改动情况复跑 pnpm run test:tags:browser，确保第三十一批 Tag CRUD 不回归。

**当前验收状态**：本批只提交真实浏览器测试代码和文档，尚未在维护者 Windows 环境运行；不继承第三十、三十一批的测试结果。没有修改迁移业务实现、Schema、Dexie 数据库版本、快照格式或工业设备访问。

### 第三十二批首轮浏览器迁移测试阻塞与 IndexedDB 夹具修复（2026-11-14）

维护者首轮执行 `pnpm run test:legacy:browser`：React 的 localStorage 0.2.0 草稿迁移、旧副本清理和 Studio 恢复已通过；随后在注入 IndexedDB 历史草稿时失败，退出码 1：

`VersionError: The requested version (1) is less than the existing version (10).`

**根因**：Dexie 的 `database.version(1)` 逻辑版本映射为原生 IndexedDB 版本 10；测试夹具错误调用 `indexedDB.open("adui-scada-studio", 1)`，将 Dexie 逻辑版本误用为原生版本，触发降级请求。历史快照夹具也有同样的错误调用，必须一并修复。

**已提交修复**：两个测试夹具现在先通过 `indexedDB.databases()` 确认数据库已由实际 Studio/Dexie 仓储初始化，再调用不带版本参数的 `indexedDB.open(name)`，并校验现有 object stores；不再在测试夹具中自行升级或创建已存在数据库的 stores。草稿库由 localStorage 迁移步骤初始化；历史快照库先通过 Studio 版本菜单初始化并确认为空，随后关闭菜单、注入旧快照，再重新打开菜单刷新列表。此改动只修正测试夹具，不改变 Dexie 数据库版本、迁移业务代码或 SHA-256 校验。

**待维护者复验**：同步最新分支后重新执行 `pnpm run test:legacy:browser`。目前仅确认 localStorage 路径通过；IndexedDB 草稿和历史 Project Snapshot 路径尚未获得通过日志，Vue 端也尚未开始。不得把测试夹具修复提交等同于迁移验收通过。

### 第三十二批 Project Snapshot 浏览器注入函数作用域修复（2026-11-14）

维护者第二轮执行 `pnpm run test:legacy:browser`：

- React localStorage 0.2.0 草稿迁移、旧副本清理和 Studio 恢复：通过。
- React IndexedDB 0.2.0 草稿事务迁移、revision 推进和 Studio 恢复：通过。
- Project Snapshot 注入阶段失败：`ReferenceError: stableLegacyValue is not defined`，退出码 1；尚未进入快照读取、SHA-256 校验及 Vue 路径。

**根因**：`evaluateStudioPage` 通过 `action.toString()` 将单个函数序列化后在浏览器页面执行，不会携带 Node 脚本作用域的闭包。快照注入函数引用了外部 `stableLegacyValue`，在页面上下文中不可见。

**已提交修复**：将与 Core `project-snapshot.ts` 中 `stableValue` 一致的递归对象键排序函数内聚到 `seedLegacyProjectSnapshotInPage` 内部。它对数组递归映射、对对象按键排序并创建无原型对象，计算 SHA-256 前不再引用外部函数。Core 摘要算法、快照容器、迁移逻辑和持久化数据均未改变。

**待复验**：同步最新提交后重新运行 `pnpm run test:legacy:browser`。当前仅 React 的 localStorage 和 IndexedDB 草稿路径获得通过日志；Project Snapshot 和 Vue 三条路径均未完成验收。不得将函数作用域修复视为浏览器测试通过。

**补充清理**：稳定排序函数现仅保留在浏览器注入函数内部，已删除原 Node 模块作用域的未使用 helper，避免重复实现和未使用声明。函数片段已静态核对为自包含；仍需 Windows 实际执行确认。

### 第三十二批 Windows 历史迁移与互通最终浏览器回归通过（2026-11-14）

维护者提供的最新 Windows PowerShell 日志确认：

- `pnpm run test:legacy:browser`：**退出码 0**。React 与 Vue 两端分别通过 localStorage 0.2.0 草稿迁移、旧副本清理和 Studio 恢复；IndexedDB 0.2.0 草稿事务迁移、revision 推进和恢复；Project Snapshot 原 SHA-256 校验、只读归一化及原始记录保留。六条浏览器迁移路径全部通过。
- `pnpm run test:interop`：React → Vue、Vue → React 工程 JSON、页面、图元和 Tag 绑定一致；非法 JSON 导入被拒绝且现有工程不变；完整 React → Vue → React → Vue 往返通过，**退出码 0**。
- `vp check`：**272 个文件格式正确；135 个受检文件零警告、Lint 和 TypeScript 错误**。
- `pnpm run docs:check`：**80 个 Markdown 文件通过**（本次验收记录追加后尚未重跑）。
- `pnpm run ready`：日志已确认依赖 Catalog 11 清单/51 项、共享配置 9 TSConfig、环境/LF、中文文案 161 文件、Prisma Client 7.10.1、Core 构建、React/Vue/Draft Storage/Server 类型检查、Vitest **438/438**、SSE 客户端 **8/8**、TCP 故障代理 **4/4**、NestJS E2E **17/17**、React 构建 **3901 模块**、Vue 构建 **3847 模块**均通过。所提供日志最后到达 NestJS `build:server` 的 Prisma Client 生成，未包含 Nest build 完成输出或 `ready` 最终退出码，因此**完整 ready 的最终成功尚未由该片段单独证明**，不能记为全链明确通过。

**结论**：第三十二批核心历史迁移浏览器专项与跨框架互通已通过；静态检查通过。尚需补齐 `ready` 的最终 NestJS build 完成/退出码证据，并在验收文档更新后复跑 `docs:check`。本批不更改迁移业务代码、Schema、Dexie 数据库版本或快照格式。

### 第三十二批完整质量链最终退出码确认（2026-11-14）

维护者补充提供 `pnpm run ready` 最终 PowerShell 退出码：**0**。结合前述同一轮完整日志，依赖 Catalog、共享配置、环境与中文文案检查、Prisma Client 生成、Core 构建、全栈类型检查、Vitest **438/438**、SSE 客户端 **8/8**、TCP 故障代理 **4/4**、NestJS E2E **17/17**、React/Vue 构建及 NestJS 最终构建均已完成，第三十二批完整 `ready` 质量链确认通过。

结合前述 Windows 实测：`test:legacy:browser` 六条 React/Vue 历史迁移路径全部通过（退出码 0），`test:interop` 跨框架互通通过（退出码 0），`vp check` 272 文件格式正确/135 受检文件零错误，`docs:check` 80 Markdown 通过。此后追加的验收文档更新尚未再次执行 `docs:check`，故 80 份是维护者本轮执行时的实际数量，不表示新增记录后的数量。

### 第三十二批最终验收状态（维护者授权合并前确认）

**本节覆盖并取代本文件此前第三十二批条目中的“待 Windows 验收”“待复验”状态。** 维护者最终提供完整实测证据：

- `test:legacy:browser`：React/Vue 两端 localStorage、IndexedDB 草稿、Project Snapshot 六条路径全部通过，退出码 0。
- `test:interop`：双框架完整工程往返及非法导入保护通过，退出码 0。
- `vp check`：272 文件格式正确、135 个受检文件零错误。
- `docs:check`：80 个 Markdown 文件通过。
- `pnpm run ready`：维护者补充最终退出码 0；全量 438/438 单测、SSE 客户端 8/8、TCP 故障代理 4/4、NestJS E2E 17/17、React/Vue 类型检查与构建、NestJS 最终构建完成。

第三十二批自动化验收通过，维护者已明确授权 PR #54 合并。历史 Tag 未知类型仍保持 unknown，旧绑定和历史快照原始记录均通过浏览器断言确认保留。本批不代表生产工业网关、现场 PLC/DCS 或设备写入能力已验收。

## V0.3 第三十三批：厂商无关 OIDC 与服务端工程 API（待实施）

分支：feat/v0.3-oidc-project-api；基线：PR #54 合并提交 8a9dbf5b。

- [ ] ADR-0065 与实施计划经静态文档检查。
- [ ] openid-client 6.8.9 加入 pnpm Catalog，pnpm-lock.yaml 由 pnpm 生成并冻结安装验证。
- [ ] OIDC 配置默认关闭；缺失/非法 Issuer、Client、Redirect URI、Web Origin、加密密钥拒绝启动，且错误不回显密钥。
- [ ] 外部身份映射、OIDC 登录事务、CSRF 摘要增量 Prisma 迁移及中文数据库注释。
- [ ] OIDC Mock Issuer 验证 Discovery、PKCE、State、Nonce、Issuer/Audience/签名/过期、重复回调和浏览器绑定。
- [ ] Cookie 会话、CSRF、Origin/Fetch Metadata、Bearer 兼容、撤销和过期安全测试。
- [ ] 工程创建/ACL/首版快照/水位/成功审计原子事务；跨租户、无权限、CAS 并发与回滚负面测试。
- [ ] React/Vue 共用 API Client、同源代理、工程 JSON 双向互通和浏览器登录/保存回归。
- [ ] pnpm run deps:check、config:check、env:check、messages:check、db:validate、db:generate、vp check、typecheck:web、typecheck:server、test:unit、test:e2e:server、test:db（仅隔离库）、docs:check、build:web、build:server、ready。
- [ ] 维护者配置真实 Issuer、TLS、Redirect URI 和预绑定身份后，完成实际 IdP 联调；Mock Issuer 通过不能代替此项。

**当前状态**：本分支只包含 ADR-0065 与实施计划文档；未新增依赖、Prisma 模型/迁移、HTTP 路由或前端 API Client。所有实现和测试均待后续提交。

### 第三十三批阶段 A 本轮新增代码待验证（2026-11-14）

维护者先前执行的 `vp check` 结果为 **274 文件格式正确、135 受检文件无警告/Lint/TypeScript 错误**，`docs:check` 为 **82 份 Markdown 通过、退出码 0**。这些结果发生在本轮新代码提交之前，不能作为阶段 A 的通过证据。

本轮代码已提交：共享 DatabaseModule、NestJS 身份/持久化模块去重、OIDC 默认关闭/严格校验、启用时 fail-closed、Oidc 配置单测、数据库模块装配单测、Prisma Schema/增量迁移及中文注释。**尚未执行数据库迁移、Prisma validate/generate、TypeScript、Vitest 或完整 ready**。

- [ ] `pnpm run env:check`：检查 OIDC 配置模板和本地根环境。
- [ ] `pnpm run db:validate`、`pnpm run db:generate`：校验 Prisma 模型、生成更新后的 Client。
- [ ] `vp check`：新配置、模块及测试的格式/Lint/类型检查。
- [ ] `pnpm run test:unit`：OIDC 配置拒绝、共享数据库模块元数据及原有会话安全测试。
- [ ] `pnpm run docs:check`：验证新增阶段 A 文档。
- [ ] `pnpm run ready`：完整质量链与构建。
- [ ] **仅隔离 PostgreSQL**：核对增量迁移的表/字段/索引/外键/中文注释；禁止使用生产或普通开发库进行验证。
- [ ] 安装 `openid-client@6.8.9` 并通过 pnpm 原生命令同步 Catalog、Server manifest 和锁文件。

本批目前没有 OIDC 登录、回调、会话 Cookie/CSRF 签发、工程 API 或真实 IdP 联调。当前启用 OIDC 会被服务端拒绝启动，这是阶段 A 的明确安全限制，不是已实现的登录功能。

### 第三十三批 OIDC 配置测试警告修复（2026-11-14）

维护者执行 `vp check --fix` 报告 **0 错误、7 警告**：其中 `oidc-startup.config.spec.ts` 有五处 `vitest(require-to-throw-message)`、一处 `vitest(no-conditional-expect)`，`oidc-startup.config.ts` 有一处 `typescript(no-misused-spread)`。格式修复已由维护者本机命令执行，但这不代表静态检查零警告。

已在开发分支最小修复：为五处异常断言指定准确中文错误消息；使用锚定正则校验完整异常消息以验证敏感字符串不会泄露，并删除条件式 `expect`；使用索引和 `charCodeAt()` 检测 UTF-16 码元控制字符，不再展开字符串。未改变 OIDC 开关、验证策略、Prisma 模型、SQL 迁移或工程 API。

当前仅完成远端代码修改和静态片段核对；尚未取得修复后的 Windows `vp check`、Vitest 或 `ready` 运行结果，**不得标记本次修复已通过完整验证**。

### 第三十三批 Windows 单测：Prisma 中文注释跨行格式修复（2026-11-14）

维护者运行 `pnpm run test:unit`：Core Node 构建通过、Prisma Client 7.10.1 生成成功；**40 个测试文件中 39 个通过、1 个失败，448 项测试中 447 通过、1 失败，退出码 1**。新增 OIDC 配置测试 7/7、共享数据库模块测试 3/3 均通过。

唯一失败项：`apps/server/src/database/prisma-schema-comments.spec.ts` 的“所有 Prisma 业务表和实际持久化字段都有中文数据库注释”。该测试读取全部迁移 SQL，并逐行匹配 `COMMENT ON COLUMN "表"."列" IS '中文说明';`。第三十三批新增 SQL 迁移将部分 `COMMENT ON` 的 `IS` 和中文注释值拆分到两行，导致 `commentText` 返回 null，在 `.toMatch()` 处报 `TypeError: .toMatch() expects to receive a string, but got object`。

**最小修复**：仅调整 `apps/server/prisma/migrations/20261114000000_oidc_identity_transactions/migration.sql` 中 10 处跨行的 COMMENT ON TABLE/COLUMN/INDEX 为一行，不修改 DDL、Prisma Schema、中文注释内容、约束、索引、身份逻辑，也不更改测试判定规则。通过模拟现有测试的逐行 `commentText` 匹配，对 4 份迁移 SQL 和 8 个 Prisma 业务模型进行静态核对：**58 个表/物理字段注释均存在中文内容，无缺失项**。

**待维护者复验**：`pnpm run test:unit`、`vp check`、`pnpm run docs:check`。此前的 447/448 是失败的真实运行结果，本次代码修复尚未实际执行 Vitest，不得记录为通过。

### 第三十三批阶段 A Windows 完整质量链通过（2026-11-14）

维护者提供完整 PowerShell 实测日志，确认修复新增 OIDC 增量迁移 `COMMENT ON` 单行格式后的质量链结果：

- `vp check`：**278 个文件格式正确，139 个受检文件零警告、Lint 与 TypeScript 错误**。
- `pnpm run test:unit`：Core 构建、Prisma Client **7.10.1** 生成成功，Vitest **40/40 个文件、448/448 项测试全部通过**；其中 OIDC 启动配置 7/7、共享数据库模块 3/3、Prisma 中文注释检查 2/2。
- `pnpm run docs:check`：**82 个 Markdown 文件通过**。
- `pnpm run ready`：**最终退出码 0**，依赖目录 11 清单/51 项 Catalog 依赖、共享配置 9 个 TSConfig、环境/LF、165 个自有文件中文文案检查、Prisma Client 生成、Core 构建、React/Vue/Draft Storage/Server 类型检查、448/448 单测、SSE 客户端 **8/8**、故障代理 **4/4**、NestJS E2E **17/17**、React 构建 3901 个模块、Vue 构建 3847 个模块以及 NestJS 最终构建均完成。

该日志消除了此前 447/448 的 Prisma 中文注释单测阻塞，确认新增 Schema、配置与模块装配代码能够通过当前完整质量链。

**未在本次日志中验证**：真实 PostgreSQL 上应用新增 OIDC 增量迁移及数据库注释、OIDC Identity Provider 协议联调、Cookie/CSRF、工程 HTTP API。当前服务端 `SCADA_OIDC_ENABLED=true` 仍主动拒绝启动；这属于阶段 A 的安全边界。上述能力及迁移隔离测试待后续阶段完成。

### 第三十三批依赖安装与全链复验（2026-11-14，维护者 Windows 日志）

维护者在 Windows / pnpm **12.18.0** 实际执行：

- `pnpm --filter @adui/scada-server add --save-catalog openid-client@6.8.9`：安装结束，生成 pnpm Catalog 及 Server `catalog:` 引用；命令曾输出一次来自不同来源的替换警告，但最终安装成功，实际远端工作分支的 Catalog、Server Manifest、`pnpm-lock.yaml` 均可见 openid-client 6.8.9。
- `pnpm install --frozen-lockfile`：11 个工作区项目，锁文件供应链策略通过，安装成功。
- `pnpm run deps:check`：11 个依赖清单、**52 项 Catalog 依赖**通过。
- `vp check`：**278 个文件格式正确，139 个受检文件零警告/Lint/TypeScript 错误**。
- `pnpm run ready`：**最终退出码 0**；Prisma Client 7.10.1 生成、全栈类型检查、Vitest **40/40 文件及 448/448 测试**、SSE 8/8、TCP 故障 4/4、NestJS E2E 17/17、文档检查 **82 份 Markdown**、React 3901 模块构建、Vue 3847 模块构建以及 NestJS 构建均成功。

**范围说明**：上述实测发生在本次 AI 错误复盘文档新增及文档验证器修改之前；现在增加了 `docs/AI_MISTAKES.md`，因此应重新运行 `pnpm run docs:check` 和 `vp check`，不能将此前 82 份 Markdown 的通过直接记为当前新文件已验证。实际 PostgreSQL 增量迁移和 OIDC 协议安全测试仍未执行；当前不开放工程 API。

### AI 编码前错误复盘强制流程（2026-11-14）

按维护者要求，新增 `docs/AI_MISTAKES.md`，从已核实错误中整理 Dexie 原生版本误用、CDP 函数闭包、Vitest/TypeScript Lint、Prisma 中文 SQL 注释、Mock 泛型、TS6 工具链、Tauri 发布代理误用、半程日志误报通过、浏览器测试初始化等 9 项反例与复验要求。根目录 `AGENTS.md` 要求所有 Agent **每次编码前全文复读**；`HARNESS.md` 与 `CODEBASE_MAP.md` 提供直达入口，`scripts/validate-docs.mjs` 将文件纳入必需文档。此流程是仓库协作规范，不能机械保证阅读行为；今后任务由 Agent 先执行读取，并在有新错误时追加案例。

### 第三十三批 AI 错误复盘门禁新增后的 Windows 文档与静态检查（2026-11-14）

维护者在包含 `docs/AI_MISTAKES.md` 和文档校验器必需文件检查的最新分支执行：

- `pnpm run docs:check`：**83 个 Markdown 文件通过**，退出码 **0**。
- `vp check`：**279 个文件格式正确；139 个受检文件零警告、Lint 错误和 TypeScript 错误**。

以上日志是 AI 复盘文档、AGENTS 强制必读、HARNESS/CODEBASE_MAP 入口和 `validate-docs.mjs` 必需文件检查提交后的真实 Windows 验收，覆盖此前尚未复验的新增文档与校验脚本。

此前维护者已执行 `pnpm install --frozen-lockfile`、`deps:check`（11 清单、52 项 Catalog）、`pnpm run test:unit`（448/448）、完整 `pnpm run ready`（退出码 0）。其中完整 ready 的 `docs:check` 当时为 82 份 Markdown，不能将其计为新增文档后的 83 份；最新 83 份由本次单独 `docs:check` 确认。

**仍待完成**：隔离 PostgreSQL 上真实执行 OIDC 增量迁移并核对外键/索引/中文 COMMENT；OIDC Discovery/PKCE/State/Nonce、Cookie/CSRF、工程 API 尚未实现/验收。当前服务端启用 OIDC 仍 fail-closed。

### 第三十三批 OIDC PostgreSQL 迁移实测用例已增加（2026-11-14，待维护者运行）

新增 `apps/server/test/oidc-schema.db-spec.ts`，由既有独立入口 `pnpm run test:db` 自动发现，**不加入不依赖 PostgreSQL 的 `pnpm run ready` / `test:unit`**。该测试在模块初始化时强制校验 `SCADA_TEST_DATABASE_URL` 只能指向本机 `127.0.0.1/localhost` 的 `adui_scada_test`，并在结束时释放 Prisma 连接、恢复原环境变量。

实测断言覆盖：

- Prisma `_prisma_migrations` 中 OIDC 迁移成功记录；
- 两张 OIDC 新表及其中文表注释；
- 15 个新增物理字段、中文字段注释和允许为空的 CSRF/消费时间字段；
- 外部身份复合外键、OIDC 状态/过期/回跳路径约束及会话 CSRF 摘要约束；
- 三个新增业务索引及其中文索引注释。

**当前状态**：测试代码已提交，尚未在 Windows 或任何 PostgreSQL 实例运行。执行前必须先创建本机独立数据库 `adui_scada_test`，将迁移命令和测试进程的连接 URL 显式指向该数据库；禁止使用普通开发库 `adui_scada` 或生产数据库。完成后执行 `pnpm run db:migrate:deploy`、`pnpm run db:migrate:status`、`pnpm run test:db` 并提供各命令退出码。不得把 Prisma Client 生成、Schema 单测或静态 SQL 审查视为真实迁移通过。

## V0.3 第三十三批：OIDC PostgreSQL 增量迁移真实验收（2026-11-14）

维护者 Windows 实测目标为本机隔离数据库 `127.0.0.1:15432/adui_scada_test`，命令及结果如下：

| 命令                         | 实测结果                                             |
| ---------------------------- | ---------------------------------------------------- |
| `pnpm run db:validate`       | Prisma Schema 有效                                   |
| `pnpm run db:migrate:deploy` | 成功应用 `20261114000000_oidc_identity_transactions` |
| `pnpm run db:migrate:status` | 4 项迁移已登记，Schema 为最新                        |
| `pnpm run test:db`           | 2 个文件、17/17 测试通过，退出码 0                   |

数据库测试包括 OIDC Schema 5/5 与既有工程版本数据库回归 11/11。OIDC 检查真实 PostgreSQL 中的迁移登记、两张表、15 个物理字段及中文表/字段注释、复合外键、检查约束、可空字段和三个业务索引及中文注释。

**范围说明**：本次只在已有的隔离 `adui_scada_test` 上应用增量迁移并执行测试；未删除或重置数据库。尚未从全新隔离数据库验证全部迁移的空库部署，也未执行第二次 `migrate deploy` 的幂等性检查。以上数据库结果来自维护者提供的 Windows 终端日志，不代表当前协作环境自行运行。

OIDC 登录、BFF Cookie/CSRF、工程 HTTP API、真实 IdP 联调及工业现场安全验证均未因此完成。开关继续默认关闭，未完成认证和 ACL 前服务端保持 fail-closed。

## V0.3 第三十三批阶段 B 第一小批：固定 Issuer OIDC Discovery

新增 `apps/server/src/auth/oidc-provider-discovery.service.spec.ts`，通过 Mock Fetch 验证 openid-client 6.8.9 的固定 Issuer Discovery，不调用真实 IdP。覆盖：

- 固定 Issuer、标准 Discovery 文档路径、成功配置缓存及并发调用合并。
- Issuer 不匹配、缺少授权码响应、PKCE S256、RS256 或受支持主体标识时拒绝。
- 声明的授权码许可、openid Scope、Token Endpoint 客户端认证方法与当前策略冲突时拒绝。
- 外部 HTTP、不安全端点、本机回环 HTTP 开关边界及失败重试。
- 错误信息不包含底层网络异常、Issuer、端点或秘密。

维护者需在当前分支执行 `vp check`、`pnpm run test:unit`、`pnpm run docs:check` 和 `pnpm run ready`。本测试只使用 Mock Fetch；即使单测通过，也不代表真实 IdP 联调、OIDC 登录路由、PKCE 回调、会话 Cookie 或 CSRF 已实现。当前 `main.ts` 仍拒绝 `SCADA_OIDC_ENABLED=true`。

## V0.3 第三十三批阶段 B 第二小批：OIDC 一次性登录事务

新增 `apps/server/src/auth/oidc-login-transaction.service.spec.ts`，Mock Prisma 与 openid-client Configuration，不连接真实数据库或 IdP。覆盖：

- 授权码请求固定 Redirect URI、`openid` Scope、State、Nonce 与 PKCE S256。
- State 与浏览器绑定只保存 SHA-256 摘要；AES-256-GCM verifier 密文可正确解密并与 challenge 对应。
- 同一浏览器多标签页绑定复用、不同 State 独立事务。
- 站内回跳路径校验、外部/协议相对/反斜杠/片段/编码控制字符拒绝。
- 跨浏览器、无效 State、过期、未来创建、重复及并发回调拒绝。
- 密文篡改、数据库中的 Nonce/回跳路径篡改、数据库创建和事务异常的安全失败。

当前代码尚未在维护者 Windows 环境执行。需运行 `vp check`、`pnpm run test:unit`、`pnpm run docs:check` 与 `pnpm run ready`；Mock 测试不代表真实 PostgreSQL 并发锁、真实 IdP 回调或 HTTP Cookie 行为已验收。

### 第三十三批阶段 B 第二小批控制字符 Lint 警告修复（2026-11-14）

维护者 Windows `vp check --fix` 报告 OIDC 回跳路径校验触发 `eslint(no-control-regex)`，结果为 0 错误、1 警告。已将正则控制字符检测替换为逐字符 `charCodeAt()` 检查，保留 U+0000–U+001F 与 U+007F 拒绝逻辑；新增原始换行、NUL、DEL 回归输入，未关闭 Lint 规则、未弱化安全校验。

**待维护者复验**：`vp check`、OIDC 登录事务单测、`pnpm run test:unit`、`pnpm run docs:check` 与 `pnpm run ready`。本条记录的是已收到的警告与已提交修复，不代表修复后命令已经通过。

### 第三十三批阶段 B 第一、二小批 Windows 全链验收（2026-11-14）

维护者提供的 Windows PowerShell 日志确认：

- `vp check`：284 个文件格式正确，144 个受检文件零警告、Lint 与 TypeScript 错误。
- `pnpm run test:unit`：42/42 文件、465/465 测试通过；OIDC Discovery 7/7、登录事务 10/10。
- `pnpm run docs:check`：83 个 Markdown 文件通过。
- `pnpm run ready`：最终退出码 **0**；依赖 11 清单/52 Catalog、中文文案 170 文件、SSE 8/8、故障代理 4/4、NestJS E2E 17/17、React/Vue/NestJS 构建全部完成。

该日志验证的是阶段 B 第一、二小批及当时分支代码。第三小批回调服务和测试在该次 Windows `ready` 之后加入，不能将 465/465 或 ready 退出码 0 延伸为第三小批已通过。

### 第三十三批阶段 B 第三小批：OIDC 授权码回调与身份验证（待维护者 Windows 验证）

新增 `apps/server/src/auth/oidc-callback.service.spec.ts`，使用 Mock 授权码兑换、Discovery、Prisma 身份映射和会话签发服务。覆盖固定 Redirect URI、State/Nonce/PKCE 检查参数、可选响应 `iss`、ID Token Claims 的 Issuer/Audience/azp/Subject/时间边界、无 ID Token、OAuth 错误、外部身份未绑定/停用、数据库/IdP 错误脱敏，以及 IdP Access/Refresh/ID Token 不进入服务结果。

**待执行**：`vp check`、`pnpm run test:unit`、`pnpm run docs:check`、`pnpm run ready`。这些 Mock 测试不证明真实 IdP 的 RSA 签名/JWKS 轮换、真实 Token Endpoint、PostgreSQL 并发事务、Cookie/CSRF 或企业 SSO 联调已通过。OIDC HTTP Controller 尚未注册，`main.ts` 对 `SCADA_OIDC_ENABLED=true` 继续 fail-closed。

### 第三十三批阶段 B 第三小批：OIDC 回调测试夹具类型修正（2026-11-14）

维护者 Windows 执行 `vp check --fix` 时，`apps/server/src/auth/oidc-callback.service.spec.ts` 的 Mock 调用记录在 `expectedState` 处触发 TS2322：`string | symbol | undefined` 不能赋给 `string | undefined`。

**原因**：测试夹具 `GrantCall.checks.expectedState` 被手工收窄为 `string`，但 `openid-client@6.8.9` 的 `authorizationCodeGrant` 第三个参数 `checks.expectedState` 还允许 `skipStateCheck` 符号。生产回调代码传入普通 State 字符串没有问题，错误仅发生在测试记录类型。

**最小修复**：新增 `OidcExpectedState` 类型别名，从 `Parameters<OidcAuthorizationCodeGrant>[2]["expectedState"]` 对应的实际函数参数类型派生（通过 `NonNullable` 处理可选 checks 参数），让测试夹具与锁定版本 API 保持一致；不使用 `as string`、不修改第三方类型、不改变生产逻辑。

**待维护者复验**：`vp check`、`pnpm run test:unit`、`pnpm run docs:check` 和 `pnpm run ready`。当前远端代码已修正，但未在本协作环境执行 Windows Vite+，不得将本次修复标记为已通过。

### 第三十三批阶段 B 第三小批：OIDC 回调测试夹具 TS2322 修复及 Windows 全链验收通过（2026-11-14）

维护者最初执行 `vp check --fix` 时，`oidc-callback.service.spec.ts` 的 `GrantCall.checks.expectedState` 手工收窄为 `string`，与 openid-client 6.8.9 实际允许的 `string | symbol | undefined` 不一致，触发 TS2322。

已修复为从真实函数签名派生：

```ts
type OidcExpectedState = NonNullable<Parameters<OidcAuthorizationCodeGrant>[2]>["expectedState"];
```

没有使用强制类型断言，没有修改生产回调逻辑或第三方类型声明。

**维护者随后提供的 Windows 验收日志确认修复已通过：**

- `vp check`：286 个文件格式正确；146 个受检文件零警告、Lint 错误和 TypeScript 错误。
- `pnpm run test:unit`：43/43 测试文件、477/477 测试通过；OIDC Discovery 7/7、登录事务 10/10、OIDC 回调 12/12。
- `pnpm run docs:check`：83 个 Markdown 文件通过。
- `pnpm run ready`：重复执行 477/477 单测、SSE 客户端 8/8、故障代理 4/4、NestJS E2E 17/17，React/Vue 与 NestJS 构建通过；最终退出码 **0**。

因此，原先本节记录的“待维护者复验”已由上述 Windows 实测结果关闭。该结果验证当前分支静态检查、单测和工程质量链，不代表真实 IdP/JWKS 联调、HTTP Cookie/CSRF 或 OIDC 生产启用已验收。

## 2026-11-14 · 第三十三批阶段 B 第三小批 TS2322 修复后 Windows 全链验收通过

维护者补充的 Windows PowerShell 日志确认，OIDC 回调 Mock 类型修复后的当前分支完整质量链通过：

| 验收项                | 实测结果                       |
| --------------------- | ------------------------------ |
| `vp check`            | 286 个文件格式正确             |
| Lint / TypeScript     | 146 个受检文件，零警告、零错误 |
| `pnpm run test:unit`  | 43/43 文件、477/477 测试通过   |
| OIDC Discovery        | 7/7                            |
| OIDC 登录事务         | 10/10                          |
| OIDC 回调             | 12/12                          |
| `pnpm run docs:check` | 83 个 Markdown 文件通过        |
| SSE 客户端            | 8/8                            |
| SSE 故障代理          | 4/4                            |
| NestJS E2E            | 17/17                          |
| React / Vue 构建      | 均成功                         |
| NestJS 构建           | 成功                           |

完整 `pnpm run ready` 最终退出码 **0**。该日志同时再次运行了单测、SSE、故障代理、NestJS E2E 和双框架/服务端构建。

**验收边界**：本结果覆盖第三小批 OIDC 回调服务、Mock 单测、E-011 类型修复及当前工程质量链；不代表真实 IdP/JWKS 轮换联调、HTTP Controller、浏览器 Cookie/CSRF 或工程 API 已完成，也不代表允许解除 `SCADA_OIDC_ENABLED=true` 的 fail-closed 保护。

## 第三十三批阶段 B 第四小批：BFF Cookie 与 CSRF 会话保护（待维护者 Windows 验证）

新增测试：

- `apps/server/src/auth/scada-auth-cookie.spec.ts`：验证 Session Cookie 的 HttpOnly、CSRF Cookie 可读、Secure、SameSite=Lax、Path=/、不设置 Domain、有效期边界及对称清除。
- `apps/server/src/auth/scada-session.guard.spec.ts`：验证 Bearer 兼容、Bearer/Cookie 混用拒绝、Cookie 安全读取、写请求精确 Origin、Fetch Metadata、CSRF 双提交、重复/孤立 Cookie、会话/CSRF 摘要拒绝和审计脱敏。
- `apps/server/src/auth/scada-identity.spec.ts`：验证新会话只保存 CSRF 摘要、有效 Cookie 会话认证、错误 CSRF 拒绝、旧 Bearer 会话不能升级为 Cookie 但仍可 Bearer 认证。
- `apps/server/src/auth/oidc-callback.service.spec.ts`：验证回调服务向未来 Controller 提供本地 CSRF Token，不暴露 IdP Token。

**待执行**：维护者 Windows `vp check`、`pnpm run test:unit`、`pnpm run docs:check`、`pnpm run ready`。本批无 Prisma Schema 或迁移变更；单测使用 Mock，不代表真实浏览器 Set-Cookie、HTTPS 终止代理、Cookie 域名/端口行为或真实 IdP 登录已验收。HTTP Controller 已由第五小批提交，OIDC 启用仍需维护者质量验收。

## 第三十三批阶段 B 第五小批：OIDC BFF HTTP 控制器与认证路由（Windows 验收通过）

新增 `apps/server/test/oidc-auth.controller.e2e-spec.ts`，通过 NestJS TestingModule 与 Supertest 验证真实 HTTP 路由/Guard/响应头，外部 IdP、PostgreSQL 与真实浏览器均使用 Mock/不连接。覆盖：

- OIDC 登录发起 302、固定授权地址、短时 HttpOnly/Secure/SameSite=Lax 浏览器绑定 Cookie、无缓存/无 Referer。
- 同一浏览器多个标签页复用绑定 Cookie；回调转发 State/Code/`iss` 和绑定值，成功后设置 Session HttpOnly 与 CSRF 可读 Cookie，再跳转至站内路径。
- `/me` 未认证拒绝，已认证只返回 tenantId/subjectId 且不缓存、不返回令牌。
- Cookie `/logout` 必须通过 Origin、Fetch Metadata、CSRF 双提交并撤销当前会话；缺少 CSRF 不触发撤销；Bearer 注销继续兼容。
- 审计记录不包含 Session/CSRF Token 或 Origin；默认 `AppModule` 的四条身份路由保持 404。

新增 Cookie helper 测试覆盖浏览器绑定 Cookie、重复 Cookie 名称/多值请求头拒绝。`database.module.spec.ts` 覆盖 OIDC 根模块只挂载身份模块，不挂载工程持久化模块。

**待执行**：维护者 Windows `vp check`、`pnpm run test:unit`、`pnpm run test:e2e:server`、`pnpm run docs:check` 和完整 `pnpm run ready`，最终记录 PowerShell `$LASTEXITCODE`。这些 Mock E2E 不代表真实 IdP/JWKS、浏览器 Secure Cookie、生产 HTTPS 反向代理或企业身份映射已验收。

## 第三十三批阶段 B 第五小批：首次 Windows 静态检查反馈与最小修复（2026-11-14）

维护者首次执行 `vp check --fix`，发现以下问题：

- `oidc-auth.controller.e2e-spec.ts` 的未认证身份测试只使用 Supertest `.expect(401)`，触发 `vitest(expect-expect)`；现已补充对 `response.status` 的显式 Vitest 断言。
- 同一 E2E 将 `response.headers["set-cookie"]` 当作数组调用 `.join()`，但当前 Supertest 类型声明为 `string`，触发 TS2339；现新增 `getSetCookieHeaders()`，兼容字符串/数组，并仅在下一个受控 `__Host-adui-scada-*` Cookie 名称前拆分合并字符串，避免错误拆分 Expires 日期中的逗号。所有 Set-Cookie 数量与内容断言统一使用该函数。
- `database.module.spec.ts` 导入 `ScadaAuthController` 后没有实际使用，触发 `no-unused-vars` 与 TS6133；现增加 `ScadaIdentityModule` Controller 元数据断言，确认认证 Controller 只注册在身份模块中。

上述是代码修复记录，**尚未收到修复后的 Windows 复验日志**。需重新执行 `vp check`、`pnpm run test:unit`、`pnpm run test:e2e:server`、`pnpm run docs:check` 和完整 `pnpm run ready`，最终记录 PowerShell `$LASTEXITCODE`；不得将格式化完成或代码已推送描述为测试通过。对应错误防复发规则记录在 `docs/AI_MISTAKES.md` E-012。

## 2026-11-14 · 第三十三批阶段 B 第四、五小批 Windows 完整验收通过

维护者提供的 Windows PowerShell 日志确认，修复 E-012 后，当前功能分支完成以下验证：

| 验收项                     | 实测结果                       |
| -------------------------- | ------------------------------ |
| `vp check` 格式检查        | 291 个文件正确                 |
| Lint / TypeScript          | 151 个受检文件，零警告、零错误 |
| `pnpm run test:unit`       | 45/45 文件、494/494 测试通过   |
| `pnpm run test:e2e:server` | 4/4 文件、26/26 测试通过       |
| OIDC Controller E2E        | 9/9 测试通过                   |
| `pnpm run docs:check`      | 83 个 Markdown 文件通过        |
| SSE 客户端测试             | 8/8 通过                       |
| SSE 故障代理测试           | 4/4 通过                       |
| React Web 构建             | 成功                           |
| Vue Web 构建               | 成功                           |
| NestJS Server 构建         | 成功                           |
| 完整 `pnpm run ready`      | 最终退出码 **0**               |

本次完整 `ready` 实际执行依赖目录、共享配置、环境变量与换行符、中文文案、Prisma Client 生成、Core 构建、Vite+ 格式/Lint/TypeScript、React/Vue/Draft Storage 类型检查、Server 类型检查、494 项单测、SSE 客户端 8 项、SSE 故障代理 4 项、NestJS E2E 26 项、83 份 Markdown 检查、React/Vue Web 构建和 NestJS 构建。

E-012 的三个问题均已由本次 Windows 复验关闭：401 E2E 存在显式 Vitest 断言；Supertest Set-Cookie 字符串类型已正确处理；身份模块 Controller 元数据断言已生效。上述结果记录的是 Mock OIDC HTTP 路由与工程质量链通过，**不代表真实 IdP/JWKS、生产 HTTPS/反向代理、真实浏览器 Cookie 或企业身份映射已经验收**。阶段 A 的真实 PostgreSQL 迁移测试 17/17 通过记录保持独立，不因本次 `ready` 而扩大其验证范围。

## 第三十三批阶段 B 第六小批：服务端工程 API 待验证（2026-11-14）

本小批准备新增六条工程 HTTP 接口、工程创建/ACL/版本事务、领域异常映射，以及新增仓储单元测试、HTTP E2E 和隔离 PostgreSQL 测试。默认 `AppModule` 继续要求六条工程路由 404；OIDC 启用根模块才挂载工程接口；所有数据库写入仍使用确认的测试隔离环境。

**当前验证结果：未执行。** 当前执行环境没有本仓库依赖、pnpm 和本机隔离 PostgreSQL；不能以第五小批此前的 494/494 单测、26/26 E2E 或完整 ready 退出码 0 代替本小批验证。

维护者 Windows 的必需命令按顺序为：

```powershell
vp check
pnpm run test:unit
pnpm run test:e2e:server
pnpm run docs:check
pnpm run ready
Write-Host "退出码：$LASTEXITCODE"
```

真实数据库验收只允许通过明确配置的本机 `adui_scada_test`：

```powershell
pnpm run db:migrate:status
pnpm run test:db
Write-Host "退出码：$LASTEXITCODE"
```

真实 IdP/JWKS、生产 HTTPS/Cookie 和双框架同源代理尚未验收。只有收到真实日志及最终退出码后，才可更新 PR #55 的第六小批勾选项。

## 2026-11-15 · 第三十三批第六小批补充静态审查（非运行验收）

- 已通过 GitHub 读取候选提交及 1059 个 Git Tree 文件条目，并逐一检查本批新增/变更的 13 个 TypeScript 文件的相对导入，未发现缺失的仓库内源码导入；`../generated/prisma/client.js` 属于按既有规则运行 `pnpm run db:generate` 后生成的 Git 忽略文件，不构成已验证的运行环境。
- 新增工程接口六条成功响应的 `Cache-Control: no-store` 声明，并补充 Bearer HTTP E2E 的缓存响应头与重复工程/非法修订号负面测试。更新 SDD 与需求文件记录候选 API 协议。
- 执行容器中 Node.js 22、TypeScript 5.8.3 可用，但本仓库要求 Node 24、TypeScript 6、pnpm 12 和 Vite+；Git 克隆实测 DNS 失败，错误为 `Could not resolve host: github.com`。因此**不能执行**仓库格式/Lint/类型检查、Vitest、E2E、Prisma 生成、PostgreSQL 事务测试或完整 ready。
- 本次静态检查不能替代维护者 Windows 下 `vp check`、`pnpm run test:unit`、`pnpm run test:e2e:server`、`pnpm run docs:check`、`pnpm run ready`，以及明确隔离测试库内的 `pnpm run test:db`。候选提交未推送至当前 PR 分支，原第五小批验收结果不覆盖本批代码。

## 2026-11-15 · 第六小批创建者状态复核补充（未执行真库验证）

静态安全审查指出：仅在 HTTP Guard 入口验证身份状态，不能保证进入较长的工程创建事务后主体仍保持有效。候选仓储已增加参数化 `SELECT ... FOR SHARE` 与 `active` 检查，配套 Mock 单测与本机隔离 PostgreSQL 停用主体负面测试；真正的事务内身份状态锁定、创建竞争、审计回滚、Cookie 防护及默认 404 仍须执行真实测试并检查退出码。本条是预防性安全增强，不作为新增真实事故或已验收结论。

## 2026-11-16 · 第三十三批第六小批：main.ts EOF 语法修复（待 Windows 回归）

维护者在已推送的分支 `feat/v0.3-oidc-project-api` 上执行 `vp check --fix` 失败：`apps/server/src/main.ts:73:1` 报 `Expected ) but found EOF`。根因是 `void bootstrap().catch(...)` 末行缺少 `);`，导致格式化解析中止。此次代码仅将原末行 `}` 更正为 `});`，没有改变 OIDC 启用逻辑、HTTP 请求体限制或服务安全策略。

已实施的验证：

- 修复文件的 Git Blob SHA 为 `f7b575a927d51311c8a40d5688109e9ec7654e3b`；从仓库源文件重建得到相同 `git hash-object` 值，确认语法检查与提交内容相同。
- 容器 Node.js 22 / TypeScript 5.8.3 `createSourceFile(..., ScriptKind.TS).parseDiagnostics` 报告 **0 个语法错误**。
- **尚未执行**仓库 Node 24 / TypeScript 6 / Vite+ 的真实 `vp check`、单元测试、HTTP E2E、`pnpm run ready` 或隔离 PostgreSQL 测试，不能将语法恢复误记为第六小批验收通过。

维护者须先同步本修复提交，再运行 `vp check`（不需要仅为修括号执行 `--fix`），按实际报错修复后执行 `pnpm run test:unit`、`pnpm run test:e2e:server`、`pnpm run docs:check`、完整 `pnpm run ready` 与最后退出码。真实数据库回归只在已确认的本机 `adui_scada_test` 隔离库运行 `pnpm run test:db`。本条对应 `docs/AI_MISTAKES.md` E-013。

## 2026-11-16 · 第三十三批第六小批：Windows 工程质量链验收通过

维护者提供 Windows PowerShell 实测日志，涵盖第六小批修复后的工程 API 和新增测试。功能分支 `feat/v0.3-oidc-project-api` 已确认当前格式化提交为 `e15f058b7d557cd394184f8dec03bb2c7056f7a0`，它基于 EOF 修复提交 `79f7ed5a`。**本次日志未单独记录 `git rev-parse HEAD`，因此 GitHub HEAD 与测试时工作树的一致性仍以维护者本地 Git 记录为准。**

| 验收项                               | 2026-11-16 实测结果                                               |
| ------------------------------------ | ----------------------------------------------------------------- |
| `vp check`                           | 297 个文件格式正确，157 个受检文件零警告、零 Lint/类型错误        |
| `pnpm run test:unit`                 | 46/46 测试文件、505/505 项通过；`project-api.store.spec.ts` 10/10 |
| `pnpm run test:e2e:server`           | 5/5 测试文件、40/40 项通过；`projects-api.e2e-spec.ts` 13/13      |
| `pnpm run ready` 中 SSE 客户端测试   | 8/8 通过                                                          |
| `pnpm run ready` 中 SSE 故障代理测试 | 4/4 通过                                                          |
| `pnpm run docs:check`                | 83 个 Markdown 文件通过（在本次验收日志对应的工作树上）           |
| Web React/Vue 构建                   | 两端成功                                                          |
| NestJS Server 构建                   | 成功                                                              |
| 完整 `pnpm run ready`                | **退出码 0**                                                      |

这次 HTTP E2E 的 `Health Check has failed` 日志为模拟就绪检查失败并验证 HTTP 503 的预期场景；E2E 最终 40/40 通过。E-013 的 `main.ts` EOF 括号问题已在 Windows 实测 `vp check` 中复验关闭。新增工程 API 的单测、Mock HTTP E2E、默认 AppModule 路由 404 验证属于本次工程质量链；**并不代表实际 PostgreSQL 事务、真实 OIDC 提供方、浏览器安全 Cookie 或生产网络配置已通过验证**。

**未完成的专项验证**：本次日志没有 `pnpm run test:db`，新增的 `project-api.db-spec.ts` 真实 PostgreSQL 场景（创建、隔离、并发、主体停用、审计失败回滚）仍需在确认的本机隔离 `adui_scada_test` 中执行；真实 IdP/JWKS、生产 HTTPS 终止代理及 React/Vue 同源 API Client 继续待验收。此前阶段 A 17/17 真实数据库通过记录不替代本次新数据库测试。

本条为维护者日志的历史验收证据；**本次文档更新后的新提交未在该日志中运行 `docs:check` 或 `ready`**，需要独立复核。不对生产设备执行写入。

## 2026-11-16 · 第三十三批第六小批 PostgreSQL 隔离事务验收通过

维护者已在 Windows 以 `127.0.0.1:15432/adui_scada_test` 为目标运行真实数据库专项检查。`db:validate` 通过；`db:migrate:deploy` 检查到四项迁移且没有待应用项；`db:migrate:status` 显示数据库结构最新。`pnpm run test:db` 最终通过 **3/3 个测试文件、22/22 个用例**：OIDC Schema 5/5、工程版本事务 11/11、工程 API 事务 6/6。

首次运行 `test:db` 时，因未显式设置 `SCADA_TEST_DATABASE_URL` 而被三个测试文件主动拒绝（0 个测试执行，退出码 1）；补充指向独立 `adui_scada_test` 的受控环境变量后，重新运行全部 22 项测试通过。原始失败属于安全门禁正常触发，不是业务断言失败，也没有放宽测试库检查。

本次结果与先前 **505/505 单元测试、40/40 HTTP E2E、`ready` 退出码 0** 分别成立，不能把已有隔离库的“无待应用迁移”误认为验证过全新空库初始化。真实 IdP、HTTPS Cookie、反向代理和 React/Vue 同源 API Client 尚未验收。

## 2026-11-16 · 全新空库首次迁移与重复部署：工具准备完成，真库待执行

为独立验证空库初始化和迁移幂等性，新增 `scripts/verify-fresh-postgres-migrations.mjs`，**只连接人工新建且为空的 `adui_scada_fresh_*` 本机数据库**。脚本先检查用户对象和非系统 Schema，再首次执行 `db:migrate:deploy`，核对与仓库目录一致的迁移登记和八个预期业务表；第二次执行 `db:migrate:deploy`、`db:migrate:status` 后比较迁移元数据完全一致。脚本不执行数据库创建、删除、重置或清理，也不改变原 `.env` 文件。

独立验证已完成：`node --check` 成功，`node --test scripts/verify-fresh-postgres-migrations.cases.mjs` **6/6 通过**（在当前协作容器 Node 22 环境）。**没有连接真实 PostgreSQL，也未运行两次 migrate deploy；空库迁移专项继续待维护者 Windows 实测**。此新增脚本的仓库 `vp check`、`ready`、`docs:check` 均需在应用补丁后复验。

## 2026-11-16 · 空库迁移测试文件 Node.js Promise Lint 修复（待复验）

维护者在最新空库迁移工具提交上执行 `vp check --fix`，格式化成功，但 `scripts/verify-fresh-postgres-migrations.cases.mjs` 因 `node:test` 的 `describe` 和六个 `it` 调用返回 `Promise<void>`，触发 **7 条 `typescript(no-floating-promises)` 警告**。此日志的“格式化完成”不代表全仓零警告通过。

采用最小修复：为测试注册添加一处 `void describe` 和六处 `void it`，不修改既有断言或安全校验；记录为 `docs/AI_MISTAKES.md` E-014。**修改后还没有维护者 Windows 的 `vp check`、6/6 `node --test`、`docs:check` 或完整 `ready` 复验结果**，不覆盖此前既有隔离数据库 `test:db` 22/22 的独立通过记录。全新空库首次迁移与二次部署仍未取得真实 PostgreSQL 日志。

## 2026-11-16 · E-014 Windows 复验通过，空库迁移专项仍待执行

维护者提供的 Windows PowerShell 完整日志确认：新增 Node 内置测试 `node --test scripts/verify-fresh-postgres-migrations.cases.mjs` **6/6 通过**；`vp check` **299 个文件格式正确、159 个文件零警告/零错误**，先前的 7 条 `typescript(no-floating-promises)` 警告已消失；`pnpm run docs:check` **83 个 Markdown 文件通过**。随后完整执行 `pnpm run ready`，包括依赖 Catalog 11 清单/52 项、环境配置/LF/中文文案、Prisma Client 7.10.1 生成、Core 构建、React/Vue/NestJS 类型检查、**46 文件 505/505 单测**、SSE 客户端 **8/8**、故障代理 **4/4**、**5 文件 40/40 NestJS HTTP E2E**（工程 API E2E 13/13）、83 份文档检查、React/Vue 与 NestJS 构建，最终 `$LASTEXITCODE` 为 **0**。E-014 经本次 Windows 实测关闭。

HTTP E2E 中的 `Health Check has failed` 以及 HTTP 503 是预期负面测试，最终 E2E 40/40 通过，不属于运行失败。此次日志没有单独输出 `git rev-parse HEAD`；GitHub 查询当前 PR #55 分支的最新格式化提交是 `7e5aac77c6a322adc4893f7f38da202734d5282a`，**不能将其等同于测试日志独立证明的提交标识**。

**验证边界**：本次 6/6 是隔离数据库目标校验的纯逻辑测试，**没有实际运行** `node scripts/verify-fresh-postgres-migrations.mjs <数据库名>`，没有证明全新空库首次部署和重复部署幂等性；此前已在 `adui_scada_test` 上通过的 22/22 真实 PostgreSQL 事务测试是另一项独立验收。真实 IdP/JWKS、HTTPS Cookie/反向代理、React/Vue 双框架 API Client 和工业现场安全仍未验收。

本条是对维护者实际运行日志的归档。**此后文档提交未包含在该次 `docs:check` 和 `ready` 验收中**，须针对新文档提交再次执行 `pnpm run docs:check`。未更改依赖、迁移、设备连接或工业写入。

## 2026-11-16 · 本机全新隔离 PostgreSQL 空库首次迁移与重复部署通过

维护者 Windows 实测执行 `pnpm run docs:check`，**83 份 Markdown 文件通过**；随后运行 `node scripts/verify-fresh-postgres-migrations.mjs adui_scada_fresh_20261116`，目标为本机 `127.0.0.1:15432/adui_scada_fresh_20261116`。脚本首先确认空库，首次执行 `prisma migrate deploy` 将现存四项迁移全部应用成功：`20261112000000_init_scada_projects`、`20261112170000_add_chinese_table_comments`、`20261113000000_trusted_identity_sessions`、`20261114000000_oidc_identity_transactions`。第二次 `prisma migrate deploy` 提示无待执行迁移，`prisma migrate status` 显示数据库结构最新；脚本确认四项登记、预期业务表及前后二次迁移元数据一致，最终退出码 **0**。脚本保留数据库，未创建、删除、重置或清理现有数据库。

日志在首次迁移后出现一次 Node.js `DEP0190` 警告：Windows 下 `spawnSync` 对 `pnpm.cmd` 使用 `shell: true` 及参数数组。**这不推翻本次迁移及幂等性验收，但属于已发生的进程安全问题，记录为 E-015。** 本批最小修复改为解析已安装的服务端 Prisma 7 CLI，并通过 `process.execPath` 无 shell 启动固定的 `migrate deploy/status`。协作容器 Node.js 22 已完成语法校验、既有空库目标保护 6/6 和模拟 Prisma CLI 子进程参数/环境传递测试；**Windows Prisma 7.10.1 的新调用路径与 `vp check`、`ready` 尚未实际复验**，不可将 E-015 提前标记为关闭。

`adui_scada_fresh_20261116` 现已部署迁移，不再是空库。要专项验证新启动方式，须另建一个**从未使用过**的本机 `adui_scada_fresh_*` 空库；不得对已通过验收的开发库、现有测试库或本次空库执行清理、重置或删除。真实 OIDC/JWKS、HTTPS 浏览器 Cookie/反向代理、React/Vue 共享 API Client 与工业现场安全仍未验收。此验收日志没有单独输出 `git rev-parse HEAD`，不能把 GitHub 分支 SHA 当作本机执行证明；新文档提交后还须再次运行 `docs:check`。

## 2026-11-16 · E-015 Windows 真实 Prisma 无 shell 子进程复验完成

维护者在修复 `spawnSync` 无 shell 调用后，先执行 `node --test scripts/verify-fresh-postgres-migrations.cases.mjs` **6/6 通过**，`vp check` **299 个文件格式正确、159 个受检文件零警告/错误**，`pnpm run docs:check` **83 个 Markdown 文件通过**。完整 `pnpm run ready` 已执行，**505/505 单测**、**40/40 HTTP E2E**、SSE 客户端 8/8、故障代理 4/4、React/Vue/NestJS 构建均通过，最终退出码 **0**。以上结果来自维护者 2026-11-16 Windows PowerShell 日志；未单独记录本地 Git SHA，不把远程提交 SHA 冒充本机实测提交证明。

随后维护者另建并检查本机新空库 `127.0.0.1:15432/adui_scada_fresh_20261116_b`，执行 `node scripts/verify-fresh-postgres-migrations.mjs adui_scada_fresh_20261116_b`：首次 `migrate deploy` **4/4 项迁移全部应用**，第二次报告 `No pending migrations to apply`，`migrate status` 显示 `Database schema is up to date!`；脚本确认迁移元数据在重复部署后不变，最终 `$LASTEXITCODE` 为 **0**。**本次真实 Windows Prisma 7.10.1 子进程未再出现 Node.js DEP0190**，E-015 已关闭；旧空库 `adui_scada_fresh_20261116` 与新空库 `adui_scada_fresh_20261116_b` 都保留，脚本未删除、重置或清理它们。

日志中 Prisma 提示可升级至 `8.0.0-rc.33` 只是更新提醒，不是构建或迁移错误，本批仍使用已锁定的 **Prisma 7.10.1**，不升级依赖或变更迁移历史。当前工程质量、本机真实 PostgreSQL 事务 22/22、两座新空库首次部署与幂等性回归均具备独立证据，**真实 IdP/JWKS、生产 HTTPS Cookie/代理、React/Vue 同源工程 API Client 和工业现场安全仍未验收**。本次仅补录文档，文档提交后仍需要重新运行 `pnpm run docs:check`。

## 2026-11-16 · 第三十三批第七小批：框架无关工程 API Client（代码候选，待 Windows 全链）

本批在已有六条受保护工程 API 与 ADR-0065 契约上新增独立工作区包 `@adui/scada-api-client`（`packages/api-client`）。统一封装同源 `/api/v1`、`credentials: same-origin`、`redirect: error`、`cache: no-store`、Cookie CSRF 双提交请求头、受控中文错误类型、响应字段与时间校验、调用 Core 的 `parseServerProjectSaveRequest` 和 `readProjectSnapshot` 完整性检查；只提供 `/auth/me`、`/auth/logout`、工程创建/列表/详情/版本列表/读取/CAS 追加。不提供可配置外站 URL、Bearer 凭据、Token 持久化、设备读写、自动重试或正式发布。

新增 `packages/api-client/test/api-client.test.ts` Mock Fetch 测试，覆盖固定同源请求、身份响应字段白名单、CSRF 缺失/重复/伪造在发送前拒绝、工程创建字段白名单、路由 ID、摘要与分页、SHA-256 快照校验、CAS 冲突/修订号一致性、状态码映射、HTML/错误 JSON/异常响应和网络失败时不重试。React 与 Vue 各自在依赖中引用相同的工作区包；**当前尚未改写 Studio 的实际保存按钮、历史草稿或登录页面，也未配置开发代理和真实 IdP**。

**已执行的有限验证**：协作容器 Node.js 22 / TypeScript 5.8.3 使用临时 Core 类型声明完成该包源代码类型检查（0 个诊断）；通过临时模拟 Core 的 Mock Fetch 烟测，核对创建工程、受控同源请求、CSRF、列表、409 错误和注销。以上不等价于仓库 TypeScript 6.0.3、Vite+、Vitest 全量测试，也不构成真实 HTTP、浏览器 Cookie 或 PostgreSQL 联调。新增工作区包的 `pnpm-lock.yaml` 仅由既有工作区依赖链接推导并作最小增量，协作环境无法联网运行 pnpm 12.18.0；**须由 Windows 维护者执行 `pnpm install --lockfile-only`、`pnpm install --frozen-lockfile` 和 `pnpm run ready` 实际复验锁文件**，如 pnpm 生成差异，以该命令的真实输出为准。

未完成：新增 Mock Fetch 测试在仓库真实 Vite+ 下运行；两端 Studio UI 接线、同源代理、真实 OIDC/JWKS、HTTPS Cookie/Origin/Fetch Metadata 和浏览器双向工程互通。第六小批 505/505 单测、40/40 E2E 及 E-015 数据库验收仅针对先前代码；**不能冒充第七小批质量验收通过**。

## 2026-11-16 · 第三十三批第七小批共享 API Client：Windows 质量验收通过

维护者上传的 Windows PowerShell 完整日志证明，新增 `@adui/scada-api-client` 的工程质量链已完成本机验收：

| 检查项                               | 实测结果                                                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `vp check`                           | 303 个文件格式正确，161 个受检文件零警告、零 Lint/类型错误                                         |
| `deps:check` / `config:check`        | 12 个清单、52 项 Catalog；10 个 TSConfig 消费端                                                    |
| `env:check` / `messages:check`       | 根 `.env` 与 LF 约束通过；187 个自有代码/配置文件中文文案检查通过                                  |
| `typecheck:web` / `typecheck:server` | React、Vue、草稿仓储、共享 API Client、NestJS 类型检查通过                                         |
| `pnpm run test:unit`                 | 47/47 个测试文件、**520/520 项通过**；`packages/api-client/test/api-client.test.ts` 新增 **15/15** |
| SSE 客户端 / 故障代理                | 8/8、4/4 通过                                                                                      |
| `test:e2e:server`                    | 5/5 测试文件，40/40 项通过；工程 API HTTP E2E 13/13                                                |
| `pnpm run docs:check`                | 83 个 Markdown 文件通过                                                                            |
| React / Vue / NestJS 构建            | 全部成功                                                                                           |
| 完整 `pnpm run ready`                | **最终 `$LASTEXITCODE = 0`**                                                                       |

`Health Check has failed` 与 HTTP 503 对应 NestJS 健康检查的预期负面 E2E 场景，本次 E2E 最终 40/40 通过。最新 GitHub 功能分支格式化提交为 `d95bf2244390597394850c939980e076c9bf2fbf`，该提交仅调整 API Client 源码与测试格式；**日志没有独立输出本地 `git rev-parse HEAD`，不能将远程 SHA 当作维护者运行时的 SHA 证明**。

**尚未验收**：本次上传日志未列出 `pnpm install --lockfile-only`、`pnpm install --frozen-lockfile` 的独立执行与结果，故锁文件冻结安装专项仍待确认；运行 `ready` 并不替代该检查。React/Vue Studio 尚未实际调用共享客户端，浏览器同源代理、真实 IdP/JWKS、HTTPS Secure/SameSite Cookie 与 Origin/Fetch Metadata、双框架工程互通和生产工业安全均未验收。本次只是追加验证文档；**该文档提交本身尚未经过新的 `docs:check`**。

## 2026-11-16 · 第三十三批第七小批：pnpm 冻结锁文件与最新文档复验通过

维护者 Windows PowerShell 实测 `pnpm install --frozen-lockfile`：`Scope: all 12 workspace projects`；锁文件通过供应链策略校验；`Lockfile is up to date, resolution step is skipped`；使用 **pnpm 12.18.0**，命令成功结束。随后 `pnpm run docs:check` 静态检查 **83 个 Markdown 文件通过**，最终 `$LASTEXITCODE` 为 **0**。因此第七小批新增 `packages/api-client` 后，**冻结锁文件安装与当前文档静态检查门禁均已由 Windows 运行结果证实**。

该验证与前一份 `vp check`（303 文件格式/161 受检零警告错误）、`pnpm run ready`（520/520 单测，新增 Mock Fetch 15/15；NestJS E2E 40/40；退出码 0）形成第七小批工程质量验收证据。**本次日志没有独立执行 `pnpm install --lockfile-only`**，不能写成已运行；`--frozen-lockfile` 校验通过不要求额外变更锁文件。日志未输出独立的本地 `git rev-parse HEAD`，不把远程 SHA 冒充本地测试 SHA。此次仅更新验收文档，**新文档提交后的 `docs:check` 尚未执行**。

未完成：React/Vue Studio 调用共享 API Client、浏览器同源代理、真实 OIDC/JWKS 身份、HTTPS Secure/SameSite Cookie/Origin/Fetch Metadata、双框架工程互通及生产工业安全。OIDC 默认关闭，工程 API 仍只在完整配置下受控启用，不开放设备写入。

## 2026-11-16 · 第三十三批第八小批：React/Vue 双端服务端工程操作接线（候选，待实测）

本批在第七小批共享 API Client 上新增 `packages/api-client/src/studio-session.ts`，对服务端工程保存维护**仅在当前浏览器会话有效**的 CAS 基线。新工程在服务端明确返回 404 后尝试创建；已有工程必须由用户**显式载入服务端最新版本**建立基线后才可追加。保存前对照最新远程修订号、租户和主体，服务端版本推进、身份变化、409 冲突均拒绝覆盖；网络异常不自动重试，也不访问 IndexedDB。

React 的 `apps/web-react/src/studio/StudioPage.tsx` 与 Vue 的 `apps/web-vue/src/studio/StudioPage.vue` 以一致的“服务端工程”独立菜单提供检查会话、创建/追加服务端工程、分页查询版本、查看 SHA-256 校验后的内容差异与**确认后载入服务端历史**。原来的“保存草稿”“本地版本历史”保持独立；服务端操作失败不得清除、覆盖或恢复本地草稿，也不得改变当前画布。载入远程版本需先显式确认，再停止并等待本地自动保存退出后替换当前编辑内容；本地历史载入、IndexedDB 草稿恢复、JSON 导入会失效旧的服务端 CAS 基线，避免使用非当前服务器内容进行误保存。

新增 `packages/api-client/test/studio-session.test.ts` 九个 Mock 测试，覆盖首次创建、缺少基线拒写、载入最新版本后 CAS、旧版本拒写、他端更新、身份变化、409 后失效基线、本地恢复重置和同一会话重复提交。测试目前是**已新增但未经仓库 Vite+ 实测的候选代码**；本次协作环境不能运行完整依赖与 Windows 本地浏览器，**没有执行新的 `vp check`、`pnpm run ready`、React/Vue 浏览器 E2E 或真实 OIDC 网络联调**。第七小批既有 520/520 单测、40/40 E2E 和冻结安装记录不能替代本批新增代码验收。

服务端默认 `AppModule` 只挂健康检查，OIDC/工程 API 仍默认关闭，因而在默认开发服务器中点击服务端菜单可能得到 404；这属于既有 fail-closed 安全策略，并不代表当前已配置真实业务保存。两端 Vite 开发代理未在本批开放 `/api/v1`；真实 IdP/JWKS、HTTPS Cookie/CSRF/反向代理、双框架浏览器读写往返均待专项配置和验证。没有开放工业设备写入、发布或自动服务器保存。

## 2026-11-16 · 第三十三批第八小批首次 Windows Lint：19 条 unbound-method 警告（E-016）

维护者执行 `vp check --fix`：Vite+ 在 `packages/api-client/test/studio-session.test.ts` 中发现 **19 条 `typescript(unbound-method)`**，汇总为 `Found 0 errors and 19 warnings in 163 files`；格式化阶段报告成功。该结果**不是零警告验收通过**，也不能据此判断 9 项会话测试已经运行。

已定位为 Mock 夹具 `const client: ScadaApiClient` 宽化后，`api.getMe/getProject/createProject/appendVersion` 被当成潜在依赖 `this` 的接口方法。候选最小修复改为 `const client = { ... } satisfies ScadaApiClient` 保留 Vitest Mock 类型，并将 6 处 `vi.mocked(api.*)` 改为 Mock 本身的 `.mock*` 调用，保留 9 个测试、29 个 `expect` 调用及业务断言。没有修改正式业务 API、认证或 CAS 规则，没有关闭 Lint。

**本次仅核查 GitHub 仓库代码及上传日志，未能在维护者 Windows 环境执行修复后 `vp check` 或 `pnpm run ready`。** 请复验 `vp check`（零警告/错误）、`pnpm run test:unit`（新增 9 项运行通过）、`pnpm run ready`（完整退出码 0），再关闭 E-016。真实 OIDC/JWKS、HTTPS Cookie、代理及 React/Vue 服务端往返仍未验收。

## 2026-11-16 · 第三十三批第八小批 Windows 最终验收、E-016 关闭

维护者 Windows 实测：完整 ready 中 305 文件格式正确、163 文件零警告；单测 48/48 文件、529/529 项，其中共享 CAS 会话 9/9；HTTP E2E 40/40、SSE 客户端 8/8、故障代理 4/4、React/Vue/NestJS 类型检查及构建全部成功，ready 退出码 0。React 与 Vue 的 1440×900、1024×768 浏览器回归各 19/19，历史版本保存取消/确认、跨刷新持久化和跨 Origin 隔离均通过。E-016 原 19 条 unbound-method 警告经真实 Windows 复验关闭。此结果**不等于真实 OIDC/HTTPS 与服务器跨框架写入已通过**。

## 2026-11-16 · 第三十三批第九小批：本机 OIDC HTTPS 代理候选（待 Windows 验收）

新增 scripts/oidc-https-dev-proxy.mjs 与 .d.mts 类型声明，Vue/React Vite serve 仅在 SCADA_OIDC_DEV_HTTPS_ENABLED=true 时读取本机 TLS 文件，并代理精确的 /api/v1 路由到固定回环 NestJS。必须非生产、Web/NestJS 绑定 127.0.0.1、可信 OIDC 已启用、React/Vue 独立端口与双 HTTPS Origin 白名单精确匹配，回调使用预注册固定路径；不允许不安全 HTTP OIDC 或模拟 API 冲突。默认 HTTP /demo 模式和生产构建不变，无 CORS 开放或 PLC 写入。

已执行：协作容器 Node 22 中两个脚本 node --check 通过，源文件 Git Blob 一致性核对通过，10/10 项 Node 内置配置安全测试通过。尚未执行仓库 TypeScript 6、Vite+、完整 ready、真实 TLS/IdP 登录、双框架工程 API 写入往返。由于本次仅新增候选代码，**不得声称真实身份或生产安全验收完成**。最新文档提交本身也需另外执行 docs:check。

## 2026-11-16 · 第三十三批第九小批 Windows 验收与第十小批 HTTPS 只读探针

维护者提交的 Windows PowerShell 完整日志确认：`pnpm run test:oidc:proxy` **10/10**，`vp check` **308 个文件格式正确、166 个受检文件零警告/错误**；完整 `pnpm run ready` 包含 Vitest **48/48 文件、529/529 项**、SSE 客户端 **8/8**、故障代理 **4/4**、HTTPS 配置安全测试 **10/10**、NestJS E2E **40/40**、83 个 Markdown 校验和 React/Vue/NestJS 构建，最终 `$LASTEXITCODE` **0**。日志未独立记录 `git rev-parse HEAD`，不将远程 SHA 冒充为 Windows 运行时提交指纹。

第十小批新增 `scripts/verify-oidc-https-readonly.mjs` 与同目录安全用例，只使用可信 TLS 发起两个回环 HTTPS Origin 的匿名 `GET /api/v1/auth/me`。拒绝非本机或不安全配置、证书校验失败、跳转、非 401、HTML 回退、无效 JSON 及不符合现有 NestJS 未认证响应契约。请求不带 Cookie、不会登录或写入数据库。新增独立离线测试命令 `pnpm run test:oidc:https:readonly` 并纳入 `ready`；真实网络检查 `pnpm run verify:oidc:https:readonly` 必须单独显式运行，**不纳入默认 ready**。

协作容器 Node.js 22 对候选脚本执行了语法检查和 Node 内置测试，**9/9 通过**。本次新增文件入库后的 Windows `vp check`、完整 `ready`、实际 TLS 握手、真实 IdP 登录、Secure Cookie/CSRF 和 React/Vue 服务端工程版本往返**均待独立验收**。第九小批的工程质量链通过不等于第十小批或真实认证通过。默认 OIDC 关闭，PR #55 保持 Draft，不开放匿名写入或设备写入。

## 2026-11-16 · 第三十三批第十小批 Windows 验收及真实探针失败诊断

维护者上传原始 PowerShell 日志：`pnpm run test:oidc:https:readonly` **9/9 通过**；`vp check` **310 个文件格式正确、168 个受检文件零警告/Lint/类型错误**；`pnpm run docs:check` **83 份 Markdown 通过**；完整 `pnpm run ready` 包含 48/48 Vitest 文件、**529/529** 单测、SSE 8/8、TCP 故障代理 4/4、OIDC 代理配置 10/10、HTTPS 只读离线探针 9/9、HTTP E2E **40/40**、React/Vue/NestJS 构建完成，**最终退出码 0**。此前第九小批质量验收同样通过，但不能替代真实 TLS 和登录联调。日志未包含本地 `git rev-parse HEAD` 独立结果。

随后维护者显式执行 `pnpm run verify:oidc:https:readonly`，输出通用“请检查本机证书信任、两端代理和服务端安全配置”并以 **退出码 1** 结束。**当前真实 HTTPS 探针未通过**；日志没有给出具体环境配置或 Node 网络错误码，不能认定是证书不可信、服务未启动、OIDC 未启用或其他某项的确定故障。默认 `.env.example` 的 `SCADA_OIDC_ENABLED=false` 和 `SCADA_OIDC_DEV_HTTPS_ENABLED=false` 将使该专项按设计失败；完整 `ready` 不会自动启动 HTTPS 开发服务。

为改进定位而不泄露敏感内容，本次在匿名只读探针 CLI 入口增加固定中文失败类别和白名单 TLS/网络错误映射，并增加两项离线测试：配置缺失、安全 TLS 信任、IP SAN、端口未监听、异常契约和未知错误均不能输出原始秘密。协作环境 Node.js 22 语法检查及更新后的 **11/11** 项离线测试通过；在缺少 OIDC 联调配置时该 CLI 仍以失败退出。**本次新的代码尚未在 Windows 执行 `vp check`、`ready` 或真实 TLS 探针**，不能将 11/11 候选测试外推为本机或生产验收。

仍待维护者在独立非生产环境准备可信 HTTPS 证书、真实 IdP、注册回调及预绑定测试主体，启动 NestJS/React/Vue 后执行真实匿名只读 401 验收；后续再验 Secure Cookie/CSRF 和 React↔NestJS↔Vue 服务端工程版本/CAS/IndexedDB 安全。不绕过鉴权，不接触生产库或设备写入。PR #55 继续 Draft，不合并。

## 2026-11-16 · OIDC Lab Docker 依赖栈候选静态验证

在隔离 Node.js **22.16.0** 环境中执行 `node --check scripts/prepare-oidc-lab.mjs`、`node --check scripts/prepare-oidc-lab.cases.mjs` 和 `node --test scripts/prepare-oidc-lab.cases.mjs`，新增准备逻辑的 **6/6** 项离线测试通过，覆盖高熵随机凭据、首次文件、重复执行保留秘密、缺少 `.env`、不安全监听与非法端口、既有机密文件损坏拒绝重置。使用 Python YAML/JSON 解析确认 Compose 结构包含 PostgreSQL、Redis、Keycloak 及 `adui-scada` Realm 的 `adui-scada-bff` Client。以上测试使用隔离临时目录和 Mock 证书准备，不曾启动 Docker、创建真实数据卷或登录身份提供方。

根 `.env.example` 在保持现有默认值与 OIDC 禁用状态的前提下，增加 Lab 端口；根 `scripts/check-env-config.mjs` 同步校验新环境变量，依赖保护测试加入 `ready`。**候选入库后的 Windows `vp check`、`pnpm run env:check`、`pnpm run ready`、`docker:lab:up`、真实 Keycloak TLS/Discovery、数据库与 Redis 连通性、以及完整 OIDC 回调/Cookie/CSRF 均待维护者实测**；不将离线 YAML/JSON 解析记作真实容器正常运行。

## 2026-11-16 · 第三十三批真实 OIDC 联调定位跨模块 Guard 注入缺陷（E-018）

维护者 Windows 实测：Keycloak 26.8.2 已完成 Realm 导入，可信 OIDC Discovery HTTP 200；独立 PostgreSQL `adui_scada_oidc_lab` 在回环 15433 上实际应用全部四项历史 Prisma 迁移，`migrate status` 报告 Schema 最新；React Vite HTTPS 15173 启动成功。**NestJS 未启动成功**：`OidcEnabledAppModule` 装配到 `ProjectApiModule` 时，`ScadaSessionGuard` 无法解析 `ScadaSecurityAuditService`（索引 1），因此前端 `/api/v1` 代理连接回环 13001 被拒绝，真实匿名只读探针退出码 **1**。本次失败不应归因于 Keycloak Realm、TLS 证书或数据库迁移；且未完成真正的登录、Cookie/CSRF 与跨框架工程往返。

代码修复仅在 `ScadaIdentityModule` 导出共享 `DatabaseModule`、审计服务、OIDC 配置 Token；现有默认 AppModule 仍不加载受保护路由或数据库。新增一项模块导出契约单测及两项真实 OIDC 根模块装配 E2E；E2E 通过测试配置和 Prisma Mock 避免访问任何实际 IdP/数据库，并验证匿名 `/api/v1/auth/me` 和 `/api/v1/projects` 返回 401 JSON。**新提交尚未执行 Windows `vp check`、`pnpm run test:unit`、`pnpm run test:e2e:server`、完整 `ready` 或实际 NestJS 联调启动**，不得声称通过。恢复联调后先验证 13001 监听，再执行真正的 HTTPS 匿名只读探针；后续需受控轮换已在聊天粘贴的本机测试凭据，不在仓库记录值。

## 2026-11-16 · 第三十三批第十二小批 Windows 实测结项：E-018 已关闭，双 Web HTTPS 匿名 401 通过

维护者在 Windows / PowerShell / WebStorm 使用功能分支代码完成了实际验收（上传日志未单独提供 `git rev-parse HEAD`，本记录**不将远程 HEAD 误称为本机提交指纹**）：

- `pnpm run test:e2e:server`：**6/6 文件、42/42 用例通过**；新增 `oidc-module-bootstrap.e2e-spec.ts` 的 2/2 真实 OIDC 根模块装配与未认证 401 检查通过。
- `vp check`：**315 个文件格式正确、171 个受检文件零 warning/Lint/类型错误**；后续 `vp check --fix` 也显示 171 个受检文件零告警。
- 完整 `pnpm run ready` 顺序执行完成且紧随其后的失败即停止检查未抛异常。包含 Vitest **48/48 文件、530/530 单测**；SSE 8/8、TCP 故障代理 4/4、OIDC 代理 10/10、Lab 准备 6/6、HTTPS 匿名探针离线 11/11、NestJS HTTP E2E 42/42、83 份 Markdown 文档检查及 React、Vue、NestJS 构建。原始日志没有单独打印 `ready` 的数值退出码，不能伪造该字段。
- 真实 NestJS `OidcEnabledAppModule`、`ProjectApiModule` 与 `ScadaIdentityModule` 均已初始化，身份与工程路由已注册，并明确输出 `Nest application successfully started`；PowerShell `Get-NetTCPConnection -LocalPort 13001 -State Listen` 证实 **127.0.0.1:13001 在监听**。
- `NODE_USE_SYSTEM_CA=1` 环境下独立执行 `pnpm run verify:oidc:https:readonly`：**React/Vue 共 2 个本机 HTTPS Origin 均返回受控 401 JSON，最终退出码 0**。先前 Vite `ECONNREFUSED` 是 NestJS 依赖注入失败后的连锁影响，现已复测解除；E-018 关闭。安全审计中 `malformed_authorization` 与 401 体现匿名拒绝；启动后观察到的 302 只能说明有重定向响应，**不能直接证明登录成功**。

**验收范围与待办**：本次确认真实 TLS/同源转发/NestJS 匿名拒绝链路可达，以及实际根模块启动成功；没有收到浏览器 OIDC 完整登录、Keycloak `sub` 到隔离库可信主体预绑定、Secure/SameSite Cookie、CSRF 写请求、React ↔ NestJS ↔ Vue 工程版本历史/CAS 往返的实测通过证据。默认 OIDC 关闭策略、数据库隔离和工业只读边界不变。维护者此前在对话中粘贴的本机 Lab 密钥应受控轮换，不在仓库复制或回显。文档追记后新的 `docs:check` 尚未运行。

## 2026-11-16 · 第三十三批第十三小批 OIDC 受控身份绑定候选验证

新增 `scripts/oidc-lab-identity.mjs`，复用服务端现有 `pg` 依赖，严格限制本机 `adui_scada_oidc_lab`、已登记 Keycloak Issuer、HTTPS/Origin/OIDC 配置、用户名/主体标识模式与独立的数据库事务，不提供匿名注册、工程 ACL 授予或设备写入。默认只读预览统一回滚，显式 `--apply --confirm-lab adui_scada_oidc_lab` 才可能写入身份映射。新增 `scripts/oidc-lab-identity.cases.mjs` 的 14 项隔离测试。

已对 GitHub 候选源码执行动态语法编译及测试逻辑模拟：在无 Node 文件系统/数据库网络的 V8 隔离环境载入原脚本主体和原测试回调，用 Mock PostgreSQL 和 URL/Node 断言适配运行，**14/14 通过**（命令参数与 UUID、非生产精确连接约束、只读回滚、事务提交、幂等、非法绑定和 SQL 错误脱敏）。**此结果不等同于 Node.js 22/24 的 `node --test`、仓库 `vp check`、`pnpm run ready` 或真实 PostgreSQL/OIDC 联调通过**。提交后 Windows 必须实跑 `pnpm run test:oidc:identity`、`vp check`、`pnpm run docs:check`、完整 `pnpm run ready`，再经维护者明确选择的 Lab UUID 先预览后写入测试库；真实登录/CSRF/React-Vue 工程操作另行验收。

本批不重新应用已完成的四项 Prisma 迁移，不执行 `down -v`，不轮换或打印本地秘密，不触碰生产数据库。

## 2026-11-16 · 统一本机 Docker Compose 迁移候选验证

新增 8 服务的统一 Compose 文件，项目名 `adui-scada`，3 个现有数据卷使用 `external: true` + 原完整卷名。旧 dev PostgreSQL 和 OIDC Lab PostgreSQL 分属不同服务与卷，不发生同名服务覆盖；Keycloak 数据库地址仅将 Compose 服务主机名从 `postgres` 改为 `postgres-lab`。本机 HTTP Demo 端口与真实 OIDC HTTPS 开发端口保留不同用途。

已在协作环境 Node.js **22.16.0** 执行 `node --check` 与 `node --test`：新增 `scripts/docker-all-dev.cases.mjs` **13/13 通过**，覆盖端口/回环、旧容器检测、3 卷完整性、预检失败不停止旧服务、禁止 `down -v`、显式迁移顺序、统一项目名、Docker 命令白名单与只读状态操作。Python YAML 静态解析确认服务、依赖、外部卷、回环端口及旧数据库 profile 均存在。此为脚本候选的模拟 Docker 验证，**当前环境未安装 Docker CLI**，因此没有执行真正 `docker compose config`、实际容器切换、数据库恢复、Web 浏览器或身份登录复验，不能据此声称迁移已经成功。

Windows 更新分支后应先执行 `pnpm run test:docker:all`、`pnpm run env:check`、`vp check`、`pnpm run docs:check`、完整 `pnpm run ready`，再在人工确认备份与数据卷后显式 `pnpm run docker:all:plan` / `pnpm run docker:all:migrate`，最终 `pnpm run docker:all:ps` 与 Keycloak Discovery、已绑定普通身份、旧开发库和 React/Vue 两端回归。不要删除旧数据卷，不对生产环境执行该操作。

## 2026-11-16 · 单一 PostgreSQL 与唯一 Docker Compose（最新候选）

根据维护者要求，删除三套历史 Compose 和此前八服务临时整合配置，最终仅 `deploy/docker/compose.yaml`（`name: adui-scada`）含 7 项服务、**1 个 PostgreSQL 17 容器**。原 OIDC Lab 物理 PostgreSQL/Redis 卷以 `external: true` 复用，现有 Keycloak Realm、SCADA 身份预绑定以及迁移记录不需要重置；旧开发 PostgreSQL `15432` 不再作为新服务挂载，旧卷暂时保留。Keycloak 与 SCADA 的两个逻辑数据库依然共用同一个实例。

新增 `scripts/docker-stack.mjs` 和 17 项 Node 测试，用白名单核对三个旧项目的容器标签、两份必须存在的卷、唯一数据库与本机端口、完整 Compose 静态配置；默认普通 `up` 拒绝与旧容器并存，显式 `migrate` 仅 stop/rm 已核验旧容器，不调用 `down -v`、`volume rm`。更新 `.env.example` 与 `env:check`，不再公开固定数据库密码或默认指向旧 15432。17 项候选测试回调已在隔离 V8 / 模拟 Docker 环境 **17/17 通过**；这是脚本逻辑检查，**不是**实际 Node `node --test`、Windows `vp check`、`ready` 或真实 Docker 迁移。

下一步需维护者 Windows 检查 `pnpm run test:docker`、`pnpm run env:check`、`vp check`、`pnpm run docs:check`、`pnpm run ready` 和 `docker:plan`，确认 Keycloak/SCADA 可恢复逻辑备份后再显式 `docker:migrate`。请在验收记录中核对两个卷、Keycloak Discovery、现存 SCADA 业务身份、SSE 与 Docker Desktop 仅一个项目组。不自动删除旧开发库卷、不触碰生产数据。

## 2026-11-16 · 单 Compose Docker Windows 首轮验收与 ADR-0066 修复（E-019）

维护者 Windows 实际运行 `pnpm run test:docker`：**17/17 通过**；`pnpm run env:check`：环境配置与 LF 检查通过；`vp check`：**318 个文件格式正确、175 个受检文件零告警/Lint/类型错误**；`pnpm run ready` 已完成 48 文件 **530/530 单元测试**、SSE 8/8、故障代理 4/4、OIDC HTTPS 代理 10/10、OIDC Lab 6/6、身份绑定 14/14、Docker 17/17、HTTPS 只读探针 11/11 和 NestJS **42/42 E2E**。其后 `docs:check` 报 `ADR 状态无效：0066-single-local-compose-project.md`，`ready` 因此中断；不能称完整 `ready` 通过，后续 `build:web` 与 `build:server` 在该次 `ready` 中未执行。

E-019 原因是 ADR 状态行包含验收说明，违反 `scripts/validate-docs.mjs` 的严格枚举状态契约。最小修复为将 `Proposed` 与 Windows 验收说明拆为两行，未修改校验器或 Docker/数据库。当前仅对新增 ADR 状态做同等正则静态核对，**修复后的 Windows `pnpm run docs:check`、完整 `ready` 尚待维护者执行**。后续进行一次性 `docker:migrate` 前，仍须确认现有 PostgreSQL 逻辑备份可恢复，绝不删现有数据卷。

## 2026-11-16 · 唯一 Docker 项目全新安装候选（旧数据无备份）

按维护者最新状态，旧 Docker 项目及旧数据卷都已删除且无数据库备份。Docker 现在只需建立 `adui-scada`，七个服务、一个 PostgreSQL 容器、两个新命名卷。业务库 `adui_scada` / Keycloak 逻辑库 `adui_scada_keycloak` 在同一 PostgreSQL 中隔离。取消旧卷强制检查和 `docker:migrate`，初次 `docker:up` 完成 Compose 启动后自动执行 Prisma `migrate deploy`；追加 `docker:db:init` 提供幂等手动重试。

新测试覆盖单项目/单 PostgreSQL/新存储卷、回环端口限制、拒绝旧数据库 URL、禁止自动清理历史容器、随机本机凭据及 Prisma URL 安全规则。原先 17 项旧卷迁移测试被全新安装测试替代；Windows `pnpm run test:docker`、`test:docker:db`、`test:oidc:lab`、`test:oidc:identity`、`vp check`、`docs:check`、`ready` 和实际 Docker/Prisma/Keycloak 联调均待实跑，不得声称旧数据库、会话或用户已恢复。

当前改动不执行任何 Docker 删除操作，不触碰生产设备/数据库；不恢复、清空或重置历史数据。

## 2026-11-16 · PostgreSQL 统一端口 15432 的配置与测试修订

在唯一 `adui-scada` 新安装方案上，仅将 PostgreSQL 宿主机映射以及 `.env.example` 的 `SCADA_DB_PORT` / `SCADA_LAB_POSTGRES_PORT` 从 15433 统一改为 **15432**，Compose 内部保持 5432。同步调整 `scripts/check-env-config.mjs`、`docker-stack.mjs`、`init-docker-db.mjs` 与 Docker、OIDC、凭据相关测试默认值，并把测试里“错误端口”调整为已废弃的 15433；未修改数据库名称、Schema、Keycloak Issuer、数据卷与安全限制。最新部署说明以 `docs/HARNESS.md` 对应章节及 ADR-0066 为准；早期日志中的 15433 是历史记录，不代表当前预期。

修改后必须在 Windows 实际运行 `pnpm run test:docker`、`test:docker:db`、`test:oidc:lab`、`test:oidc:identity`、`env:check`、`vp check`、`docs:check` 与完整 `ready`；随后确认 15432 空闲，使用新根 `.env` 实行 `docker:plan`、`docker:up` 和 `docker:ps`，再验证 Prisma 迁移与 Keycloak。未经实跑不能宣称任何一项 Windows 或 Docker 真实验证通过。

## 2026-11-16 · 新 Docker 数据库迁移实际成功、status 凭据不一致（E-021）

维护者 Windows 已运行 `pnpm run docker:db:init`，Prisma 实际连接 `127.0.0.1:15432/adui_scada`，4 项迁移首次成功应用，输出 `All migrations have been successfully applied.` 和 `全新业务数据库 Prisma 迁移完成`，最终退出码 **0**。随后 `pnpm run db:migrate:status` 报 P1000（数据库用户密码认证失败）并退出 1；`docker exec adui-scada-postgres-1 pg_isready -U adui_scada -d adui_scada` 接受连接，容器内 `SELECT 1` 返回 1。根据当前仓库代码，前一个命令从 Git 忽略的 `.local/docker/secrets.env` 读取随机密码，后一命令从仓库根 `.env` 读取此前配置的历史静态密码；已检查维护者粘贴的 `.env` 确实存在旧固定密码及旧 OIDC Client Secret 与密钥。P1000 为凭据不匹配，不是迁移未应用，也不能因容器内 Unix Socket 查询成功推断宿主机密码有效。

新增专用只读 `docker:db:status`，复用 `init-docker-db.mjs` 已建立的随机凭据/数据库校验，通过 Node 直接启动 Prisma `migrate status`，覆盖旧进程环境变量而不输出/回写秘密；通用 `db:migrate:status` 语义不变。补充测试校验命令白名单、旧根 URL 和进程密码覆盖及旧数据库/远程连接拒绝；不修改 Prisma Schema、历史迁移、Docker 卷和 OIDC 权限。

**补丁后的真实验证尚未完成**：Windows `test:docker:db`、`env:check`、`vp check`、`docs:check`、完整 `ready`、新命令 `docker:db:status` 均待运行。已成功的四项真实迁移无需重新部署或重置。

## 2026-11-16 · E-022：Docker 状态查询后完整 ready 在中文日志检查阶段中止

维护者 Windows 真实运行 `pnpm run test:docker:db` **9/9 通过**；`pnpm run docker:db:status` 使用新 Docker 随机凭据连接 `127.0.0.1:15432/adui_scada`，Prisma 报 `Database schema is up to date!` 且成功输出中文完成消息。单独 `vp check`：320 个文件格式正确、177 个受检文件零警告/Lint/类型错误；单独 `pnpm run docs:check`：84 份 Markdown 通过。但本次 `pnpm run ready` 在依赖/共享配置/环境检查通过后，`pnpm run messages:check` 报 `scripts/init-docker-db.mjs:104：日志文案缺少中文`，整条 `ready` 退出码 1，**后续生成、单测、E2E 与构建没有在本次 ready 中执行**。

检查仓库源码确认：原有静态检查器在日志调用所在行同时检出 `console.log`、英文 `"status"` 且没有中文，因此尽管分支函数实际返回中文，也被判为违规。E-022 仅将计算分支与 `console.log(result)` 分开，不修改检查器、测试用例、Prisma 凭据、数据库或 Docker。候选已用原检查器的日志行正则核对，不再触发该条规则；**Windows 修复后 `messages:check`、`vp check`、`docs:check`、完整 `ready` 仍待实际运行与退出码确认**。

## 2026-11-16 · 第三十三批 HTTP 安全边界回归候选

维护者提供的最新 Windows 日志确认 E-022 修复后完整 `ready` 退出码为 0，单测 530/530、NestJS E2E 42/42、两个 Web 及 NestJS 构建成功。后续由维护者在新 Docker 环境中成功提交并只读核对 OIDC 身份映射，在 React/Vue 两端实际读取相同可信主体，并完成 Cookie 属性、React CSRF 缺失/错误拒绝、合法注销及 Vue 跨端 401 验收；React/Vue 服务端工程历史、CAS 冲突与 IndexedDB 草稿保护六项流程亦得到维护者人工确认。以上不代表生产安全验收完成。

本轮最小测试补丁只补充 `apps/server/test/oidc-auth.controller.e2e-spec.ts` 的三项 HTTP 层安全回归：不可信 Origin、缺失或非 `same-origin` 的 Fetch Metadata、Bearer 与浏览器 Cookie 混用。拒绝请求须为 403/401 且不得调用撤销服务，审计须输出固定失败原因码；不修改正式 Guard、会话、Cookie、数据库或工程 API。

**尚待 Windows 验收**：本测试候选的 `pnpm run test:e2e:server`、`vp check`、`pnpm run docs:check` 和完整 `pnpm run ready` 均未在维护者机器执行。旧 Session 令牌持久化撤销、会话过期、跨租户 ACL 及生产反向代理属于独立专项；不得把 Mock E2E 当作真实数据库验收。

## 2026-11-16 · 第三十三批 HTTP 安全回归 Windows 验收完成

维护者在 Windows PowerShell 对本批 HTTP 拒绝测试执行了独立 `pnpm run test:e2e:server`：**6/6 文件、45/45 项通过**（OIDC Controller 12/12）；`vp check` **320 个格式文件、177 个受检文件零警告/错误**，`docs:check` **84 个 Markdown 通过**。完整 `pnpm run ready` 实际完成：中文文案 201 文件、单测 **48/48 文件、530/530 项**、SSE 8/8、TCP 故障 4/4、OIDC 代理 10/10、凭据 6/6、身份预绑定 14/14、Docker 单栈 14/14、数据库保护 9/9、HTTPS 匿名探针离线 11/11、服务端 HTTP E2E **45/45**，React/Vue 与 NestJS 构建成功，最终打印 **“第三十三批安全回归退出码：0”**。健康检查测试中的预期 503 日志不代表 E2E 失败。此处为维护者提供的真实 Windows 日志，不代表部署或生产工控安全验收。

本轮下一项只增强已有 `apps/server/test/prisma-project-version.db-spec.ts`：真实 PostgreSQL 下校验 Session/CSRF 的 SHA-256 持久化、外国租户撤销不生效、合法撤销将 `revokedAt` 落库、旧 Bearer/Cookie 失效、停用主体和过期会话的 Cookie 拒绝。现有隔离数据库测试已经覆盖跨租户 ACL 与真实并发 CAS，不再重复新建测试文件。**本次新增的数据库断言尚未在 Windows `adui_scada_test` 执行，必须单独运行 `pnpm run test:db`，不属于默认 `ready` 的覆盖范围。**

## 2026-11-16 · 第三十三批独立 PostgreSQL 22/22 与最终质量链实测

维护者在 Windows PowerShell 7 上明确将 `SCADA_DATABASE_URL` 和 `SCADA_TEST_DATABASE_URL` 临时指向本机回环 `127.0.0.1:15432/adui_scada_test`；该库与业务库 `adui_scada`、Keycloak 库 `adui_scada_keycloak` 逻辑隔离。执行 `pnpm run db:migrate:deploy` 首次成功应用四项原有 Prisma 迁移（`20261112000000_init_scada_projects`、`20261112170000_add_chinese_table_comments`、`20261113000000_trusted_identity_sessions`、`20261114000000_oidc_identity_transactions`），随后 `pnpm run db:migrate:status` 明确返回 `Database schema is up to date!`。

在上述明确的隔离测试库中执行 `pnpm run test:db`，**3/3 文件、22/22 用例通过**：OIDC Schema 5/5、工程版本/Session 11/11、工程 API 6/6。此次覆盖新增的 CSRF/Session SHA-256 持久化检查、`revokedAt` 真实落库、旧 Bearer/Cookie 会话撤销后拒绝、主体停用/到期拒绝，以及既有跨租户 ACL 和 PostgreSQL 并发 CAS。测试命令完成后输出维护者自定义的中文成功提示；独立测试输出未额外打印数值退出码，不据此编造独立的退出码统计。

维护者随后重新执行 `vp check`：**320** 个文件格式正确，**177** 个文件零警告、Lint/类型错误；`pnpm run docs:check`：**84** 个 Markdown 通过；完整 `pnpm run ready` 顺利运行至 NestJS 构建完成，单测 **48/48 文件、530/530 项**、HTTP E2E **6/6 文件、45/45 项**，SSE 8/8、TCP 故障 4/4、OIDC HTTPS 代理 10/10、OIDC Lab 6/6、OIDC 身份预绑定 14/14、Docker 安全 14/14、Docker DB 9/9、HTTPS 匿名探针离线 11/11，React/Vue/NestJS 构建成功。日志中末尾 `if ($LASTEXITCODE -ne 0) { throw "完整质量链失败" }` 未触发；**未单独打印 `ready` 数值退出码**。健康检查负面用例产生预期 503 日志，不是 E2E 失败。

**结论**：第三十三批本机 OIDC / 工程版本主业务链路、HTTP 拒绝及真实隔离 PostgreSQL 安全回归的本轮验收已完成。该结论不包括生产/现场部署安全评估、真实密钥暴露后的受控轮换证明、跨浏览器实际恶意站点演练，也不将离线 Mock 检查等同于生产安全审计。没有运行数据库 reset、删除数据卷或修改既有 Prisma 迁移。

## 2026-11-16 · PR #55 静态审查 P1 / P2 资源边界修复候选

根据提交 `7cafdbcc` 的正式 COMMENT Review，针对匿名 OIDC start 缺乏资源保护与快照 2 MiB 容量边界错误，实施**最小受控补丁**：

- OIDC start 在每个进程中实行 60 秒固定窗口最多 60 次、同时最多 8 个未完成请求，超额返回受控 HTTP 429；使用单进程全局计数，不信任代理用户 IP。生产公网或多实例使用必须由可信反向代理追加统一限流和连接配额。每 30 秒批量查找并删除最多 128 条已过期登录事务，按过期时间排序，删除时重复核验 `expiresAt`，避免误删仍有效的 State；清理失败只输出固定中文告警并等待下一周期。没有新增依赖、Prisma 字段或迁移。
- 工程请求解析仍使用 Core 的 2 MiB 校验；创建完整快照时额外的版本元数据可能使最终 JSON 超限，现将该确定的 `RangeError` 转为受控 `ProjectRequestValidationError` / HTTP 400，保留非容量异常、CAS 与事务回滚语义。新增生成靠近 2 MiB 容量边界的单元用例与 Mock HTTP 状态测试。
- 增加 OIDC 60 次窗口限额、8 个并发拒绝、128 条批次回收用例。仅服务端及其测试修改，Vue/React 共用 API 协议和本地 IndexedDB 未变。

**候选验证状态**：GitHub 已创建补丁，但尚未执行 Windows `vp check`、`pnpm run test:unit`、`pnpm run test:e2e:server`、`pnpm run test:db`、`pnpm run docs:check` 或完整 `pnpm run ready`；不能继续使用上轮的 530/530 和 45/45 作为新提交通过证据。实际通过前不改变 PR Draft 或合并状态。清理服务定时启动和 429 的真实 HTTP 行为还需独立测试环境校验。

补充：OIDC Controller HTTP E2E 使用受控 Mock 返回 429，验证匿名登录超额请求不再下发 Cookie；服务层单元测试独立验证限额计数和并发释放。此项是候选新增用例，尚未经 Windows 执行。

本轮额外新增 `apps/server/test/oidc-schema.db-spec.ts` 的隔离 PostgreSQL 真库验证：使用本机强制白名单 `adui_scada_test`，插入 2000 年到期事务和当前有效事务，通过实际 Prisma 清理后分别核对删除与保留；`finally` 删除本用例创建的记录。原有 `test:db` 22 项预计增至 23 项，但**当前只是候选代码，尚未执行真实数据库**，不得称测试已通过。

## 2026-11-16 · 第三十四批第一小批工程列表有界分页（候选，待 Windows 验收）

本批基于已合并 `main@412a5475`。服务端 `GET /api/v1/projects` 保持摘要数组和同源认证，但查询默认 20、最大 100，`afterProjectId` 严格白名单且按工程 ID 升序，数据库依旧过滤可信租户与 `project:read`。Core 新增 `ProjectListQuery`，API Client 的 `listProjects(query?)` 与 React/Vue 共用请求、安全校验及响应顺序检查。

新增回归：非法/额外查询字段、重复 Query 参数、页面大小与游标限制；客户端越界或乱序响应拒绝；HTTP 200 转发/400 领域错误；独立 `adui_scada_test` 真库跨租户、第一页/末页与耗尽条件。**所有新增代码与测试当前尚未在 Windows 执行 `vp check`、`pnpm run ready`、`pnpm run docs:check` 或隔离 `pnpm run test:db`，不以此前第三十三批通过结果冒充新代码已验收。** 真实 PostgreSQL 测试必须仅在已确认的本机 `adui_scada_test` 执行，绝不能连接业务库 `adui_scada` 或清理任何 Docker 持久卷。

## 2026-11-16 · 第三十四批第二小批：Vue/React 授权工程列表和显式打开（候选）

基于已合并的 `main@30aa9908` 新建功能分支。新增共享工程列表游标会话的单元覆盖、两个 Studio 工程管理入口及统一的分页样式。浏览器中的服务端工程列表只在用户展开面板时发请求，继续使用固定同源 `/api/v1/projects`、受保护会话和租户 ACL。打开工程复用既有 SHA-256、当前 headRevision 与主体校验，且必须经人工确认和自动保存停止；取消、401/403/404、工程在网络等待期间已被切换或服务端水位变化时，不应改变原画布与 IndexedDB 草稿。

**待维护者 Windows 验证**：`vp check`、`pnpm run messages:check`、`pnpm run docs:check`、`pnpm run ready` 完整退出码；React/Vue 实际 OIDC 同源 HTTPS 业务浏览器流程需要分别验证 1440×900、1024×768：打开工程管理、授权列表前后翻页、未登录拒绝、远端版本变化拒绝、取消保持画布、确认打开且 CAS 基线正确、草稿原记录和修订号不变、自动保存停止、再按新工程重新查看本地草稿。无真实 OIDC 环境时允许只验收匿名拒绝，不得冒充真实登录、工程切换通过。数据库层沿用 PR #56 已验收的分页查询，无新增迁移或数据库写入专项，不能把第一小批测试结果宣称为本小批新测试通过。

原第三十四批第一小批 Windows 本机结果：`vp check` 321/177 零告警，`ready` 537/537 单测、49/49 HTTP E2E、85 Markdown 和两 Web/NestJS 构建退出码 0；`test:db` 23/23 退出码 0。此为上一小批的事实基线。

## 2026-11-16 · 第三十四批第三小批：OIDC 工程管理真实浏览器专项（待验收）

基于 PR #57 合并提交 `c426d26855d3d707a75869f8c770b65e8b55c82f` 新增 `test:projects:oidc:config`（7 项离线安全配置用例并纳入 `ready`）以及需人工完成可信 Keycloak 登录的 `test:projects:oidc:browser`。使用 Chrome/Edge 临时 Profile、Node 可信 CA、真实 React/Vue HTTPS Origin 和有权限的隔离 Lab 工程。测试读取列表与修订号，确认两套 Studio 前后页状态（有足量授权工程时），取消打开与模拟 GET 水位冲突时不得改画布、自动保存和已保存草稿；确认载入最新版本后须具有可见 CAS 基线，暂停自动保存且保存前后 IndexedDB 草稿摘要一致。另验证服务端工程不会被新增或覆盖，浏览器 Profile 结束后清理。

**当前仅提交候选源代码与测试，并未在维护者 Windows 实际运行**：`pnpm run test:projects:oidc:config`、`vp check`、`pnpm run messages:check`、`pnpm run docs:check`、`pnpm run ready` 及交互式 `pnpm run test:projects:oidc:browser` 全部待执行。不得把 PR #57 的 544/544 单测、49/49 E2E、76/76 通用浏览器基础回归或维护者人工验收冒充为本次新增脚本已执行。配置检查与登录专项不能代替生产 TLS/IdP/数据库安全评估；水位竞争只在浏览器读取响应中模拟，不是实数据库事务冲突。

## 2026-11-16 · 第三十四批第三小批 Windows 首次质量链失败与 E-023 最小修复候选

维护者本机原始日志：`pnpm run test:projects:oidc:config` **7 项中 6 通过、1 失败**，报 `assert.throws` 的正则 `/必须显式启用可信 OIDC 开发代理/` 与共享 HTTPS 探针真实异常“只读 HTTPS 探针要求显式启用可信 OIDC 开发代理”不一致。随后 `vp check` **328 个文件格式正确、183 个受检文件零警告零错误**；`pnpm run ready` 在相同新增离线安全测试处终止，退出码 **1**。其前置质量环节、单测 **49/49 文件、544/544 项**、SSE / OIDC / Docker 的其他离线检查均通过；**本次 `ready` 没有执行到后续 NestJS HTTP E2E、`docs:check` 和 React/Vue/NestJS 构建，不能声称完整通过**。

排查确认拒绝非法配置的生产逻辑正常执行，问题仅在测试断言错用了“必须”而不是实际共享错误的“要求”。E-023 修复候选仅使 `scripts/test-project-browser-oidc.cases.mjs` 中该正则与真实共享异常一致，**不修改** `resolveReadonlyProbeOrigins`、业务接口、Keycloak、数据库或 TLS 安全策略。当前尚无修复后 Windows 命令退出码。维护者需依次重跑 `pnpm run test:projects:oidc:config`、`vp check`、`pnpm run docs:check` 和完整 `pnpm run ready`；交互式 `test:projects:oidc:browser` 仍属独立待执行验收，离线 7/7 不能替代真实 OIDC 登录。

## 2026-11-16 · 第三十四批第三小批真实 OIDC 登录成功后浏览器阶段故障（E-024）

维护者 Windows `pnpm run test:projects:oidc:browser` 实际进入隔离 Chrome/Edge，Keycloak 登录成功，脚本输出“真实 OIDC 会话已在 React Origin 验证”，说明 React BFF `/api/v1/auth/me` 已返回可信身份；随后直接报告“浏览器页面操作失败，请检查当前 Studio 状态”，退出码 **1**，Vue 尚未开始专项验收。测试 `finally` 关闭临时浏览器是凭据安全清理行为，非 IdP 主动踢出。**真实后续页面异常的具体成因未被当前日志区分，不能认定为工程 API/ACL 已通过或失败。**

E-024 最小修复为交互式验收增加 React/Vue **静态阶段进度**、CDP 异常白名单类别诊断、列表 API 的仅 HTTP 状态码反馈，且在没有已授权工程时保留固定中文引导；不输出浏览器堆栈、Cookie、Token、工程正文或数据库连接字符串，不更改认证/授权行为，不把测试 Browser Profile 保留给用户。新增 3 项离线异常分类/泄密防护用例，离线总数由 **7 增至 10**（待 Windows 实测）。已确认服务端载入快照还要求 `version:read`，仅拥有 `project:read` 不足以完成载入验收；请由维护者在隔离 Lab 受控核对现有权限，不自动执行任何 ACL 或数据库写入。

**此刻仅有补丁代码与静态核对，没有修复后 Windows 实测**。待执行 `pnpm run test:projects:oidc:config`、`vp check`、`pnpm run docs:check`、`pnpm run ready`，以及完成真实 OIDC 登录后重跑 `pnpm run test:projects:oidc:browser`，记录最后显示的受控阶段、退出码与是否完成 Vue。新增异常诊断不能代替真实数据库 CAS 并发验收。

## 2026-11-16 · 第三十四批第三小批：真实工程分页通过后 IndexedDB 状态快照触发 E-025

维护者本机上传的完整 PowerShell 日志确认：`pnpm run test:projects:oidc:config` **10/10**、`vp check` **328 文件格式通过/183 受检零告警**，完整 `pnpm run ready` **544/544 单测、49/49 HTTP E2E、86 Markdown 及 React/Vue/NestJS 构建**成功、退出码 **0**。真实 `pnpm run test:projects:oidc:browser` 已完成 Keycloak / React BFF 会话、工程列表、工程管理摘要与分页步骤；在“React：正在验证临时 IndexedDB 草稿保存与自动保存”阶段报 **“浏览器页面操作失败：页面脚本引用异常”**，最终退出码 **1**；尚未执行 Vue 部分、取消保护、冲突注入与 CAS 基线。浏览器自动关闭是 `finally` 清理临时测试 Profile，不是 OAuth 会话丢失。

检查 PR #58 源码后确定，`stateInPage()` 在 CDP 独立页面上下文执行时直接引用 Node 模块的 `readBrowserDraftsInPage()`，符合 E-002 的已知跨作用域失败；本次作为 **E-025** 回归。最小修复将页面 DOM 状态和 IndexedDB 草稿摘要分为两个独立的 `session.evaluate` 调用，在 Node 侧组合结果，保留原四处画布、自动保存、草稿哈希和 CAS 断言。同步新增 1 项离线动作序列化测试，离线预计由 **10 增至 11**，安全开关、登录、服务端 API、Prisma、生产数据和设备写入全部不变。

**修复后尚无 Windows 运行结果**；需要重新执行 `pnpm run test:projects:oidc:config`、`vp check`、`pnpm run docs:check`、完整 `pnpm run ready` 和 `pnpm run test:projects:oidc:browser`，验证双端直到 CAS 和草稿保护全部通过。此前完整 `ready` 退出码 0 只对应修复前 HEAD，不能当作本提交质量链通过证据。

## 2026-11-16 · 第三十四批第三小批 E-026：模拟冲突后旧错误提示导致确认载入误判

维护者 Windows 最新真实日志：`test:projects:oidc:config` **11/11**、`vp check` **328 文件格式正确、183 受检文件零错误**、`docs:check` **86 Markdown**、完整 `pnpm run ready` **544/544 单测、49/49 HTTP E2E、React/Vue/NestJS 构建通过，退出码 0**。交互式 `test:projects:oidc:browser` 已通过真实 Keycloak 登录、React BFF、授权工程列表/分页、临时 IndexedDB 草稿、自动保存、取消载入和模拟远端水位冲突阶段；随后在“React：正在验证确认载入与 CAS 基线”阶段报告“服务器工程载入阶段返回受控错误”，退出码 **1**，尚未进入 Vue。

结合真实代码分析，前一次模拟冲突**故意设置**服务端错误提示；测试 `openProjectInPage` 在下一次点击“打开”后直接读取同一错误节点并立即判错，没有等待新 `runServerAction` 清除旧错误与启动操作。这个测试竞态与症状吻合，**现有日志无法单独证明真实确认载入请求已失败或成功**。本次最小修复在页面测试动作中记录点击前错误，只有观察到新的忙碌状态或错误变化，且新操作不再进行中时，才允许对当前真实错误作失败判断；成功分支仍必须满足确认回调和“CAS 基线已建立”。补充两项正反回归，离线配置/测试预计由 **11 增至 13**。不修改 React/Vue、API Client、OIDC、数据库、Prisma、TLS、工业设备接口或任何现有真实安全断言。

**当前 HEAD 尚未执行 Windows 修复后测试**。维护者应先执行 `pnpm run test:projects:oidc:config` 与 `vp check`、`pnpm run docs:check`，然后独立重跑 `pnpm run test:projects:oidc:browser`；双框架真实 OIDC 专项成功后再完成全链 `pnpm run ready` 确认。隔离浏览器在成功与失败后均按凭据安全策略自动关闭，不能以窗口关闭本身判定成功与否。

## 2026-11-17 · 第三十四批第四小批真实多页与双主体 CAS 候选验收

基于 PR #58 合并提交 `d95ee4d15bec64a047c519fde7b5f98b837cca05`，新增隔离测试数据库 `apps/server/test/project-api.db-spec.ts` 的 12 项授权工程真实游标分页与同租户不可见工程验证，以及 `apps/server/test/prisma-project-version.db-spec.ts` 的两个独立 Prisma 连接/两个授权主体抢同一 `expectedRevision` 的真实 PostgreSQL CAS 原子性与审计操作者核验。只在已显式配置的本机独立 `adui_scada_test` 执行真实数据库读写，随机测试租户限定数据范围；预计真库独立用例从 23 增至 25。没有更改 NestJS API、数据库迁移或任何工业设备写入。

`scripts/test-project-browser-oidc.mjs` 保留原成功的普通交互式模式，新增 `--require-multipage` 强制 React/Vue 均访问过真实有数据的第二页并返回；根命令为 `test:projects:oidc:browser:pages`。未人为准备当前主体至少 11 个已授权工程时严格测试必须非零退出；脚本不修改运行中 Lab 工程/授权。新增一项离线模式约束测试（预计 14 项）随 `ready` 执行。

**当前仅为 GitHub 候选代码与静态差异**：新 `test:projects:oidc:config`、`vp check`、`docs:check`、`ready`、真实 `test:db` 和真人 `test:projects:oidc:browser:pages` 均待维护者 Windows 验收。此前 PR #58 的 13/13、544/544、49/49、真实双端 OIDC 专项退出码 0 不能替代本 HEAD 的测试结果。真实 BFF 两会话 HTTP CAS/409 与生产工业安全验收仍未覆盖。

## 2026-11-17 · 第三十四批第四小批本机 Lab 多页测试数据准备（待 Windows 运行）

维护者提供的 Windows 日志已确认前一候选：`test:projects:oidc:config` **14/14**、`ready` **544/544 单元测试、49/49 HTTP E2E、退出码 0**；本机独立 `adui_scada_test` 四项迁移最新，`test:db` **3/3 文件、25/25 项、退出码 0**。独立严格浏览器 `test:projects:oidc:browser:pages` 在 React 分页阶段因未覆盖有效第二页而退出码 **1**，Vue 未进入该轮测试。此失败不构成真实分页业务逻辑错误或 PostgreSQL CAS 失败。

本次新增 `oidc:lab:projects:pages` 显式数据准备命令，复用既有隔离 Chrome/Edge 浏览器与 Keycloak 真人登录；入口必须 `--prepare-multipage --confirm-lab adui_scada`，并复用可信 OIDC Lab 环境/数据库安全白名单。通过登录后的 BFF Session 和 CSRF 向当前测试主体发起正式工程创建请求，只补齐至 11 项授权工程。空白 `ScadaDocument 0.3.0` 不含现存工程的数据。旧工程、现存 ACL、迁移、业务接口与工业设备权限不修改；测试数据新建后保留，不自动清理。

新增四项纯离线保护与状态回归（配置门禁、已足额时零写入、补齐与重复执行、跨 Origin / 缺失 CSRF 拒绝），预计该文件 **18/18**，但**尚无维护者 Windows 的 Vite+、完整 ready、真实浏览器数据准备或严格 React/Vue 多页成功日志**；此前 14/14 不能冒充新候选通过。GitHub 原始 JavaScript 已完成有限的 V8 语法解析与模拟 Fetch 行为核对，不等同于仓库完整质量链或真实 PostgreSQL 写入。执行前应人工确认当前 NestJS 实际连接的 Lab 数据库和根环境一致，运行后独立执行严格多页验收。

## 2026-11-17 · 第三十四批第五小批双 BFF Cookie HTTP CAS 候选验证

以已合并 PR #59 的 `main@4c3cb0d7` 为起点，新增 `apps/server/test/projects-cas-cookie-http.db-spec.ts`，仅在现有独立 `vitest.config.db.ts` 下执行真实 PostgreSQL HTTP 集成测试。四项用例使用两个不同 `active` 主体通过内部 `AuthSessionService.issueForVerifiedSubject` 获取独立短期 BFF Cookie + CSRF；真正的 NestJS Session Guard、Project Guard、Project API Controller、Prisma 仓储与本机隔离 PostgreSQL 处理请求。核验 HTTP 201/409 竞争，水位 2、两个 SHA-256 版本、成功审计操作者、旧版本再次提交 409，及错误 CSRF / Origin / 凭据混用 / ACL 的拒绝路径。独立 `test:db` 预计由原 25 项增加至 **29 项**，尚待 Windows 实际验收。没有改变业务接口、数据库 Schema/迁移、客户端、工业协议或权限行为。

**验证证据边界**：候选文件已进行 TypeScript 语法解析及有限 transpile 检查（无语法诊断），但当前协作容器无仓库可安装的 pnpm/Vite+ 项目依赖、无用户本机 PostgreSQL，不具备对本次 Head 执行真实 `vp check`、`test:db`、`ready` 的条件。必须以维护者实际 Windows 日志和退出码为准。第四小批真实 Keycloak React/Vue 严格多页通过记录仍然有效，但两份 Cookie 在**本隔离测试里不是分别通过真实 Keycloak 授权码回调建立**；不得扩写为 IdP 双登录验收。

## 2026-11-17 · 第三十四批第五小批 Windows 完整验收记录（PR #60）

维护者在 Windows 本机 `D:\Workspace\adui-studio\adui-scada` 针对第五小批候选执行实际质量检查，并提供完整运行日志：

- `pnpm run test:projects:oidc:config`：**18/18** 通过。
- `vp check`：**329** 个文件格式正确，**184** 个受检文件零警告、Lint 或类型错误；此前 `vp check --fix` 的 `typescript(require-array-sort-compare)` 一条警告已通过显式数值比较器修复。该问题记录为 E-027。
- `pnpm run docs:check`：**86** 个 Markdown 文件通过。
- `pnpm run ready`：依赖/配置/环境/中文文案与核心构建通过；**49/49 文件、544/544 单元测试**；SSE、OIDC 代理、OIDC Lab、身份、Docker、HTTPS、浏览器离线保护及服务器 E2E 专项均执行成功；**6/6 文件、49/49 NestJS E2E**；React、Vue、NestJS 均构建完成，**最终退出码 0**。
- `pnpm run test:db`：本机显式隔离 PostgreSQL 测试 **4/4 文件、29/29 用例通过，退出码 0**。其中新增 `projects-cas-cookie-http.db-spec.ts` **4/4**，包含两个不同可信主体持久化 BFF Cookie/CSRF 会话竞争相同修订号，真实 HTTP **201/409** 以及最后历史版本、事务水位、成功审计操作主体一致性。

**验收边界**：此次真实 Cookie 会话由服务端测试接口为两个受控可信主体签发，并不是分别经真实 Keycloak 授权码流程建立两次会话；不代表企业 IdP、生产 TLS 或跨进程部署验收。没有修改工业设备写入权限或既有业务数据库/卷。

**提交与复验边界**：维护者日志未包含 `git rev-parse HEAD` 与 `git status --short`，因此不能独立证明日志所运行的本地提交 SHA 与 PR 的每一个 GitHub Blob 完全相同。本次将 E-027 和最终验收结果补充到仓库文档后，仅文档 HEAD 发生变化；仍需运行 `pnpm run docs:check` 核对新文档版本。真实数据库 29/29、已有代码的 `ready` 成功不因文档变更被改写为失败，但不冒充**文档新提交后**已重新执行完整质量链。

## 2026-11-17 · 第三十四批第六小批真实双 Keycloak 主体候选

新增独立 `scripts/test-oidc-dual-cas.mjs`、`scripts/test-oidc-dual-cas.cases.mjs`，以及根命令 `test:oidc:dual:config`（新增 11 项、加入 `ready`）、`test:oidc:dual:preflight` 和 `test:oidc:dual:cas`。首个模式只验证两份来自真实 Keycloak 授权码登录的独立 BFF 会话对应同租户不同主体；写入模式除固定 `--run-cas --confirm-lab adui_scada` 外还须通过已有本机 Lab 配置白名单，在独立专用空白工程上执行受控授权、真实 HTTP CAS 201＋409、PostgreSQL 历史/审计核对。不触碰其他工程、工业设备或生产数据库。

候选源码完成了**有限 V8 语法解析与模拟页面/SQL 行为核对**，包括不完整命令拒绝、相同主体拒绝、专用工程 ID 限制、单次新建、错误脱敏、固定 ACL 授权；未在用户 Windows 运行真实 Node 测试、`vp check`、完整 `pnpm run ready` 或两次 Keycloak 真人登录，也没有访问本机 PostgreSQL。完整候选状态必须以维护者终端日志及退出码为准。第六小批与第五小批已有的双 BFF Cookie HTTP 真库 29/29 通过证据不同，不能冒充本批真实双 Keycloak 登录已通过。

## 2026-11-17 · 第三十四批第六小批 Windows 质量链通过、真实双身份条件未满足

维护者实测最新候选（身份错误诊断细分**之前**）：`pnpm run test:oidc:dual:config` **11/11**，`vp check` **331 个格式文件 / 186 个受检文件零警告、Lint 或类型错误**，`pnpm run docs:check` **86 个 Markdown**，完整 `pnpm run ready` **544/544 单元测试、49/49 NestJS HTTP E2E、React/Vue/NestJS 构建成功、最终退出码 0**。此前 `vp check --fix` 的 3 条 `eslint(no-unused-vars)` 已经最小删除并由维护者复验关闭，记录 E-028。

随后在真实本机隔离 Keycloak Lab 执行：

- `pnpm run test:oidc:dual:preflight`：两个浏览器均已到达真实登录后的身份比较，失败提示“**两次登录必须属于同一可信租户的不同主体**”，退出码 **1**。
- `pnpm run test:oidc:dual:cas`：同样在身份比较阶段失败，退出码 **1**；**尚未进入创建专用工程、授予该工程 ACL 或提交 HTTP CAS 阶段**。正常 OIDC 登录可能生成本地短期会话，但无本批专用工程写入证据。

由于现有诊断把“同本地主体”和“跨租户”合并，**当前不知哪一条件触发**，不能认定第二位用户必然没有绑定、两次登录必然同一账户，更不能归因于 CAS 数据库事务。补丁仅在 `requireDifferentSubjects` 中将两种错误拆为固定、脱敏的中文类别，并在第二次登录前提示更换账号；测试更新为分别断言对应失败消息，身份拒绝逻辑未放宽。诊断不足记录 E-029。

**仍待 Windows 复验**：最新 HEAD 的 `test:oidc:dual:config`、`vp check`、`docs:check`、`ready`；随后只跑 `test:oidc:dual:preflight` 检查两个不同 Keycloak 账号是否绑定到同一受控租户。**只有预检通过并明确确认当前 NestJS 实际连接本机 `adui_scada` Lab 后**才应执行会写入的 `test:oidc:dual:cas`。没有真实的双用户 201/409 结果，PR 仍 Draft，不合并。

## 2026-11-17 · 第三十四批第六小批真实双 Keycloak CAS 验收通过

维护者 Windows 在本机受控 OIDC Lab 先运行 `pnpm run test:oidc:dual:preflight`：两个独立浏览器分别通过真实 Keycloak 登录普通用户 `adui` 与 `test`，BFF 服务端确认属于同一可信租户、不同本地主体，终端显示“只读预检通过；没有创建工程或修改授权”，**退出码 0**。此前身份校验阶段失败已在真实身份预绑定核对后解除，不需弱化校验。

随后维护者执行显式写入命令 `pnpm run test:oidc:dual:cas`，**退出码 0**。日志确认两个独立 Keycloak/BFF 会话通过主体和租户校验，正式 HTTP API 在本机 Lab 创建专用空白工程 `b34-oidc-cas-0d3b3199-24ec-4740-b9cb-5c7a6087f7ad`，第二主体仅取得该新工程的限定 ACL；两个浏览器实际读取首版后对 `expectedRevision=1` 并发保存，返回**恰好一次 HTTP 201 与一次 HTTP 409**，最终修订号 **2**、真实 PostgreSQL 成功版本与审计主体一致，双方读取最终快照一致。专用工程及审计记录按设计保留供复核，**无需重建、不得无故清理数据库卷**。

**验收范围**：本次证据覆盖真实的两位 Keycloak 用户、两个隔离浏览器、React/Vue HTTPS Origin 的同源 BFF 请求、同一专用工程的服务端 ACL 与 PostgreSQL CAS；不证明多服务进程部署、生产 TLS 基础设施或工业现场安全。维护者此前已对本批诊断修复前候选提供 `test:oidc:dual:config` **11/11**、`vp check` **331/186 零告警**、`docs:check` **86 份**、完整 `ready` **544/544 单测与 49/49 E2E、退出码 0**。此次日志**未附 `git rev-parse HEAD` 与最新诊断文档改动后的完整质量链**；本次更新验收文档后还需对新 HEAD 执行 `vp check`、`docs:check`、`ready` 并核对 SHA。不能把前次质量链记录冒充最新提交验证。

## 2026-11-17 · 第三十四批第七小批会话注销与 ACL 动态撤销候选（待 Windows 验收）

以 PR #61 Squash Merge 的 `main@669c9ff3` 为基线，**只扩展现有真实数据库 HTTP 集成测试**：`apps/server/test/projects-cas-cookie-http.db-spec.ts` 增加 `ScadaAuthController` 的真实 `POST /api/v1/auth/logout` 路由，保留原有 `AuthSessionService`、`ScadaSessionGuard`、`ScadaProjectGuard`、`PrismaProjectVersionStore` 与实际 PostgreSQL，不替换登录会话、Guard、权限或工程仓储为 Mock。仅 OIDC 授权码发起/回调的两个**无关且不调用的**依赖在测试容器中使用空对象提供者，不冒充真实 IdP 登录。

新增两个隔离租户用例：一是注销主体 A 当前 Cookie/CSRF 会话后真正回查 PostgreSQL `revokedAt`，再次复用旧 Cookie 的身份、工程列表和写请求均必须立即 401，而主体 B 的身份、工程保存 201 与成功审计不受影响；二是在会话仍有效时定向删除随机测试工程上主体 B 的三项 ACL，B 仍可读取 `/auth/me`，但工程列表为空，详情、历史、版本写入均 404；主体 A 仍正常读取并追加修订号 2，历史/审计保持一致。本批既无产品代码更改也无 Prisma 迁移；所有写入限定于本机独立 `adui_scada_test` 的随机租户并由已有夹具定向清理。

旧数据库专项已由维护者 Windows 验收 **29/29**；新候选预计 **31/31**，尚无 Windows `vp check`、`docs:check`、`ready`、`test:db` 新 HEAD 通过日志。必须把实际退出码和 `git rev-parse HEAD` 与 PR SHA 核对后才能标为通过。默认 `ready` 不执行真实数据库写入，执行 `test:db` 前要核实测试库环境与迁移状态。测试结论不能扩展为真实双 Keycloak 用户退出登录、跨实例权限同步或生产安全评审通过。

## 2026-11-17 · 第三十四批第八小批前端访问失效保护候选（待 Windows 复验）

维护者已完成第七小批的 Windows 真实 PostgreSQL **31/31**、`vp check` 零警告、完整 `ready` 中 **544/544 单元测试及 49/49 服务端 HTTP E2E**；PR #62 经明确授权 Squash 合并到 `main@d743e17df42fda97a1cd9bce8676ad75b5ed37c9`。上述记录只代表第七小批通过，不代表本次前端修改已完成验证。

本批针对已查明的前端授权缓存风险：服务端工程此前已建立合法 CAS 基线，后续收到 HTTP 404（不存在/无权访问不可区分）时不能再落入“新建工程”路径；并且禁止第二次点击保存再误发起新建。共享服务端会话增加受控访问失效、单工程重复创建阻断、重新授权读取后恢复和 401/403/404 分类；Vue/React 对等失效服务端水位/历史/对比与授权列表游标，不改变本地画布、IndexedDB 草稿和撤销历史。保留普通网络中断及已有 CAS 409 处理语义，不添加后端权限 API、自动推送或数据库写入。

新增 6 项共享单元测试，预计 `test:unit` **550/550**；`vp check`、`docs:check`、完整 `ready` 与双端真实浏览器正常路径均**待维护者 Windows 执行**，本协作环境尚无可运行 Vite+/Vue/React/真实 OIDC Lab 的对应测试结果。拒绝后的浏览器 UI 尚未使用自动化权限撤销场景验证，不得标为已通过。
复审补充：工程管理列表本身的 401/403/404 若只清除子组件游标，父级 Studio 的旧修订号和 CAS 基线仍可能显示；本批进一步增加 React `onAccessRejected` 回调 / Vue `accessRejected` 事件并复用父级失效处理函数。**该父子联动目前仍待 Windows TypeScript / Vue SFC 类型检查及浏览器回归**。

## 2026-11-17 · 第三十四批第九小批模拟服务端拒绝的 React/Vue 浏览器回归候选

基线：PR #63 已经维护者明确同意并 Squash 合并到 `main@6f09e1930fe55f567245708bf5eb80edacd7b42a`。前批真实 Windows 已经完成普通浏览器 OIDC 专项（React/Vue 皆通过，退出码 0）、`ready` **550/550** 单测、**49/49** HTTP E2E 和构建，完整退出码 0；这些不能冒充本批新增模拟专项的通过结果。

第九小批增加了**可人工复验、浏览器内无服务端工程写入**的专项：仅在 `--simulate-access-denial` 模式下，将工程只读 GET 的历史接口、授权工程列表接口和工程当前水位接口依次模拟为 401、403、404，在 React/Vue 每个 Origin 上检查 CAS 基线/服务端版本水位/列表旧摘要清除、IndexedDB 草稿 Hash 与画布一致；404 后重复保存不能触发真实工程创建或追加。模拟 wrapper 在程序捕获 Fetch 之前安装，**所有工程路径非 GET/HEAD 方法先被硬性拦截**，只对匹配的当前 Origin 和具体路由 GET 模拟状态，不重写 Cookie/身份、不触碰 Keycloak/ACL。新增 3 项 Node.js 离线测试证明写入拦截、Scope/状态白名单、参数组合互斥；预计 `test:projects:oidc:config` 从 **18 项到 21 项**。

**当前验证：** GitHub 分支已提交候选源码；协作端仅做有限 JS 函数语法解析与变更锚点检查，**尚未在 Windows 执行新 HEAD 的 `test:projects:oidc:config`、`vp check`、`docs:check`、`ready` 或 React/Vue 交互浏览器专项**。无真实测试证据时不能声称 21/21 或拒绝 UI 测试已经通过。第七小批 PostgreSQL 31/31 的真实 ACL 即时撤销测试是服务端独立证据；本批模拟状态不证明真实 Keycloak ACL 撤销后的端到端一致性，也不意味着工业生产安全验证完成。

## 2026-11-17 · 第三十四批第十小批真实 ACL 撤销双框架浏览器候选（待 Windows 验收）

PR #64 已按维护者授权 Squash 合并为 `main@d59df5e9ef2d702954f6b20173990abe53dffc3a`。维护者已实际执行旧模拟拒绝浏览器专项：React/Vue 401/403/404 均通过、退出码 0，`test:projects:oidc:config` 21/21、`vp check` 331/186 零告警、`docs:check` 86，完整 `ready` 550/550 单测、49/49 服务端 E2E 和双端/NestJS 构建完成。**此前仅有模拟 HTTP 拒绝，不是真实数据库 ACL 撤销后的 UI 验收。**

本批新增 `scripts/test-oidc-real-acl-revocation.mjs`：默认通过两份真实独立 Keycloak 登录核对同租户不同本地主体，不执行写入；显式确认 `--run-revoke --confirm-lab adui_scada` 后，在本机受控 OIDC Lab 分别创建 React/Vue 专用随机空白工程，仅对新工程授予第二主体三项权限并于真实 Studio 确认载入后定向撤销。随后第二主体真实 HTTP 详情/历史/首版 404，身份仍有效，UI 的旧 CAS/水位/授权列表被清除，重复保存受控拒绝，SVG 画布与 IndexedDB 草稿保持不变；第一主体仍能读取旧首版、PostgreSQL 修订号和成功审计仍为 1。所有测试工程保留供人工复核，不触碰历史工程、其他主体 ACL、真实生产或工业采集设备。

新增 `scripts/test-oidc-real-acl-revocation.cases.mjs` 共 8 项离线安全测试；仅此 8 项会进入 `ready`，浏览器与 Lab 写入必须单独人工执行。协作端使用 V8 分段解析脚本与测试通过；首次模拟中 8 项为 7 通过/1 失败，定位到**SQL 测试 Mock 的 DELETE 匹配落入普通 SELECT 分支**，只调整 Mock 判断先后，再次模拟 **8/8**，未放宽真实 SQL 事务保护与断言。**这不是 Windows `node --test` 的实际运行结果**，也未执行本批 `vp check`、`docs:check`、`ready`、真实 Prisma/Keycloak/浏览器专项。全链仅为待验收候选，不能声称真实撤权已验证通过。

## 2026-11-17 · 第三十四批第十一小批：标签页重新可见时 BFF 身份与 CAS 复核候选

基线为按维护者明确授权 Squash 合并的 PR #65：`main@e809d306743bd20508630c1809d6993b755f1874`。第十小批维护者实际通过 React/Vue 真实 PostgreSQL ACL 撤销浏览器专项，退出码 0；原本 550/550 单测、49/49 服务端 E2E、8/8 撤权离线测试、21/21 OIDC 浏览器离线规则与完整质量链的终端证据已登记。前一批通过并不意味着本批页面可见事件功能已实测。

本批新逻辑在已确认的工程 CAS 基线上，页面从隐藏变为可见时只读获取 BFF 身份与工程水位（独立 GET，仍走后端 Session/ACL），检测其它标签页注销所产生的 401、撤权 404、账号切换、修订号变化 409，丢弃旧 CAS 与服务端摘要，不删除/重置本地画布、IndexedDB 草稿或自动保存状态。**网络故障不清除基线；从没有建立基线的工程不自动查询**。重新载入新基线后，旧异步校验的迟到结果不得清掉新状态。React/Vue 生命周期对等，在卸载时移除可见事件监听。

共享 `studio-session.test.ts` 新增 8 项单测；OIDC 浏览器独立 `--simulate-resume-check` 模式使用真实 Keycloak/BFF 登录和既有工程 GET，只模拟 DOM `visibilitychange`、身份 401、工程 404 和水位变化，实际工程写请求始终在临时 Profile 内拒绝。对应浏览器离线新 3 项，预计普通单测 **558/558**、离线浏览器 **24/24**，服务端 E2E 仍为 **49/49**。此专项不能证明真实两个物理标签同时可见或后台即时授权推送，只用于校验重新可见时的只读 UI 行为。

**当前验证**：候选代码在 GitHub 独立分支，**尚未在 Windows 执行新 HEAD 的 `vp check`、`test:unit`、`test:projects:oidc:config`、`docs:check`、`ready` 或新浏览器交互专项**。不能冒充通过或提前合并。

## 2026-11-17 · 第三十四批第十一小批 React Compiler 与 TypeScript 检查问题修复候选

维护者 Windows 实际执行 `vp check --fix`，报告 **188 个受检文件中 1 个错误和 1 个警告**，同时显示 Formatting completed；具体是 `apps/web-react/src/studio/StudioPage.tsx` 的 `react(immutability)`（Effect cleanup 对 `active` 重赋值）和 TS2339（在 `isScadaAccessRejection(error)` 的类型谓词否定分支中读取 `error.kind`，被推断为 `never`）。该输出表示**格式化执行完毕，不代表检查通过**，不能继续标记 `ready` 已通过。

针对 PR #66 新增 React 代码提交 `e5bddb6c98682130fc80841368466fa1aacccb51`：仅将临时 `let active` 替换为 `AbortController.signal.aborted` 生命周期保护，并在分支前分别计算 `accessRejected` 与 `revisionConflict`，复用原错误分类而不重写权限/CAS 逻辑。协作容器以 TypeScript **5.8.3** 的等价收窄片段运行 `tsc --noEmit --strict` 成功；**尚未运行本项目 TypeScript 6 或 Vite+，也未验证 Windows 本地 `vp check` 零错误**。不得将未执行的 `test:projects:oidc:config`（目标 24/24）、`test:unit`（目标 558/558）、`docs:check`、`ready` 和 `test:projects:oidc:resume` 写成已通过。详见 `docs/AI_MISTAKES.md` E-031。

## 2026-11-17 · PR #66 Windows 复验与待排查问题

- 维护者 Windows 已执行：`pnpm run test:projects:oidc:config` **24/24 通过**、`pnpm run test:unit` **558/558 通过**、`vp check` **333 个文件格式正确 / 188 个受检文件零警告错误**、`pnpm run docs:check` **86 个 Markdown 通过**。
- `pnpm run ready` **未通过**：`apps/web-vue/src/studio/StudioPage.vue:1221` 出现 TS2339（重复类型谓词导致 `error.kind` 收窄成 `never`），已在 PR #66 原分支采用与 React 对等的布尔分类最小修复，**修复后完整质量链待 Windows 复验**。
- `pnpm run test:projects:oidc:resume` **未通过，退出码 1**：React 第一组“认证会话过期”场景在准备独立 CAS 基线时的工程载入阶段返回受控错误；当时尚未注入本轮 401，不得将此日志直接认定为复核逻辑的 401 失败。
- 浏览器脚本增加仅含固定白名单文案的“确认前 / 确认后”诊断分类及对应测试断言；不公开页面原始错误正文、网络响应、Cookie、令牌或堆栈。此项是**诊断增强，不代表真实浏览器问题已经修复**。
- 后续验收：`pnpm --filter @adui/scada-web-vue run typecheck`、`vp check`、`pnpm run test:projects:oidc:config`、`pnpm run ready`、`pnpm run test:projects:oidc:resume`，分别记录真实退出码；若浏览器仍失败，使用新的固定阶段信息继续定位。PR 保持 Draft，未经单独授权不合并。

## 2026-11-17 · PR #66 Windows 最终复验：质量链与双框架标签页恢复专项通过

维护者在 Windows 提供完整终端日志：`vp check` 检查 **333 个格式文件正确、188 个受检文件零警告/错误**；`pnpm run test:projects:oidc:config` **24/24**；`pnpm run ready` 连续完成 React `tsc --build`、Vue `vue-tsc --build`、共享包/服务端类型检查、Vitest **558/558（49 文件）**、SSE 客户端 **8/8**、故障代理 **4/4**、NestJS HTTP E2E **49/49（6 文件）**、Markdown **86 个**及 React/Vue/NestJS 构建，脚本结束回到 PowerShell 提示符，随后 `if ($LASTEXITCODE -ne 0) { throw "完整质量链失败" }` 未触发异常。此事实关闭此前 Vue TS2339 的 Windows 编译阻塞。

维护者随后独立执行 `pnpm run test:projects:oidc:resume`：React 与 Vue 均完成真实 BFF 登录、授权工程分页、IndexedDB 草稿及自动保存、取消载入与水位冲突、确认载入 CAS，以及**标签页恢复模拟身份 401、工程详情 404、远端修订变化**三场景；脚本明确报告“双框架标签页重新可见只读复核专项通过；工程写入已在浏览器阻断，Lab ACL 未修改”，PowerShell 输出专项退出码 **0**。此前一次浏览器准备阶段退出码 1 为历史失败，当前复验已通过；由于缺少中间失败的具体安全阶段诊断，不对其真实根因作猜测。

**证据边界**：上述测试由维护者在本机 Windows 运行，协作端未代为执行；日志未给出 `git rev-parse HEAD`，因此不能断言该运行精确对应 GitHub 最新提交。此条文档本身提交后尚无新的文档检查或完整质量链日志。专项中 401/404/版本漂移是隔离浏览器只读模拟，不代表真实物理双标签并发、真实 Keycloak 跨标签注销或生产工业安全认证。PR #66 继续保持 Draft，需维护者单独明确授权才可合并。

## 2026-11-17 · 第三十四批第十二小批：共享 readVersion 迟到结果保护候选

基线为维护者授权 Squash 合并的 PR #66：`main@19752e6219bffd3de9b672e89e95e6dabfb14535`。上一小批真实 Windows `ready` 包含 558/558 单元测试、49/49 HTTP E2E、React/Vue/Server 构建及文档检查；独立 React/Vue OIDC 标签页恢复专项最终退出码 0。这些**不是**本小批新代码的已验证结果。

代码复查发现：既有 `revalidateBaseline` 使用原基线引用识别旧请求，但相邻 `readVersion` 的 `catch` 会直接按旧请求返回的 401/403/404 调用 `invalidateAccess(projectId)`，如果期间用户 `reset` 或重建了基线，存在将旧授权错误应用到新上下文的风险。旧成功结果在上下文改变后也可能继续传给 UI。候选修复为共享会话增加内存代次，在每个 `await` 与异常路径确认一致，过期结果受控 409 拒绝；原有当前请求的权限拒绝及 CAS 安全规则保持不变。

新增 3 项 Vitest 回归，目标全量 **561/561**、共享会话 **25/25**，本批不新增数据库迁移、不修改 React/Vue 组件/IndexedDB、服务端 ACL 或工业设备接口。**候选版本目前未经本机 Windows TS6 / Vite+ / Vitest / 完整 ready 或独立浏览器复验；不得标记通过。** 完成后须核对本机 `git rev-parse HEAD` 与 PR 最新 HEAD，再提交实际退出码、失败原因与验证记录。PR 保持 Draft、未合并。

## 2026-11-17 · PR #67 Windows 质量链实际验收结果

维护者已上传 Windows PowerShell 完整日志，以下数据均为**实际执行结果**，不再是候选预期：

- `pnpm run test:unit`：49 个测试文件、**561/561** 个测试通过，其中共享 `packages/api-client/test/studio-session.test.ts` **25/25**（包含本批新增的 3 项迟到请求竞态回归）；其后的 PowerShell 非零退出码校验未触发。
- 独立 `vp check`：333 个文件格式正确、188 个文件零告警 / Lint / 类型错误；非零退出码校验未触发。
- `pnpm run ready`：依赖目录、共享配置、环境与 LF、中文文案、Prisma Client 和 Core 构建均完成；React `tsc --build`、Vue `vue-tsc --build`、共享包及 NestJS 类型检查成功；再次执行 561/561 单测、SSE 客户端 **8/8**、故障代理 **4/4**、OIDC 工程浏览器离线门禁 **24/24**、NestJS HTTP E2E **49/49**、Markdown **86 份**及 React/Vue/NestJS 构建成功。PowerShell 明确输出：**完整质量链退出码：0**。
- E2E 日志中存在测试故意构造的 HTTP 503 健康检查失败输出，所属 `app.e2e-spec.ts` 与整个 E2E 文件均报告通过，不作为本次实际质量链失败。

**边界与待核对**：原始终端日志没有附 `git rev-parse HEAD`，不能证明本机运行的精确 Git SHA；当前 PR 分支仍须按实际提交核对。日志不包含本批新增竞态的真实浏览器并发重现、真实 Keycloak/ACL 撤销或独立 `test:projects:oidc:resume` 执行；离线 24/24 不能冒充后者。此条验收文档提交发生在上述本机 `ready` 之后，故不能称**文档更新后的新 HEAD** 已再次经过 `docs:check` 或 `ready`。PR #67 保持 Draft，未经维护者本次明确授权不得合并。

## 2026-11-17 · 第三十四批第十三小批：共享保存中旧请求隔离候选

本批基线为 PR #67 已合并的 `main@0d5962b5b7d5b208a550d8cd3ba9a4b72b508c6d`。上一批已由维护者 Windows 完成共享会话 25/25、全量 Vitest 561/561、HTTP E2E 49/49 和完整 `ready` 退出码 0；这不是本批新提交的测试证据。

代码检查发现 `saveDocument` 之前只对正常保存互斥，异步身份、水位、工程创建或追加等待期间若本地上下文被显式切换，旧请求完成后仍可误用新基线或清空新授权缓存。候选补丁复用既有 `contextGeneration`，在每一项异步请求成功/拒绝后检查代次，旧请求统一受控拒绝；已发 POST 的请求不保证远端未生效，故在冲突文案中明确提示重新读取服务器最新版本。当前代次的 401/403/404/409/网络错误路径保留已有语义。

新增五项共享单测，覆盖迟到身份 401、水位 404、创建成功、追加成功、追加 409 时新 CAS 基线保护，以及拒绝不必要的工程写入；预期共享 **30/30**、整仓 **566/566** 单测，正式结果必须以 Windows CLI 运行数据为准。此时**尚未实际执行本批源代码的 TypeScript 6、Oxfmt/Vite+、Vitest、完整 `ready` 或真实浏览器竞态专项**，不得标为通过。未修改数据库或工业设备权限；PR 将保持 Draft，未经维护者明确同意不合并。

## 2026-11-17 · PR #68 Windows 完整质量链复验通过

维护者提交了本地 Windows PowerShell 原始验收日志，确认本批第三十四批第十三小批新增的共享保存上下文防污染代码经过以下**实际**检查：

- `pnpm run test:unit`：**49/49** 个测试文件、**566/566** 个测试通过；共享 `packages/api-client/test/studio-session.test.ts` **30/30**，包括保存中身份迟到 401、水位迟到 404、创建回包迟到、追加成功回包迟到、追加冲突迟到等本批五项新用例；非零退出码断言未触发。
- `vp check`：**333** 个格式文件正确，**188** 个受检文件零警告、Lint 或类型错误；非零退出码断言未触发。
- `pnpm run docs:check`：**86** 个 Markdown 通过；这一检查仅覆盖静态文档。
- `pnpm run ready`：12 个依赖清单及 52 项 Catalog 检查、10 个 TSConfig 消费端、根环境与 LF、212 个自有文件中文文案、Prisma Client 7.10.1 生成、Core 构建、React `tsc --build`、Vue `vue-tsc --build`、共享包和 NestJS 类型检查均成功；再次通过 Vitest **566/566**、SSE 客户端 **8/8**、故障代理 **4/4**、OIDC 工程浏览器离线保护 **24/24**、HTTP E2E **49/49**、文档 **86 份**及 React/Vue/NestJS 构建。PowerShell 明确输出**“完整质量链退出码：0”**，随后非零退出码断言未触发。
- 健康检查 E2E 中故意构造的 HTTP 503 和对应框架日志属于已通过的测试场景，不能将其误记为本批 `ready` 失败。

**证据边界**：上述验收由维护者在 Windows 本机执行，协作端没有代跑全链。原始日志没有 `git rev-parse HEAD`，因此只能确认该批功能和测试输出与预期相符，不能宣称已经核实本地运行提交与 GitHub PR 最新 HEAD 完全一致。日志不包含新增保存竞态的真实浏览器/真实 PostgreSQL 延迟回包专项，也未独立执行旧 `test:projects:oidc:resume`；24/24 为浏览器安全**离线**测试，不能替代真实交互式浏览器。此文档记录是 Windows 运行后追加的，最新文档提交本身**尚未重新通过** `docs:check` 或 `ready`。PR #68 保持 Draft，不经维护者明确授权不合并。

## 2026-11-17 · 第三十四批第十四小批：延迟保存双框架浏览器专项待验收

本批以 `main@a1e710d2be86675f156fe0c36534e528b2203cae` 为基线。前一批 Windows 完整 `ready` 566/566 单元测试、49/49 HTTP E2E、双框架及服务端构建、退出码 0 属于已提供的历史验收，不是新浏览器专项的结果。

候选新增单一隔离浏览器模式 `--simulate-save-timing` 和 `test:projects:oidc:save:browser`；通过真实 Keycloak/BFF 同源只读载入建立基线，并在浏览器拦截所有工程非 GET/HEAD，只有当前工程版本追加 POST 会被延迟并得到受控 401/409/503 错误。Node 接收的只包括命中数、按钮 Busy/Disabled、是否出错与 CAS 摘要，不带工程数据或敏感会话信息。React/Vue 均检查两次连续点击只尝试一次 POST、无自动重试、409/401 失效 CAS、503 保持 CAS，以及本地 SVG/IndexedDB/自动保存完整性。离线新增 4 项，预期总数从 24 增至 28；不修改 Lab ACL、数据库、工程版本和生产设备。

协作端已对两份脚本进行了去除 ESM 导入后的 **V8 语法解析静态检查，均无语法错误**；该检查**不等同于 Node.js `node --test`、Oxfmt、完整 TypeScript 6 或真实浏览器验证**。此处仍需 Windows `pnpm run test:projects:oidc:config`、`vp check`、`docs:check`、`pnpm run ready` 及独立 `pnpm run test:projects:oidc:save:browser` 的原始日志、真实退出码和本地 HEAD 核对。特别地，合成 POST 失败不证明真实 PostgreSQL 写入已发生或被回滚，也不涵盖第十三小批真实写入成功后客户端切换上下文时的后端时序。

## 2026-11-17 · PR #69 Windows 验收：质量链通过，真实 Vue 浏览器专项仍失败

维护者 Windows PowerShell 日志显示 `pnpm run test:projects:oidc:config` **28/28**、`vp check` **333 个格式文件正确、188 个受检文件零告警/错误**。完整 `pnpm run ready` 完成 React/Vue/共享包/NestJS 类型检查、Vitest **566/566**、SSE 客户端 **8/8**、故障代理 **4/4**、OIDC 工程浏览器离线 **28/28**、NestJS HTTP E2E **49/49**、86 个 Markdown 检查及 React/Vue/NestJS 构建；后续 PowerShell 的失败退出码断言未触发。以上是**新增修复前原分支的真实 Windows 质量链证据**。

独立 `pnpm run test:projects:oidc:save:browser` **失败，实际退出码 1**：React 完整工程管理及延迟保存 **409/401/503** 三场景通过后，Vue 成功进行首页、真实 BFF、授权分页和临时 IndexedDB 草稿步骤，但在“**取消载入与画布保护**”阶段出现固定安全诊断“**浏览器页面操作失败：服务器工程载入阶段返回受控错误（确认前）**”；Vue 尚未进入延迟保存三场景。**不得将 React 通过或全链 `ready` 通过等同双框架专项通过**。

检查现有 `openProjectInPage` 发现判定缺陷：此前将“本次看到忙碌”直接和“最终仍有错误节点”组合为失败，未要求错误必须属于本次新请求，存在与 E-026 同类的**旧错误跨越忙碌阶段误判风险**。此条件问题已通过增加“前后错误变化 / 曾经清空”核对作最小修正；固定白名单诊断新增身份过期、授权拒绝、版本冲突、快照校验、网络故障、服务故障、协议响应类别，不打印原始错误文案。新增三项 Node 离线用例：旧错误跨忙碌、相同错误清空再出现、诊断脱敏；预期离线总数 **31**。协作端使用当前实际 `openProjectInPage` 函数在 Code Mode V8 模拟三个时序分支，分别得到正确的取消结果、受控版本冲突和受控身份过期；**并非 Windows Node/CDP/Keycloak 复验**。

**根因边界**：日志只有脱敏的“确认前”，无法判定此次 Vue 阻塞究竟来自旧 UI 错误残留、真实 API 401/403/404、版本漂移、网络或快照校验。修复解决了确定存在的测试判定缺陷并增强诊断，但**实际 Vue 失败尚未确认关闭**。后续在最新 PR HEAD 先执行 `pnpm run test:projects:oidc:config`、`vp check`、`pnpm run docs:check`、`pnpm run ready`，再独立复测 `pnpm run test:projects:oidc:save:browser`，记录真实退出码及新的固定类别；严禁输出认证 Cookie、Token、工程正文或浏览器原始堆栈。新文档提交之后同样尚未复验。PR #69 保持 Draft，等待维护者明确授权才可合并。

## 2026-11-17 · PR #69 第二次 Windows 验收：新增诊断断言失败，Vue BFF 阶段未通过

维护者已提供第二轮 Windows PowerShell 原始记录：`pnpm run test:projects:oidc:config` **31 项中 30 通过、1 失败**。唯一失败是新增的“工程载入诊断只允许固定阶段和类别，不返回真实页面正文”，断言实际为已有固定脱敏消息“浏览器页面操作失败，请检查当前 Studio 状态”，而本批新增测试错误地期望另一条通用失败文案。这是**新增测试预期与已有安全契约冲突**，不是敏感数据泄漏。另行 `vp check` **333 个格式文件、188 个受检文件零警告/错误**；`pnpm run ready` 运行到 Vitest **566/566**、SSE 等步骤后，在同一 OIDC 离线用例 **30/31** 处退出码 1；后续 HTTP E2E、文档及构建没有由该次 `ready` 执行完成，**不能标记完整质量链通过**。

独立 `pnpm run test:projects:oidc:save:browser` 再次 **退出码 1**。React 的身份、工程浏览、草稿及模拟延迟保存 409/401/503 全部完成；Vue 完成首页与 Studio 入口后，在“真实 BFF 会话与授权工程列表”阶段得到“浏览器安全回归断言失败”通用诊断，未进入 Vue 工程列表及保存模拟。代码检查显示此阶段首先执行 `authenticatedInPage(origin)` 的布尔断言；认证结果为 false 时原先被通用断言脱敏路径吞没，但**尚不能由日志区分 Origin 不匹配、HTTP 401/403、网络或身份响应契约异常**。不能据此推断 Vue 真实授权已失效，也不能把该问题当成保存操作失败。

已在原 PR 分支最小修复：新用例按照已有安全规则期望固定消息，并补充已审核的 `React BFF 会话未通过验证` / `Vue BFF 会话未通过验证` 失败类别，保持业务身份检查必须为 true 后才继续工程读取；未开放 Cookie、URL、Token、用户信息或原始异常正文。两份 MJS 在协作端完成 V8 语法解析，脱敏函数的固定返回结果与新增断言一致，**但不是本机 Node `--test` 或真实 Chrome/CDP 验收**。预计离线仍 **31/31**（不删除任何测试），实际复验 `test:projects:oidc:config`、`vp check`、`docs:check`、完整 `ready` 和 `test:projects:oidc:save:browser` 均待维护者在最新 HEAD 上执行并记录退出码。

## 2026-11-17 · PR #69 第三次 Windows 交互式验收：React 503 阶段通用超时

维护者本机 Windows 再次执行 `pnpm run test:projects:oidc:save:browser`，返回 **退出码 1**。真实 Keycloak 登录、React Studio 工程列表、IndexedDB 草稿、取消载入、模拟水位冲突、确认 CAS 基线均完成；随后 React 依次打印“旧 CAS 水位冲突”（409）、“服务端身份过期”（401）和“服务端暂时不可用”（503）的**场景开始**消息，但在 503 消息之后、Vue 第一条步骤消息之前，终端报告“浏览器登录或 Studio 页面未达到预期状态，请检查隔离 Lab、登录与服务端工程”。**仅凭场景开始消息不能证明 React 503 已通过，更不能称 Vue 本轮通过或失败**。本轮仅提供独立浏览器日志，不能反推最新 `ready`、`vp check`、33 项离线测试的执行结果。

代码复查发现，通用 `waitFor` 在超时时抛出“阶段标签＋未达到预期状态”，但 `describeProjectBrowserFailure` 将所有该类标签统一掩盖为一条通用消息，无法区分 503 期间是重新读取工程基线、唯一版本 POST 未挂起，还是模拟回包后 UI 没有结束或未显示错误。**实际失败的具体阶段尚未确定**，因此本批不修改共享 API Client 或 React/Vue 生产逻辑、不改变 HTTP 503 的保留 CAS 预期。

候选最小改动只在浏览器测试：允许输出严格白名单内的 React/Vue“权限模拟首页加载 / 工程列表加载”超时阶段；对 401/409/503 两段保存等待使用仅含固定状态的诊断（指定 POST 未命中、写入次数异常、Busy 未保持、按钮未禁用、保存未结束、未显示错误或页面状态不可读）。不打印工程 ID、响应正文、Cookie、Token、原始异常或堆栈；原有“唯一 POST、按钮禁用、503 保留基线、画布/IndexedDB 不变”所有断言保留。新增加两项 Node 安全离线用例，目标 `test:projects:oidc:config` **33/33**（前版 31 项），用例覆盖正向阶段分类、错误类别严格匹配、附带 Bearer 信息的伪造诊断不放行。协作端已完成两份 MJS 的 **V8 语法解析**及真实分类函数的有限状态模拟，分别得到固定类别并拒绝敏感拼接；**不等同 Windows Node、`ready` 或 Chrome/Keycloak 浏览器复验**。

下一步维护者必须核对本机 Git SHA，在最新 PR HEAD 上执行 `pnpm run test:projects:oidc:config`、`vp check`、`pnpm run docs:check`、完整 `pnpm run ready` 以及最后独立的 `pnpm run test:projects:oidc:save:browser`。若仍失败，应收集最新固定阶段/状态类别与退出码，再判断业务修复方向；严禁删除用例、伪造 HTTP 成功、绕过真实身份或把工程写请求发至 Lab。PR #69 保持 Open/Draft，未获明确合并授权不得合并。

## 2026-11-17 · PR #69 第四次 Windows 验收：离线 32/33 与 Vue 409 合成拒绝后失败

维护者提交的实际 Windows 日志：`pnpm run test:projects:oidc:config` 执行 **33** 项，**32 通过、1 失败、退出码 1**。唯一失败为“保存拒绝完成超时区分操作未结束和错误提示未显示”，位于 `scripts/test-project-browser-oidc.cases.mjs` 对带 `；secret` 的伪造阶段超时诊断的断言。实际 `describeProjectBrowserFailure` 正确返回固定的“浏览器安全回归断言失败，检查终端测试条件及真实页面状态”，测试错误期望另一条安全通用文案。本次修复**只改测试期望**，没有允许任意错误或敏感信息透传。

维护者随后仍运行 `pnpm run test:projects:oidc:save:browser`，**真实退出码 1**。此次日志已明确包含新增阶段标记：React 409、401、503 各自都“保存已触发，等待唯一版本 POST”且“已释放合成拒绝，等待界面恢复”，之后完成进入 Vue；Vue 真实 BFF、授权分页、IndexedDB 草稿、取消/冲突/确认载入与 CAS 基线均完成；Vue 409 同样成功进入唯一版本 POST 并释放合成拒绝后，报告固定的“浏览器安全回归断言失败”。**不能将 Vue 409 或整套浏览器专项标为通过**。该次日志未提供具体断言分支或最新 `ready` 退出码。

对照 `packages/api-client/src/studio-session.ts` 与两个 Studio 页面确认一个可复现的代码契约差异：共享会话对 409 清除内部 CAS 基线；React 在渲染时动态读取该会话基线，而 Vue 使用单独 `serverBaselineRevision` 响应式缓存，仅在成功保存/确认载入及显式权限失效时更新。Vue `runServerAction` 的 409 错误路径未同步该缓存，可能继续显示旧 CAS 修订号，与本次“409 回包已释放后失败”现象吻合。**原始通用错误不足以证明这就是唯一失败断言**，但此缓存一致性缺陷可由代码确定，必须修复。

PR #69 原分支最小候选已增加：仅在 Vue“保存服务端工程”失败后，从共享 `serverSession.getBaselineRevision(当前工程)` 刷新响应式缓存；409 反映 null、401 仍按原授权拒绝失效、503 继续保留原 CAS 值。浏览器测试现有真实 UI 断言不放宽，并增加严格白名单的 `Vue 延迟保存 409：CAS 基线状态不符合预期` 诊断以防下一轮仍无法定位。离线用例保持 **33 项**，增加同用例内的成功/冲突分支与附带敏感文本拒绝断言。

协作端确认修改后两份 JS 文件 V8 语法解析成功、共享会话 409 清基线与 Vue 响应式同步路径静态匹配、诊断函数对 409/401/503 正反分支及敏感附加文本拒绝正确；**未运行 Windows 真实 Node、TypeScript 6、Vite+、完整 `ready` 或真实 Chrome/Keycloak 双框架专项**。下一步必须在本地最新 PR HEAD 重跑 `test:projects:oidc:config`（目标 33/33）、`vp check`、`docs:check`、`pnpm run ready` 与独立 `test:projects:oidc:save:browser`，记录完整实际退出码和 HEAD。不能删除用例、放宽现有安全断言或向 Lab 转发工程 POST。

## 2026-11-17 · PR #69 第五次 Windows 验收：双框架延迟保存专项通过

维护者本机 Windows PowerShell 最新提交的两份原始日志已将第三十四批第十四小批从“候选”推进到**实际验收通过**：

- `pnpm run test:projects:oidc:config`：**33/33**，Node.js 测试套件全部通过、0 失败、0 跳过，后续非零退出码断言未触发，覆盖先前失败的固定脱敏文案以及 Vue 409 CAS 基线诊断用例。
- 独立 `vp check`：**333** 个文件格式正确、**188** 个文件零警告/Lint/类型错误；`pnpm run docs:check`：**86** 个 Markdown 文件通过。
- `pnpm run ready`：依赖 Catalog **12 清单、52 项依赖**、共享 TSConfig **10 个消费端**、根环境与 LF、中文文案 **212** 个自有文件、Prisma Client **7.10.1**、Core、React `tsc --build`、Vue `vue-tsc --build`、草稿存储/共享 API Client 与 NestJS 类型检查均完成；Vitest **49/49** 测试文件、**566/566** 单测（共享会话 **30/30**）、SSE 客户端 **8/8**、TCP 故障代理 **4/4**、OIDC 工程浏览器离线规则 **33/33**、NestJS HTTP E2E **6/6** 文件 **49/49**、Markdown **86** 份以及 React/Vue/NestJS 构建均通过。PowerShell 在命令结束后执行 `if ($LASTEXITCODE -ne 0) { throw "完整质量链失败" }`，**没有触发异常**；原始日志没有再单独打印 `ready` 的数值退出码。HTTP E2E 健康检查刻意产生的 503/ERROR 日志属于通过的测试场景，并非完整质量链失败。
- 独立 `pnpm run test:projects:oidc:save:browser`：在真实可信本机 Keycloak/BFF 和两套 HTTPS Web Origin 下，React 与 Vue 均完整通过授权工程列表/分页、临时 IndexedDB 草稿与自动保存、取消载入、模拟 CAS 冲突、确认载入；**每个框架都完成模拟 409/401/503 三种保存拒绝**，明确记录唯一版本 POST 挂起和合成响应释放。脚本输出“双框架延迟保存拒绝与重复提交专项通过；版本 POST 已在浏览器阻断，Lab 工程与 ACL 未修改”，且维护者 PowerShell 明确输出 **“双框架延迟保存专项退出码：0”**，后续失败断言未触发。

**修复结论**：此前 Vue 409 时共享 `serverSession` CAS 基线已清除但响应式 `serverBaselineRevision` 未同步的缺陷（E-035），以及新增离线脱敏断言文案不一致（E-033/E-034 相关回归），均已通过这轮离线和真实浏览器质量门禁验证；历史几轮退出码 1 仅保留为故障及修复经过，**不是当前验收结论**。

**证据边界**：双框架专项是**真实浏览器 UI ＋ 合成 POST 拒绝**，浏览器永久阻断工程写入；并非真实 PostgreSQL 写入已成功后的网络延迟或真实跨会话/跨标签写竞争专项，不扩大工业设备写入权限。本轮日志**未包含 `git rev-parse HEAD`**，不能精确证明 Windows 运行 SHA；在记录前，PR #69 的远端 HEAD 为 `a16e3f946e28dc8b155ad5f33fde82b198a5b511`，较上一轮 `3600c4246b7748cbbe50ca922fe3f7cc83cf4484` 仅多一个离线测试文件整理提交。补录验收结果会产生新的文档提交，**文档新 HEAD 尚未再次经过 Windows 质量链**。PR 继续保持 Open / Draft、Assignee `@adui-dev`，未经维护者单独明确授权不合并。

## 2026-11-17 · 第三十四批第十五小批：真实提交后迟到 201 / CAS 回归候选待验收

基线为第十四小批已合并的 `main@c5df29fb7a769235237c5c4da33f20a0c013fe2e`。前批 Windows 日志已有共享 Session 30/30、全量 566/566 单测、HTTP E2E 49/49、离线 OIDC 33/33、`vp check` 与 `ready` 完成和浏览器合成拒绝专项退出码 0，但**不能视为本批新增真实 DB 用例已运行**。

本批新代码只涉及 `packages/api-client/test/studio-session.test.ts` 与 `apps/server/test/projects-cas-cookie-http.db-spec.ts`：新增 1 项 Promise 时序单测，要求旧成功 2 回包在客户端重建 CAS 3 后必须受控拒绝，基线保持 3，后续以 3 追加到 4；新增 1 项隔离 PostgreSQL + 真实 Cookie/CSRF/ACL + HTTP 事务测试，第一主体在旧 201 暂未交付应用消费端时完成真实数据库版本 2 和审计，第二主体再追加版本 3；真实 GET 读取版本 3，之后释放旧 201，客户端尝试旧 CAS 2 必须返回 409，数据库不得产生额外版本/审计。所有写入只使用原 `withFixture` 生成的随机租户，清理范围由 tenantId 限定，测试目标明确拒绝外部数据库。延迟实现是**收到真实 HTTP 响应后在消费端 Promise 暂留**，不控制 TCP 传输本身。两层用例独立，不等于已经打通真实浏览器 UI 直接处理这一 PostgreSQL 回包。

期望共享 Session **31/31**、全量 Vitest **567/567**；真实 `pnpm run test:db` 预计 **30/30**，必须额外执行且要求真实退出码 0。候选提交后**尚未在 Windows 执行 `vp check`、`pnpm run test:unit`、`pnpm run docs:check`、`pnpm run ready` 或 `pnpm run test:db`**，不得写成已通过。若现有测试数据库缺少迁移/连接失败，不得转向生产库解决。未更改真实 OIDC 用户/ACL、NestJS 业务 Controller、Prisma Schema、工业设备或前端工程保存逻辑。PR 保持 Draft；只有维护者明确同意才能合并。

## 2026-11-17 · 第三十四批第十五小批首次 Windows Vite+ 类型检查：TS2740 修复候选

维护者本机执行 `vp check --fix`，格式化阶段已完成，但 **188 个受检文件内 1 个 TypeScript TS2740 错误、0 警告**，因此**本次质量检查失败**。错误定位 `packages/api-client/test/studio-session.test.ts:676`，新增旧保存回包迟到场景将 `createProjectSnapshot(waterTreatmentDemoDocument, { revision: 4, createdAt })` 直接传入 `api.appendVersion.mockResolvedValueOnce`。仓库实际 Core `project-snapshot.ts` 中此工厂为 `async`，返回 `Promise<ProjectSnapshot>`；Vitest 的 `mockResolvedValueOnce` 对该 Mock 要求已解析的 `ProjectSnapshot`。不能把格式化完成等同 `vp check` 通过。

已在 Draft PR #70 原分支将唯一不匹配调用改为 `mockResolvedValueOnce(await createProjectSnapshot(...))`，复用原 async `it`，保留原有真实 SHA-256 快照生成、CAS 3→4、期望调用次数及旧回包上下文保护。改动**仅一处测试值**，不更改生产 API Client、Core、NestJS、Schema 或真实数据库行为。经 GitHub 代码确认新表达式恰好位于 async 测试内，且 Core 工厂返回 Promise；此项是静态类型原因核对，不是本机 TS6 / `vp check` 通过证据。

**修复后待 Windows 复验**：`vp check` 零错误警告；`pnpm run test:unit` 目标共享会话 31/31、全量 567/567；`pnpm run docs:check` 与 `pnpm run ready` 实际退出码 0；真实本机隔离 PostgreSQL `pnpm run test:db` 目标 30/30 且退出码 0。原始日志不包含本机 HEAD 校验和后续测试，通过前不能合并 PR。

## 2026-11-17 · PR #70 Windows 实测：真实数据库 32/32 通过，ready 被 SSE 代理禁用端口中断

维护者 Windows 原始日志已确认本机独立测试数据库 `adui_scada_test`（`127.0.0.1:15432`）的 `prisma migrate status` 显示 **4 项迁移、Database schema is up to date**。随后独立 `pnpm run test:db` 在真实 PostgreSQL、NestJS HTTP、Cookie/CSRF 和 ACL 下 **4/4 文件、32/32 项通过，退出码 0**。其中新增的“真实 PostgreSQL 已提交版本后延迟交付旧 201，最新水位与审计不得回退”实际通过，包含 CAS 旧水位拒绝与版本/审计核对。**此前文档将数据库专项预计为 30/30 不准确，以维护者实际 32/32 为准**。隔离数据库测试完成不等于工业现场验证。

维护者附带的完整 Windows 质量日志另行证明：`pnpm run test:unit` **49/49 文件、567/567 用例（共享 Studio Session 31/31）通过**；`vp check` **333 个文件格式正确、188 个受检文件零警告/Lint/类型错误**；`pnpm run docs:check` **86 份 Markdown 通过**。完整 `pnpm run ready` 已通过依赖/环境/LF/中文文案/Prisma/Core、双框架及服务端类型检查、单测 567/567、SSE 客户端 **8/8**，但在 `test:sse:fault:unit` 报 **4 项中 2 通过、2 失败**，均为 `TypeError: fetch failed`，原因链 `Error: bad port`；完整 `ready` **实际退出码 1**。因此该次 `ready` 之后的 OIDC 保护、HTTP E2E、文档和构建阶段**未在该次质量链执行完成**，不能宣称整条 `ready` 已通过。

复核 `scripts/sse-fault-proxy.mjs` 原实现发现代理对 `127.0.0.1` 使用 `server.listen(0)` 接受操作系统随机分配端口；失败的两个测试经 Node 内置 `fetch` 访问代理，第三个 Keep-Alive 测试走 `node:http` 并通过。Fetch 标准会拒绝部分 HTTP 禁用端口，日志中的 `bad port` 与随机选择该端口的风险吻合；**本次输出没有记录代理实际选中的端口号，不能精确断言具体是哪一个禁用端口**。为避免重现，仅在测试故障代理内改为从 **20000～49151** 的安全高端口范围随机绑定本机监听，遇 `EADDRINUSE` 或 Windows `EACCES` 最多重试 32 次并保留固定中文错误，测试夹具断言所有实际监听端口都在该范围。保留原有 SSE 字节阻断、Keep-Alive、资源回收与外部目标拒绝断言，不关闭 Fetch 安全保护。

该修复**尚未在 Windows 重新实测**。维护者应先执行 `pnpm run test:sse:fault:unit`（目标 4/4），再执行 `vp check`、`pnpm run docs:check`、完整 `pnpm run ready` 并记录退出码。原有真实数据库 **32/32 通过**证据仍成立；本轮修复未更改数据库测试、Schema、迁移或服务端生产代码。GitHub 最新文档提交本身也尚未通过新的 Windows 质量链。PR #70 保持 Draft，等待维护者明确合并授权。

## 2026-11-17 · PR #70 Windows 复验结案：真实 PostgreSQL 32/32 与完整 ready 退出码 0

维护者最新 Windows PowerShell 文件记录了此前 SSE 禁用端口修复后的真实复验：单独 `pnpm run test:sse:fault:unit` **4/4、0 失败**；单独 `vp check` **333 个格式文件正确、188 个受检文件零警告/Lint/类型错误**；`pnpm run docs:check` **86 个 Markdown 通过**。随后完整 `pnpm run ready` 执行到 React Web、Vue Web 与 NestJS Server 构建结束，PowerShell 明确输出 **“完整质量链退出码：0”**，失败断言未触发。本轮日志相较上轮 `ready` 退出码 1 已覆盖相同的 SSE `fetch failed: bad port` 失败路径，故 E-037 的**受控端口修复已获得真实 Windows 回归通过证据**。

完整 `ready` 本轮覆盖：Catalog **12 清单/52 项依赖**、共享 TSConfig **10 个消费端**、根环境/LF/中文文案、Prisma Client **7.10.1**、共享 Core、React/Vue/草稿仓储/API Client/NestJS 类型检查；Vitest **49/49 文件、567/567 用例**（共享 Studio Session **31/31**）、SSE 客户端 **8/8**、SSE 故障代理 **4/4**、OIDC HTTPS 代理 **10/10**、Lab 凭据 **6/6**、身份预绑定 **14/14**、Docker **14/14**、Docker 数据库保护 **9/9**、匿名 HTTPS 探针 **11/11**、工程浏览器离线 **33/33**、双主体 CAS 安全预检 **11/11**、ACL 撤销安全门禁 **8/8**、NestJS HTTP E2E **6/6 文件、49/49 用例**、文档 **86 份**及 React/Vue/NestJS 构建成功。HTTP E2E 中受控健康检查故意返回的 503/ERROR 属测试覆盖的预期路径，**并非 ready 失败**。

结合此前维护者已提供的隔离 PostgreSQL `adui_scada_test` Prisma **4 项迁移最新**及 `pnpm run test:db` **4/4 文件、32/32 用例、退出码 0**，第三十四批第十五小批的**既定两层验收门禁已经通过**：真实数据库旧 201 迟到/另一个 Cookie 会话推进水位/旧 CAS 409/持久化审计一致性和共享 Session 旧成功回包迟到后的新 CAS 基线保护。数据库专项是此前独立执行的结果，不属于 `ready`；没有改变原有真实响应仅在测试消费端延迟交付这一边界，也没有测试工业设备写入或生产环境。

**Git 证据边界**：上传的两段 Windows 日志均未附 `git rev-parse HEAD`，故无法将 Windows 成功结果绑定到**精确提交 SHA**。本次追加结案文档将再产生新的 Git HEAD，文档新提交本身**尚未再次运行 Windows `vp check`/`docs:check`/`ready`**。截至补录前 PR #70 仍为 Draft，Assignee `@adui-dev`；即使验收通过，未经维护者明确授权也不得自动合并。

## 第三十四批第十六小批 · 真实双浏览器迟到 201 验收边界

新候选沿用 `scripts/test-oidc-dual-cas.mjs`，通过 `pnpm run test:oidc:dual:late` 独立手工触发。离线 `pnpm run test:oidc:dual:config` 新增 5 项，目标 **16/16**；数字为候选预期，不是已执行结果。实际 HTTP 请求由两个临时隔离的 Chrome/Edge Profile 经 React/Vue HTTPS Origin 的正式 BFF 发出；首个 `201` 已在浏览器收到并校验克隆体，但原响应暂缓被测试消费端读取；第二主体推进版本 3 后再交付原 `201`，过期 CAS 必须返回 `409`。真实 PostgreSQL 只读检查版本、审计/操作者与摘要。

**风险与约束**：脚本复用已有 `resolveProjectBrowserLab` / `resolveLabIdentityTarget` 安全门禁，需要已预绑定的同租户不同主体、可信本机 HTTPS / Keycloak 和本机 `adui_scada` Lab；显式写入模式只创建新的 UUID 专用空白工程并授权第二主体，保留工程供复核，不连接 `adui_scada_test`、不修改现有工程、不接触 PLC/DCS。默认 `ready` 只执行离线配置测试，不启动真实浏览器写入。该模式是浏览器 API 级真实网络 + 真库联动，**不等于 Studio UI 点击保存、TCP 故障注入或客户端共享 Session 的完整 E2E**。

待维护者 Windows 核对 Git HEAD 与分支后执行 `pnpm run test:oidc:dual:config`、`vp check`、`pnpm run docs:check`、`pnpm run ready`；确认隔离 Lab 完整运行后单独执行 `pnpm run test:oidc:dual:late` 并打印 `$LASTEXITCODE`。只可复制固定阶段和退出码；不得在日志中粘贴 Cookie、口令、Token、主体 ID、数据库 URL 或原始响应正文。任何退出码非零均不得标记为通过。

## 2026-11-17 · 第三十四批第十六小批 Windows 最终验收结果

维护者提交的 Windows PowerShell 日志确认以下**实际运行结果**（此前本文件“候选 / 待执行”描述为本轮验收前历史状态）：

- `pnpm run test:oidc:dual:config`：新增模式在内的 Node 安全回归 **16/16**、0 失败；后续 `ready` 中再次运行 **16/16**。
- `vp check`：**333** 个文件格式正确、**188** 个受检文件零警告、零 Lint/类型错误。
- `pnpm run docs:check`：**86** 个 Markdown 检查通过。
- `pnpm run ready`：完整运行至 React/Vue 两端与 NestJS 构建结束，PowerShell **“完整质量链退出码：0”**。覆盖 Vitest **49 文件/567 项**（共享 Studio Session **31/31**）、SSE 客户端 **8/8**、SSE 故障代理 **4/4**、OIDC 工程浏览器离线 **33/33**、双主体离线 **16/16**、ACL 离线 **8/8**、NestJS HTTP E2E **6 文件/49 项**，以及环境、中文文案、类型检查和构建。
- 独立交互式 `pnpm run test:oidc:dual:late`：两位不同的真实 Keycloak 已预绑定主体在隔离 Chrome/Edge 浏览器中建立同租户独立 BFF 会话，成功创建**本轮新 UUID 专用工程**；第一主体真实 POST 提交版本 2 且 201 暂缓消费，第二主体真实读取版本 2 并追加版本 3，之后旧 201 交付且旧 CAS 2 返回 409，最终 PostgreSQL 版本/审计断言通过，明确打印“真实迟到 201 专项通过”，PowerShell **“真实迟到 201 专项退出码：0”**。新建专用工程保留供复核。

**验收边界**：独立交互式专项操作的是本机可信 `adui_scada` OIDC Lab，而非前批另行运行的 `adui_scada_test` 数据库专项；真实 HTTP 201 已到达浏览器，由测试代码延迟消费原始 Response，**没有造成物理 TCP 断流**。浏览器直接调用正式同源工程 API，不通过 React/Vue Studio 真实保存按钮，因此**不证明 Studio UI/共享 Session 接收真实迟到 201 的完整端到端安全性**。E2E 中被刻意触发的健康检查 503/ERROR 是测试负例，实际质量链以最终退出码 0 为准。

**Git 证据边界**：本次两段日志都没有 `git rev-parse HEAD`，无法把 Windows 通过结果精确归属到 PR #71 的某个 Git SHA。GitHub 核对在补录前 PR HEAD 为 `e2f2133d1db25a054591e3b5fa9a243a0f4cc8ba`，其较此前候选 `74297e3` 多出维护者的一次**仅两份测试脚本格式化**提交；日志通过的 `vp check` 与之相符但不能证明该 SHA。当前新增验收文档提交**尚未经 Windows 重新运行** `vp check`、`docs:check`、`ready`。PR #71 仍须保持 Draft，指派 `@adui-dev`，未经新一轮明确合并授权不得合并。

## 第三十四批第十七小批 · 真实 Studio UI 迟到 201 候选验收

新测试仅操作本轮两个随机 `b34-oidc-cas-<UUID>` 专用空白工程；真实提交由 React/Vue Studio UI 的“保存至服务端”发起，第二 Keycloak 主体通过独立浏览器正式 BFF API 追加第三版。两个浏览器同租户不同已预绑定本地主体，严格本机可信 HTTPS 和 `adui_scada` Lab；项目授权仅来自已审核的 `grantSecondSubject`，不会自动清理已有业务工程或用户。所有测试工程写请求默认由浏览器拒绝，只放行单次严格匹配的专用工程版本追加。

本批目标：`pnpm run test:oidc:dual:studio:config` 新增 **9 项**离线保护；原 `pnpm run test:oidc:dual:config` 仍为 16 项；完整 `pnpm run ready` 的既有 Vitest **567** 项及 NestJS E2E **49** 项不应因测试工具修改而改变（仅为参考，不能代替实测）。静态语法检查不代表 Node 测试通过。独立真实浏览器专项 `pnpm run test:oidc:dual:studio:late` 必须手工在本机可信 Keycloak/HTTPS/PostgreSQL Lab 执行，目标 React 与 Vue 都完成真实 201 延迟、远端 3、可见性 CAS 失效、无额外 POST 和三版审计，命令退出码须为 0。

**待验证/风险**：当前没有 Windows `vp check`、`docs:check`、完整 `ready` 或真实 Lab 的通过日志。正式 Studio UI 对保存中的历史载入、JSON 导入、草稿恢复存在互斥保护；本专项仅在互斥阻止切换后，核对旧响应交付和可见性水位变化的状态安全，不模拟通过私有状态强行切换工程，也不模拟 TCP 断流。保存后的首版 CAS 2 可能短暂显示在 UI，必须由实际只读复核清除后才能阻止下一次旧水位提交。失败时不得关闭登录/CSRF/TLS/工程权限，或放行未知工程写入，也不能复制 Cookie、Token、私钥、用户身份和 SQL 内部信息。

## 第十七小批 · Windows 首轮真实浏览器失败与阶段诊断

维护者提供的首轮 Windows 日志确认：`pnpm run test:oidc:dual:studio:config` **9/9**；`vp check` **335 个文件格式正确、190 个受检文件零警告/Lint/类型错误**；`docs:check` **86 个 Markdown**；完整 `pnpm run ready` 最终退出码 **0**，包括 Vitest **567/567**、SSE **8/8**、SSE 故障代理 **4/4**、OIDC 工程浏览器离线 **33/33**、双主体离线 **16/16**、NestJS HTTP E2E **49/49** 和 React/Vue/NestJS 构建。

但单独的 `pnpm run test:oidc:dual:studio:late` **退出码 1**。真实 Keycloak 双主体登录、两个随机专用工程创建/授权/首版读取、React Studio 确认载入及真实版本 2 的 201 到达并挂起均已输出。之后只有通用“真实 Studio 迟到保存未达到受控状态”，尚不能确认失败来自第二主体读取/追加、旧响应释放、UI 消费成功、可见性事件、CAS 复核或后续过期保存断言。不得将离线安全测试与 `ready` 通过误写成真实浏览器通过。

候选诊断修正：`scripts/test-oidc-studio-real-late.mjs` 的每个关键等待已分配独立固定阶段；超时只返回页面请求阶段、受控计数、忙碌/禁用、CAS/摘要状态、错误提示和可见性等安全字段；第二主体读 2/写 3 与释放旧 201 也有阶段日志。未知异常、工程 ID、身份、Cookie、Token、URL、响应正文和堆栈继续脱敏。**诊断修正尚未由维护者 Windows 复验**，需要重新执行离线 9 项、`vp check`、`docs:check`、完整 `ready`，再单独运行真实双框架专项。前次日志未包含 `git rev-parse HEAD`，不可将其绑定到 PR #72 当前 HEAD。

## 第十七小批 · 第二轮 Windows 真实窗口可见性失败及修复候选

真实 `pnpm run test:oidc:dual:studio:late` 第二轮 **退出码 1**：两位真实 Keycloak 测试主体、两个新建专用工程准备正常；React Studio 原始 201 已到并挂起，第二主体实际读到修订 2、POST 以 HTTP **201** 将真实数据库推进修订 3，随后 React 消费原始 201 并显示旧 CAS 基线 2。浏览器在执行 `Page.bringToFront` 后仍然报告 `phase=released`、`writeAttempts=1`、`rejectedWrites=0`、`busy=false`、`baselineRevision=2`、`savedSecondVersion=true`、**`visible=false`**。故本次尚未触发真实可见性 GET 水位复核，也未执行 Vue。

候选最小修复只涉及测试脚本中的第二主体隔离浏览器窗口：使用有官方定义的 CDP `Browser.getWindowForTarget` / `Browser.setWindowBounds`，在第二主体操作前切为正常窗口、操作完成后最小化，再激活第一主体标签。原 `document.visibilityState === "visible"` **原样保持为严格阻断条件**，不得通过覆盖属性或伪造可见事件绕过；所有真实 CAS、工程白名单、CSRF、草稿和三版审计断言保留。离线安全测试从 9 项增加至目标 **11 项**，**本补丁后的 Node、`vp check`、`docs:check`、`ready`、真实 Lab 尚未执行**。用户日志未包括本地 Git SHA，不能把上轮结果绑定到最新补丁。

## 第十七小批 · 第三轮 Windows 真实本地数据失败与分类补丁

用户第三轮 Windows 真实 `test:oidc:dual:studio:late` 日志：两个隔离 Keycloak 会话、新建随机测试工程、React 真实 201 保存、第二主体真实版本 2 读取、HTTP 201 追加修订号 3、第一主体旧 201 交付全部成功；测试随后确认“Studio 页面已可见，触发服务端 CAS 只读复核”。之后以“真实 Studio 迟到保存的本地数据发生变化”失败，**专项退出码 1**。按本版本测试脚本的最后执行顺序，旧 CAS 只读复核和再次保存拒绝的前置校验已完成；但具体是哪种本地数据发生变化、何时发生，原日志无法区分。此次未达到最终 PostgreSQL 三版审计和 Vue 全流程，绝不可记录为全部通过。

修复候选只改测试断言的**可定位性**：分类 SVG 画布、自动保存状态、IndexedDB 草稿数目和原始草稿记录 SHA-256 是否变化，五个业务阶段逐一运行原本的强制不变断言；失败只输出固定阶段及布尔结果，不泄漏画布/草稿/摘要正文。新增两项离线安全用例，目标由 11 项增至 **13/13**。目前只对纯诊断函数运行过隔离 V8 模拟，五种输入与预期匹配；**没有最新补丁的 Node 13/13、`vp check`、`docs:check`、`ready`、真实浏览器成功日志**。原先的 Windows `ready` 退出码 0 属于更早候选，不能套用到现版本。第三轮用户日志没有本地 `git rev-parse HEAD`。

## 第十七小批 · 第四轮 Windows SVG 差异分类与视口网格候选修复

维护者第四轮 `pnpm run test:oidc:dual:studio:late` 输出：真实 Keycloak 双主体与新建测试工程准备成功，React Studio 真实 201 到达后挂起，第二主体真实读取修订 2 并通过 HTTP 201 推进至 3，第一主体消费旧 201，页面真实恢复为 `visible` 并触发 CAS 只读复核。随后在**“CAS 只读复核后”**的严格本地比较报告 `{"canvasChanged":true,"autoSaveChanged":false,"draftCountChanged":false,"draftHashChanged":false}`，**专项退出码 1**。未执行 PostgreSQL 最终三版审计与 Vue 流程。不能把前面的真实 CAS 步骤成功扩大为整体联合验收通过。

原因分析：两端实际 SVG 页面都包含由 `visibleRect` 控制的网格矩形，旧测试比较整个 `.studio-svg.innerHTML`；在窗口恢复可见或尺寸变化后可能发生不属于工程数据的网格变更，形成假阳性。这一解释与观察相符，**但没有本次 DOM diff 证据证明变更仅来自网格**。候选只在真实 Studio 联合专项中克隆 SVG 并移除单个直系 `fill="url(#scada-studio-grid)"` 网格元素后比较所有剩余 SVG 子节点。原草稿 SHA-256、草稿数、自动保存、真实 CAS 单次 POST 与审计断言不变；业务 SVG 渲染图元变化继续严格失败。

新增 3 项离线安全测试，目标从 13 提升为 **16/16**。从仓库源码提取的纯页面快照函数在隔离 V8 Mock 下覆盖网格变化、图元变化和重复网格拒绝路径，**非仓库 Node、浏览器、PostgreSQL 或完整质量链成功证据**。当前新补丁 `pnpm run test:oidc:dual:studio:config`、`vp check`、`pnpm run docs:check`、`pnpm run ready` 及真实 `pnpm run test:oidc:dual:studio:late` 均待 Windows 实测。用户第四轮日志未打印本地 Git SHA，不能绑定 PR 当前 HEAD。

## 2026-11-17 · 第三十四批第十七小批 Windows 最终验收结案

维护者 Windows PowerShell 已分别运行离线质量链与隔离 Lab 真实浏览器专项，均已提供明确执行输出：

- `pnpm run test:oidc:dual:studio:config`：**16/16 通过**（本批最终新增 3 项 SVG 视口网格回归在内），失败 0；完整 `ready` 内再次执行 **16/16 通过**。
- `vp check`：**335** 个文件格式正确，**190** 个受检文件零警告、零 Lint / TypeScript 错误。
- `pnpm run docs:check`：**86** 份 Markdown 通过。
- 完整 `pnpm run ready`：**退出码 0**。依赖、配置、环境与中文文案门禁、Prisma Client 7.10.1 生成、Core 构建、React/Vue/Server 类型检查、Vitest **49 文件 / 567 项全通过**（Studio 共享 Session **31/31**）、SSE 客户端 **8/8**、TCP 故障代理 **4/4**、OIDC 工程浏览器安全离线 **33/33**、双主体 CAS 离线 **16/16**、本批 Studio 离线 **16/16**、ACL 撤销安全离线 **8/8**、NestJS HTTP E2E **6 文件 / 49 项全通过**，以及 React/Vue 与 NestJS 构建均执行至结尾。HTTP E2E 中预设的 401/404/503 负向响应与健康检查错误日志是受控测试，不代表整体命令失败。
- 独立交互式 `pnpm run test:oidc:dual:studio:late`：维护者 PowerShell 明确输出 **“真实 Studio 专项退出码：0”**。两位不同、同租户且已预绑定的 Keycloak 主体进入独立隔离浏览器，创建**两个新的随机专用空白工程**。React 和 Vue 分别通过真实 Studio UI 建立首版 CAS、真实 POST 写入修订 2；原 HTTP 201 到达浏览器后暂缓交付，第二主体真实读取修订 2 并以 HTTP 201 追加至 3；第一主体随后消费旧 201，真实页面恢复可见并完成服务器水位只读复核，旧 CAS 撤销，受控拒绝额外版本写入。两端均打印“真实 UI 迟到 201、CAS 复核失效、草稿保护与三版审计检查完成”，最终确认每个工程仅存在 1/2/3 三版，SVG 组态内容、IndexedDB 草稿与自动保存状态不被改写。测试工程按设计保留。

**证据与边界**：前四轮在真实浏览器中的测试夹具阶段错误、窗口可见性错误及非持久化 SVG 网格快照误报，最终候选未再阻断 Windows 双框架专项；但此前具体 DOM 差异没有独立抓取，不能断言第四轮变化只由网格引起。当前“画布内容未改变”依据的是排除单个视口网格的**工程内容快照**，仍严格比较其余 SVG 子节点、草稿整记录哈希和 CAS/审计。HTTP 201 延迟属于浏览器端在真实响应到达后的消费过程，**不是物理 TCP 断流**，也不是现场工业设备安全验证。真实 Lab 在受控本机 `adui_scada` 执行，此次**没有另行运行** `adui_scada_test` 32/32 或全新 Prisma 迁移。

**SHA 限制**：两段 Windows 日志没有本地 `git rev-parse HEAD`，不能精确绑定通过结果到 Git SHA；GitHub 补录前 PR #72 HEAD 为 `a69cf0c456ae39e157b015b366d00424941df155`，相较上次候选 `c681feba` 多出涉及两份测试脚本的一次提交。**本次新增验收和结案文档提交本身尚未经 Windows 再次运行** `vp check`、`docs:check` 或 `ready`。PR #72 继续 Draft，Assignee `@adui-dev`；未经维护者新的明确授权不合并。

## 第三十四批第十八小批 · 409 只读冲突恢复候选验收

新增的 `StudioServerProjectSession.previewLatestVersion` 只读读取身份、首版水位、快照及再次确认水位；每个 await 后验证上下文代次，拒绝并发修改、水位与快照不匹配和过期请求；当前 401/403/404 继续使旧权限缓存失效，503/network 继续保留合法 CAS。**只有后续真实人工确认载入**才允许重新建立 CAS。React/Vue 的恢复按钮仅在本工程发生 409 后显示，不允许预览行为更新画布和 IndexedDB；读完快照再次读取历史列表第一页并核验最新修订号，避免预览被后续变更悄悄覆盖。

新增测试目标：共享 CAS Session 由 **31 增至 37** 项，Vitest 全量由上一轮 **567 增至 573** 项；`test:projects:oidc:config` 由 **33 增至 35** 项。真正的 `test:projects:oidc:save:browser` 使用两端隔离 Chrome/Edge + Keycloak/BFF 会话、合成 409 后只读核验真实版本，必须保持浏览器非 GET 工程写入拦截及原本 401/503 回归；不涉及新增数据库写入或 Lab ACL 变更，也不等于另一场真实 PostgreSQL 并发 409。

**当前所有新增数字均为预期，不是实测通过记录。** 需要在 Windows 实际执行 `pnpm run test:projects:oidc:config`、`vp check`、`pnpm run docs:check`、完整 `pnpm run ready`，再在受控本机可信 OIDC HTTPS 环境独立执行 `pnpm run test:projects:oidc:save:browser`，分别核对 React/Vue 409 预览、仅一次被拦截 POST、真实 GET 与本地草稿保持不变，并记录每条命令退出码及 `git rev-parse HEAD`。不得从旧 PR #72 的成功日志推断本批通过。

## 第三十四批第十九小批 · 确认后再复核最新水位的验收要求

本批针对既有 `readVersion → window.confirm → loadDocument` 的时间差增加共享 `revalidateConfirmedLoad`，要求**用户确认后才发起**登录身份与服务端水位只读核验，核验全部成功且编辑工程上下文不变时才能暂停自动保存并替换画布。当前工程历史“载入”及授权工程“打开”在 React/Vue 中采用相同顺序，不自动覆盖草稿、重试写入或变更 CAS 语义。旧历史版本仍不能作为最新 CAS 基线；权限撤销必须阻断误创建；网络 503 保留原基线；延迟旧权限拒绝不能污染新会话。

新测试计划：共享 Session **8 项新增**，目标 **45/45**；全量 Vitest 目标 **581/581**，浏览器离线新增 2 项，目标 `test:projects:oidc:config` **37/37**。真实 `test:projects:oidc:save:browser` 在 React/Vue 原“取消载入、模拟水位冲突、确认载入”之间增加**确认后才合成远端 HEAD 漂移**的负向检查：必须先出现一次确认，再得到受控冲突，保持画布、草稿和自动保存，CAS 不被错误建立。原 409 保存模拟的最新版本只读预览完成后，还需真正点版本列表“载入”并确认；再次真实只读 GET 成功后，CAS 基线正确恢复，自动保存暂停，IndexedDB 草稿及 Lab 工程未写入，401/503 场景继续安全通过。

安全边界：浏览器模拟的确认后水位漂移及版本 POST 409/401/503 属于本机隔离 Profile 的合成拒绝/GET 替换，不是再次执行真实 PostgreSQL 并发写入；真实 GET 仍走受保护的 HTTPS BFF，浏览器隔离层截断所有工程 POST。单次确认后 GET 不保证数据库锁或原子一致性，服务端保存时继续原 CAS。**候选尚未实际运行 Windows Node/Vitest/类型检查、`vp check`、`docs:check`、完整 `ready` 或本机 Keycloak 浏览器专项**，不能使用上一小批的成功日志作为新改动的验收结果。需记录本机 HEAD SHA 与命令退出码。

## 第三十四批第二十小批 · 真实多标签页 OIDC 会话与 CAS 候选验收

新增 scripts/test-oidc-real-multitab.mjs 与 scripts/test-oidc-real-multitab.cases.mjs。离线用例目标 **9/9**，根 ready 新增 test:projects:oidc:multitab:config；真实浏览器命令 test:projects:oidc:multitab:browser 不纳入 ready，必须显式确认本机隔离数据库并手工运行。

真实专项使用一个临时浏览器 Profile 内的 React 写入/跟随、Vue 写入/跟随四个标签页。单用户登录后通过正式 BFF 创建唯一随机专用工程；React 与 Vue 写入端分别真实提交版本 2 和 3，两个跟随端分别切回前台验证 visibilitychange 后的真实身份/水位 GET、旧 CAS 清除、真实保存按钮拒绝旧基线且零工程 POST。最后通过真实 CSRF /api/v1/auth/logout 注销共享 Cookie 会话，两个跟随端重新可见时分别验证 401、服务端缓存失效及本地数据保持。

当前分支为 feature/v0.3-b34-multitab-oidc-session，基线 main@8cd2223853e7e5dc05695b8ab1226911ec7bd734。**当前仅有代码与文档候选，没有 Windows Node、vp check、docs:check、完整 ready 或真实 Chrome/Keycloak/PostgreSQL 浏览器执行记录。** 目标数量不能作为通过结果；验收时必须提供 git rev-parse HEAD、各命令输出及退出码。专用工程会按设计保留；不触碰其他工程、既有 ACL、身份映射、数据库迁移或工业设备；新工程仅由现有创建 API 按既定流程创建创建者默认权限，不手工增加其他主体授权。

## 2026-11-18 · 第二十小批首次空白标签页可见性探针缺陷修复候选

维护者提供的质量链日志已确认独立多标签页离线 9/9、`vp check` 337 格式文件 / 192 受检零错误、`docs:check` 86 Markdown、Vitest 581/581、NestJS HTTP E2E 49/49；日志末尾截至 NestJS Prisma Client 生成，缺少完整 `ready` 的最终退出码，也没有真实 `test:projects:oidc:multitab:browser` 命令及退出码。截图中五个标签页均显示 `about:blank`，具体浏览器专项结束状态尚不能由日志独立确认。

静态复核发现测试脚本在首次导航之前只注册 `Page.addScriptToEvaluateOnNewDocument`，但立即调用真实 `Page.bringToFront` 并要求可见性计数递增，存在当前空白文档尚未注册监听器而超时的问题。协作容器真实 Chromium 对照验证：旧空白文档 `probe=null`，额外调用一次 `session.evaluate(installMultiTabVisibilityProbeInPage)` 后，切回标签页可记录 `visibleEvents=1`。协作容器独立初始化顺序测试 **1/1** 通过；两者不是仓库 Windows 全量测试。本次只增加当前文档初始化及离线执行顺序断言，不更改生产业务代码、真实 `visibilitychange` 语义、OIDC 认证、CSRF、CAS 或 Lab 安全限制。

当前 GitHub 修复候选尚未由维护者 Windows 执行新离线目标 10/10、`vp check`、完整 `ready` 或真实多标签页专项。以上旧质量链数据不能等同本次修复已验收；需记录当前本地 `git rev-parse HEAD` 与各命令退出码。

## 2026-11-18 · 第二十小批真实四标签页首次工程载入误报修复候选（E-046）

维护者本机已执行 `pnpm run test:projects:oidc:multitab:browser`：真实 Keycloak 登录完成，四个标签页均确认同一 BFF 主体；进入 React/Vue Studio 工程复核后，报“标签页恢复改变了本地画布”，**专项退出码 1**。这一输出不能证明 SVG 数据丢失，也不能说明远端版本推进、注销或四标签页最终一致性已通过。

经当前 PR #76 源码核对，`openStudioProject` 返回的只是 `readMultiTabSessionStateInPage` 的 CAS/身份 UI 状态摘要，`canvas` 和 `drafts` 均不存在；而 React/Vue 首次确认打开工程后，用该摘要与刚创建草稿、开启自动保存所得的完整快照调用 `requireSameCanvasAndDrafts`，必然报画布差异。草稿创建、自动保存开启本就属于初始化的预期状态变更。候选最小修复只删除**首次初始化阶段**这两处错误跨类型比较，以初始化完成后的 `inspectProtectedState` 作为后续保护基准，新增离线回归模拟真实初始化操作。远端 CAS 水位变化、服务端身份失效、人工恢复后的所有 SVG/草稿数量/整记录 SHA-256/自动保存以及零工程 POST 断言全部保留。

本次维护者提供的**修复前** Windows 质量记录：离线 10/10、`vp check` 337 格式文件/192 受检零告警、`docs:check` 86 份、单测 581/581、HTTP E2E 49/49；`ready` 最后显示 Prisma Client 生成，缺少最终退出码。当前候选离线目标 **11/11**，新 HEAD 的 `vp check`、`docs:check`、完整 `ready` 和真实 Keycloak 浏览器专项待维护者执行。只根据本次代码修正无法声称多标签页真实测试已通过。

## 2026-11-18 · 第三十四批第二十一小批：多标签页本地快照有效性门禁候选

从已合并 PR #76 的真实浏览器专项继续，检查到 `requireSameCanvasAndDrafts` 原比较使用可选链，前后快照都缺失 IndexedDB `drafts` 时，`undefined === undefined` 会误判为没有变化。自动保存前后都缺失时也存在类似误判。该问题属于**测试断言边界**，不是已经证实发生的生产数据丢失事故。

本批只修改 `scripts/test-oidc-real-multitab.mjs` 的比较前有效性判断及对应 Node 离线用例：要求 SVG 快照为字符串、草稿数量为至少 1 的安全整数、整记录摘要为 64 位十六进制 SHA-256、自动保存为明确布尔值；任何缺失或损坏均按原有脱敏中文错误拒绝，正常快照的逐项严格比较和全部真实 CAS/注销保护保留。离线目标从 11 项增加至 **13 项（候选，尚未执行）**。不修改 React/Vue 正式页面、OIDC、工程 API、数据库、工业设备权限，也不创建或删除 Lab 工程。

**验收边界**：当前仅为 GitHub 代码候选，尚未执行新 HEAD 的 Windows `test:projects:oidc:multitab:config`、`vp check`、`docs:check`、`ready` 或真实四标签页专项，不得沿用 PR #76 已通过的退出码；若依赖和业务代码均未变化，可优先执行离线与完整质量链，再评估是否重跑真实专项。

## 2026-11-18 · 第三十四批第二十一小批 Windows 结案与第二十二小批候选

维护者 Windows 对第二十一小批提交的日志显示：`test:projects:oidc:multitab:config` **13/13**、退出码 **0**；完整 `pnpm run ready` 退出码 **0**，其中 `vp check` **337** 个格式文件和 **192** 个受检文件零警告/错误、Vitest **581/581**、HTTP E2E **49/49**、`docs:check` **86** 个 Markdown、React/Vue/NestJS 构建完成。日志未单独包含本地 `git rev-parse HEAD`；本批未重跑真实四标签页专项。维护者已明确授权，PR #77 经 GitHub Squash 合并至 `main@1969ae47ac5da2a9c5b3cc5c36003642f35f245f`。这是已合并旧提交的 Windows 验收，不等于下一批新代码已通过。

第二十二小批只扩展 `scripts/test-oidc-real-multitab.mjs` 与离线安全用例：原注销 HTTP 204 后增加 React **写入页**自身同源 `/auth/me` HTTP 401 核验；两个跟随页的所有 CAS/草稿/零写入断言不变；最后真实激活 Vue **写入页**并验证 Vue Origin 的 HTTP 401。新增 Node 纯函数在 200/204/403/500、网络失败 0、缺值及跨 Origin 时必须拒绝。离线目标 **14/14**，仅为候选目标，尚未执行新 HEAD 的 Windows 专项、`vp check`、`docs:check`、`ready` 或真实 Chrome/Keycloak 四标签页浏览器测试；不得以 PR #77 的结果代替。真实测试仍会按已有显式确认仅创建随机测试工程并追加修订 2/3，工程按原惯例保留，不清理既有数据。

建议维护者复核当前本地 HEAD 后执行：

```powershell
git rev-parse HEAD
pnpm run test:projects:oidc:multitab:config
Write-Host "离线专项退出码：$LASTEXITCODE"
pnpm run ready
Write-Host "完整质量链退出码：$LASTEXITCODE"
```

完整质量链通过后，在已启动受控本机 OIDC HTTPS Lab 且确认会创建一份新的专用工程、注销当前隔离浏览器会话时，再单独执行 `pnpm run test:projects:oidc:multitab:browser` 并记录最终退出码。禁止在终端输入或记录 Keycloak 密码。以上不代表工业现场或生产验收。

## 2026-11-18 · 第三十四批第二十二小批结案与第二十三小批候选

维护者 Windows 第二十二小批日志显示：`test:projects:oidc:multitab:config` **14/14**、退出码 **0**；完整 `pnpm run ready` 退出码 **0**，其中 `vp check` 337 个格式文件 / 192 受检零告警，Vitest **581/581**、HTTP E2E **49/49**、`docs:check` **86** 份及 React/Vue/NestJS 构建均成功。另有本机真实 `test:projects:oidc:multitab:browser` 退出码 **0**，确认四标签页 BFF 身份 GET 401、两个跟随 Studio 页的 CAS/草稿保护及旧 CAS 零写入；上传日志未单独包含 `git rev-parse HEAD`，无法独立确认本机 SHA。用户明确授权后，PR #78 已经 GitHub Squash 合并至 `main@43a2236bec8b528e0d7e1763dba58a558ddfab0a`。

第二十三小批新增**两个写入页**真实 Studio 确认载入修订 3、只读草稿快照与页面工程写入阻断，最终让 React/Vue 写入/跟随四个 Studio 页均通过现有可见性恢复、BFF 401、CAS/远端水位失效、旧保存零 POST、SVG/草稿/自动保存不变的全套断言。新增 Node 离线用例，目标 **15/15**，并未更改正式 React/Vue、NestJS、Prisma 或工业接口。真实 Lab 专项仍创建且保留单份随机专用工程、真实追加 2/3、执行一次隔离会话注销，不涉及已有项目或 ACL。

协作容器只对新增辅助函数的**同逻辑独立 Node 模拟**运行 `node --check` 与契约断言，**2/2** 通过；这不是仓库源码的真实 Node 离线测试，更不是 Windows `ready`、CDP/Keycloak 集成或工业安全验收。新 HEAD 的 `vp check`、`docs:check`、完整 `ready` 和真实四 Studio 标签页专项均**尚未执行**，旧批次通过的日志不能当成新批验收证据。

Windows 建议先执行 `git rev-parse HEAD`，再执行 `pnpm run test:projects:oidc:multitab:config` 和 `pnpm run ready`，记录每条最终退出码；质量链通过后再在已确认的本机隔离 OIDC HTTPS Lab 执行 `pnpm run test:projects:oidc:multitab:browser`，用真实 Chrome/Edge 完成单次 Keycloak 手动登录，最终核对浏览器专项退出码。测试将创建并保留新专用工程且注销隔离会话，禁止终端输入密码或输出令牌。

## 2026-11-18 · 第三十四批第二十三小批验收及第二十四小批候选

维护者 Windows 提供的第二十三小批日志已确认 `test:projects:oidc:multitab:config` **15/15**、退出码 **0**；完整 `pnpm run ready` 退出码 **0**，其中 `vp check` **337** 个格式文件、**192** 个受检文件零警告/错误，Vitest **581/581**、NestJS HTTP E2E **49/49**、`docs:check` **86** 份 Markdown，以及 React/Vue/NestJS 类型检查和构建完成。真实 Keycloak 四个 Studio 标签页专项退出码 **0**：四页经真实可见性切换失效 CAS/授权缓存，收到 BFF 401，本地 SVG/IndexedDB 草稿/自动保存保持不变，旧 CAS 保存未产生工程写入。原日志没有本地 `git rev-parse HEAD`，未独立关联确切 SHA；PR #79 按维护者明确授权 Squash 合并到 `main@922a72d808658e81d80930436dfabae081b4f83c`。

第二十四小批仅扩展注销后尚未恢复可见的三个隐藏 Studio 标签页的保护检查：原 CAS 水位及未拒绝身份必须保留，后台操作不忙碌、写入计数为零；更重要的是在切回前台之前即重新取得完整 SVG 内容、IndexedDB 草稿数量及整记录 SHA-256、自动保存状态，并逐项比对注销前基线。缺失或发生变化必须失败。新增 2 项 Node 离线用例：一项覆盖非法隐藏页 CAS/水位/后台写入，一项通过真实测试辅助函数 Mock 验证先确认 hidden 再只读读取完整快照，并拒绝草稿哈希变化；**目标 17/17（仅候选目标）**；四个 Studio 页面注销后的已有真实 BFF 401、CAS/授权失效、零保存写入与快照断言均保留。

**当前尚未执行第二十四小批新 HEAD 的仓库 Node 离线测试、`vp check`、`docs:check`、完整 `pnpm run ready` 或真实 Chrome/Edge/Keycloak 四标签页专项**。协作环境无法通过公共网络获取此 GitHub 仓库以复跑完整测试；上批通过结果不可冒充新提交验收。新测试仍在已确认的本机隔离 Lab 中通过既有受控创建接口生成并保留一份随机测试工程，真实追加版本 2/3 并注销隔离会话，不碰已有工程和授权。

Windows 下一轮应先 `git rev-parse HEAD` 确认当前 PR 提交，再运行 `pnpm run test:projects:oidc:multitab:config` 和 `pnpm run ready`，记录各自最终退出码；质量链均通过且已确认本机隔离 OIDC HTTPS Lab 后，手动执行 `pnpm run test:projects:oidc:multitab:browser` 并检查最终退出码。禁止把 Keycloak 口令输入终端、复用生产数据或输出敏感令牌。

## 2026-11-18 · 第三十四批第二十四小批 Windows 结案及第二十五小批候选

维护者提供的第二十四小批 Windows 日志：`pnpm run test:projects:oidc:multitab:config` **17/17**、退出码 **0**；完整 `pnpm run ready` **退出码 0**，其中 `vp check` **337** 格式文件和 **192** 个受检文件零警告/错误，Vitest **581/581**、NestJS HTTP E2E **49/49**、`docs:check` **86** 份，React/Vue/NestJS 类型检查和构建完成。真实 `pnpm run test:projects:oidc:multitab:browser` **退出码 0**，三个隐藏 Studio 页恢复前的 CAS、SVG、IndexedDB 草稿、自动保存和零写入安全断言通过，四页恢复后同源身份 HTTP 401 及旧 CAS 零工程写入通过。日志无独立 `git rev-parse HEAD`；经核对，PR #80 后续只多一处测试断言排版提交，并已在用户明确授权后 Squash 合并到 `main@2559d6ff7375cac22ad9741d98e121408269e3ad`。不得将第二十四小批结果等同于下一批的新 HEAD 验收。

第二十五小批只增强测试脚本中**注销后受保护工程只读 API 的真实 HTTP 拒绝验证**：React 与 Vue 两个 HTTPS Origin 的工程列表 `GET /api/v1/projects?limit=10` 和本轮随机专用工程历史版本 `GET /api/v1/projects/{id}/versions/3` 均必须返回 **401**。只读探针拒绝任意其他工程 ID/跨 Origin，且不读取返回正文。新增两项 Node 离线回归（同源/只读路径白名单与异常 HTTP/网络拒绝），**目标 19/19，仅为候选数量**。不改变正式 UI、共享 API Client、NestJS、Prisma、数据库或工业权限，也不削弱原四标签页、CAS/本地数据安全断言。

**新 HEAD 的 Windows `test:projects:oidc:multitab:config`、`vp check`、`docs:check`、完整 `pnpm run ready` 和真实 Keycloak 四标签页专项均尚未执行。** 必须记录真实退出码与本地 `git rev-parse HEAD`。真实专项仍需显式确认本机隔离 Lab，会创建并保留一份随机测试工程、追加版本 2/3 并注销隔离会话；禁止输入终端密码、输出 Cookie/Token、触碰既有工程或生产数据库。

## 2026-11-18 · 第三十四批第二十五小批验收结案与第二十六小批候选

维护者提交的第二十五小批 Windows 日志：`pnpm run test:projects:oidc:multitab:config` **19/19**，退出码 **0**；完整 `pnpm run ready` **退出码 0**，其中 `vp check` 337 个格式文件、192 个受检文件零警告/Lint/类型错误，Vitest **581/581**，HTTP E2E **49/49**，`docs:check` **86** 份，React/Vue/NestJS 类型检查与构建均成功。真实 `pnpm run test:projects:oidc:multitab:browser` **退出码 0**：四个 Studio 页 CAS/身份/本地数据保护及零过期工程写入保持，两个 HTTPS Origin 的工程列表和指定修订版本 GET 真实返回 401。维护者日志未提供独立的 `git rev-parse HEAD`；GitHub 核对 PR #81 最新提交仅包含测试排版调整，无断言语义变化。维护者明确授权后已 Squash 合并为 `main@21085c1ebde325c8420e7f31e75294e030d8cd0a`。

第二十六小批经真实 NestJS Controller 确认工程共有四条受保护 GET 路由。仅对原脚本已存在的双 Origin 注销后探针补充工程详情 `GET /:id` 和历史版本列表 `GET /:id/versions?limit=10`，连同已覆盖的列表与指定版本，要求**四条全部真实返回 HTTP 401**。严格同源只读、随机专用工程 ID、无响应正文与零额外工程写入，原四 Studio 页恢复及 SVG/IndexedDB/自动保存断言不变。现有 19 项离线用例中两项按四路由调整，额外新增一项逐路径失败回归；**新目标 20/20（尚未执行）**。

**第二十六小批新 HEAD 的 Windows `test:projects:oidc:multitab:config`、`vp check`、`docs:check`、完整 `pnpm run ready` 和真实 Keycloak 四标签页专项尚未执行。** 旧 PR #81 退出码不得视为本批结果。建议在 Windows 先执行 `git rev-parse HEAD` 记录测试对应 SHA，再按顺序执行上述离线专项与完整质量链；全部真实退出码为 0 后，再在显式确认的本机 OIDC HTTPS Lab 运行 `pnpm run test:projects:oidc:multitab:browser`。交互式测试仍创建并保留随机专用工程、追加修订 2/3、注销当前隔离会话，禁止输入终端密码、输出真实令牌或操作生产工程。

## 2026-11-18 · 第三十四批第二十六小批结案及第二十七小批候选

维护者 Windows 已提交第二十六小批日志：`test:projects:oidc:multitab:config` **20/20**、退出码 **0**；完整 `pnpm run ready` **退出码 0**，其中 `vp check` **337** 个格式文件 / **192** 受检文件零警告，Vitest **581/581**、NestJS HTTP E2E **49/49**、`docs:check` **86** 份且 React/Vue/NestJS 类型检查与构建成功。真实 `pnpm run test:projects:oidc:multitab:browser` **退出码 0**，React/Vue 双 Origin 四条工程只读 GET 实际返回 BFF 401，四 Studio 标签页 CAS/授权失效和本地 SVG/IndexedDB/自动保存/零写入保护均通过。日志未单独包含本地 `git rev-parse HEAD`；GitHub 对 PR #82 附加提交的 diff 确认为一处测试断言排版。用户明确授权后 PR #82 经 Squash 合并至 `main@9fd3b863af8c2af7518d1f8a2e256c85e3bc08ab`。

第二十七小批针对 NestJS Session Guard 在 Controller 执行前拒绝 401/403 的响应缓存策略，仅在该 Guard HTTP 路径提前设置 `Cache-Control: no-store` 和 `Pragma: no-cache`，不修改任何权限分支或写入。新增两项 Guard 单测，原 Vitest **581 项**基础上目标 **583 项**；真实 OIDC 根模块 E2E 在已有两项匿名 401 用例增加响应头检查，**E2E 数量仍为 49 项**。这些数字为待执行目标，尚非运行结果。

**新 HEAD 尚未执行** Windows `vp check`、`pnpm run test:unit`、`pnpm run test:e2e:server`、`docs:check`、完整 `pnpm run ready` 或真实 Keycloak OIDC Lab 回归。需先核对 `git rev-parse HEAD`，再执行完整 `ready` 记录最终退出码；此批不改浏览器前端，如需复验真实多标签页，现有 `test:projects:oidc:multitab:browser` 仍涉及新建并保留一份专用工程及注销隔离会话，必须继续使用显式本机 Lab 确认。不得以此前 PR #82 的结果代替本批验证，也不得声称生产现场或工业设备安全认证。

## 2026-11-18 · 第三十四批第二十七小批 Windows 首轮失败与 E-047 修复候选

维护者 Windows 在 PR #83 原候选上执行 `vp check`：**337** 个格式文件正确、**192** 个受检文件零警告/Lint/类型错误；`pnpm run test:unit`：**580/583**（49 个文件中 48 个通过，`scada-identity.spec.ts` 有 **3 项失败**）；`pnpm run test:e2e:server`：**49/49**；`pnpm run docs:check`：**86** 份 Markdown 通过；完整 `pnpm run ready` 在相同三项单测失败处中止，**退出码 1**。因此原 HEAD **未通过完整质量链**，不能因 49/49 E2E 成功就标记验收通过。日志未提供本地 `git rev-parse HEAD` 结果，不擅自关联具体 SHA。

三项失败具有同一代码根因：`ScadaSessionGuard` 新增 `context.switchToHttp().getResponse().setHeader()` 以在早期 401/403 阻止缓存，但 `apps/server/src/auth/scada-identity.spec.ts` 的共用 `context()` Mock 尚未实现 `getResponse`，实际抛出 `TypeError: http.getResponse is not a function`，导致原 Unauthorized/成功/审计断言未进入目标流程。修复候选仅补充此 Mock 的 `setHeader()` 及响应头记录，并在原失败场景加入对 `no-store` / `no-cache` 的正向断言；正式 Guard、授权逻辑和原 583 项测试数量不变。

**修复后的新 HEAD 尚未运行 Windows 复验**。优先在候选分支执行 `pnpm --filter @adui/scada-server exec vp test run src/auth/scada-identity.spec.ts` 或按现有 `pnpm run test:unit` 做全量回归；应获得 **583/583** 后再执行 `vp check`、`pnpm run docs:check`、完整 `pnpm run ready` 并核对最终退出码。此次测试 Mock 修复不要求创建新的 Keycloak 测试工程，不影响 React/Vue 业务页面或工业设备读写；真实浏览器如需再次复核，仍须遵守隔离 Lab 的明确确认限制。参见 E-047。

## 2026-11-18 · 第三十四批第二十七小批结案与第二十八小批候选

维护者 Windows 在 PR #83 的 E-047 Mock 修复后提供了实际 `pnpm run test:unit`：**49/49 文件、583/583 用例通过，退出码 0**；完整 `pnpm run ready` **退出码 0**，包含 `vp check` **337** 个格式文件、**192** 个受检文件零警告/Lint/类型错误，SSE **8/8**、故障代理 **4/4**、OIDC 多标签离线 **20/20**、NestJS HTTP E2E **49/49**、`docs:check` **86** 份、React/Vue/NestJS 类型检查及构建成功。由此 E-047 历史 580/583、`ready` 退出码 1 已关闭。维护者日志未提供本地 `git rev-parse HEAD`，仅能按已核查的后续 GitHub 提交记录判断差异；PR #83 按明确授权 Squash 合并到 `main@650b084f770bb92241b3b93a02689160b7b8bc41`。

第二十八小批只扩充 `apps/server/test/oidc-module-bootstrap.e2e-spec.ts` 的真实 OIDC 根模块 HTTP 403 路径。分别模拟可信来源但缺少 CSRF 请求头，以及有正确测试 CSRF 值但不可信来源，均要求 `POST /api/v1/auth/logout` 返回 403 JSON、`Cache-Control: no-store`、`Pragma: no-cache`、无 `Set-Cookie` 清除、无重定向。真实 Guard 被调用但 Prisma 是空 Mock，不可接触真实会话、真实数据库或 Keycloak。原 49 项 HTTP E2E 目标扩展为 **51/51**；Vitest 单元测试维持 **583/583**（均仅为待测目标）。

**第二十八小批的新 HEAD 尚未运行** Windows `vp check`、`pnpm run test:e2e:server`、`pnpm run test:unit`、`pnpm run docs:check` 或完整 `pnpm run ready`。上批 583/583、49/49 和 `ready` 0 是**已合并旧代码**的真实结果，不能用来声明新提交通过。维护者应先记录 `git rev-parse HEAD`，再执行 HTTP E2E（目标 51/51）和完整 `ready`（最终退出码必须 0）。此批不需要额外启动真实 Keycloak、创建测试工程或执行数据库写操作。

## 2026-11-18 · PR #84 已验收合并与 PR #75 冲突修复候选

维护者 Windows 在 PR #84 新增的真实 OIDC 根模块 403 禁缓存 E2E 后执行 `pnpm run test:e2e:server` **6/6 文件、51/51 用例、退出码 0**；完整 `pnpm run ready` **退出码 0**，含 `vp check` **337** 格式文件 / **192** 受检零警告错误、Vitest **583/583**、HTTP E2E **51/51**、文档 **86** 份与 React/Vue/NestJS 构建。PR #84 按用户明确授权 Squash 合并至 `main@fd2a600b45f4c2c7400984932b69c46da18ab028`；用户日志未提供本地 `git rev-parse HEAD`。

审查发现此前遗留的 PR #75 仍 Open / Draft，基于老的 `main@8cd2223853e7e5dc05695b8ab1226911ec7bd734`，与当前主线文档/`package.json` 冲突；它新增的**同一 Origin 双标签 CAS** 与后来已合并的四页注销专项并不相同，不能直接关闭丢弃。原 PR #75 文档中使用的 E-045/E-046/E-047 错误编号与现主线发生冲突，冲突解决仅保留主线的这些复盘，旧分支局部错误整理入新的 E-048。原分支 18 项离线用例**从无 Windows 实测结果**，不视为通过。

按当前 `main` 构造双父提交的 Git 合流，保留旧 PR #75 全部历史并保留主线所有后续安全代码和文档；在新脚本内修正两处 CDP 页面函数对 Node 作用域 `PROJECT_PATTERN` 的非法引用，新增 1 项序列化边界回归，离线安全目标 **19/19**；根 `package.json` 仅添加两个专项命令且仅将**离线**配置专项加入现有 `ready`。新分支源码尚未运行本地 Node、Windows `vp check`、`docs:check`、完整 `ready` 或真实 Keycloak/双 Origin/数据库浏览器专项；**不能将 PR #84 的成功日志迁移到 PR #75**。待真实日志与 `$LASTEXITCODE` 完成之后，再请求新一轮合并授权。

## 2026-11-18 · 第三十五批第一小批静态发布预检待验收

第三十四批遗留 PR #75 已在 Windows 实测：双标签离线 19/19、完整 ready 退出码 0、真实 React/Vue 同源双标签 Chrome + Keycloak + PostgreSQL CAS 专项退出码 0；单元测试 583/583、HTTP E2E 51/51、vp check 339 格式文件及 194 受检零告警，docs:check 86 份。PR #75 在明确授权后 Squash 合并到 main@46dd07177bdd9528443f7fe621f1a48deac483a0。日志没有独立本地 HEAD，不将执行记录绑定到未核实的精确 SHA。

本小批新建 Core 静态预检 validateProjectReleasePreflight，新增 10 项 Vitest，目标全量 593/593（**尚未执行**）。预检只校验当前 SVG 能否消费工程图元、版本、绑定与规则，不创建发布版本，不操作远端数据库或现场设备。Windows 新 HEAD 的 vp check、typecheck、test:unit、docs:check 和完整 pnpm run ready **均待运行**，上一批成功不能代替此批结果。

## 2026-11-18 · PR #85 合并验收与第三十五批第二小批待测

维护者上传的 Windows 原始日志：PR #85 第一小批 Core 发布静态预检 `pnpm run test:unit` **50/50 文件、593/593 用例通过，退出码 0**；`vp check` **341** 格式文件、**196** 受检文件零警告错误、退出码 **0**；完整 `pnpm run ready` **退出码 0**，含 593/593 Vitest、51/51 NestJS HTTP E2E、docs:check 86 份、React/Vue/NestJS 类型检查与构建。用户日志未单独提供 `git rev-parse HEAD`；GitHub 最后一个 HEAD 仅对两份文档做尾部空行格式清理。经用户明确授权，PR #85 Squash 合并至 `main@b0bf3f683030d3e87e2f3a9b360294ff332cdbc7`。此结论不代表已经提供正式发布服务。

第三十五批第二小批仅对 React/Vue Studio 新增「发布预检」菜单，借助 Core 根据当前文档展示静态兼容性通过提示，或逐项显示错误路径与中文原因。结果从当前编辑器快照派生，工程切换/导入/修改后不保留旧报告；菜单没有写入动作。另在既有 `scripts/test-studio-browser.mjs` 添加 `--release-preflight` 双框架隔离浏览器专项、根 `test:release:preflight:browser` 命令。专项通过真实 JSON 导入/导出测试合法演示、不支持的图元/规则/已绑定 unknown Tag、恢复合法工程，保留原始数据且不发工程网络请求。

**新 HEAD 尚未运行 Windows** `vp check`、`typecheck:web`、`test:unit`（目标仍 593/593）、`test:browser`（双视口）、`test:release:preflight:browser`、`docs:check` 或完整 `ready`，不得借用 PR #85 质量链成功来声明本次 Vue/React UI 已通过。浏览器专项在默认 `ready` 之外，必须单独执行并记录退出码。本批不产生工程发布、数据库事务或工业设备写入。

## 2026-11-18 · PR #86 授权合并与第三十五批第三小批待验收

维护者提交的 Windows `pnpm run test:unit` 结果为 **593/593**，`vp check` 为 **341 格式文件 / 196 受检文件零告警**，完整 `pnpm run ready` **退出码 0**，含 HTTP E2E **51/51**、文档 **86 份**、React/Vue 与 NestJS 构建成功。GitHub PR #86 合并前 HEAD 为 `d4ef0b68d91658b60204587a22c63cf26e473f72`，获维护者本次明确授权 Squash 合并为 `main@a934a33ba2251880f934ff4f5e9937ff78711f5c`。日志**未提供本地 Git HEAD**，**未提供** `test:browser` 和 `test:release:preflight:browser` 的独立结果；这两项仍须补测。

第三十五批第三小批变更 `release-preflight.ts` 的 SVG 图元已消费属性白名单，新增三项反向/正向 Core 单测，预期单元测试目标为 **596/596**（仅预测，非实测）。请在 Windows 新分支 `feat/v0.3-b35-preflight-prop-compatibility` 核对 `git rev-parse HEAD` 并执行 `pnpm run test:unit`、`vp check`、`pnpm run docs:check`、`pnpm run ready`；在 React/Vue Web 本机服务启动后执行 `pnpm run test:browser` 和 `pnpm run test:release:preflight:browser`，逐项记录退出码。所有待验收项目均不得标记为通过。

## 2026-11-18 · PR #87 Windows 离线验收与 HTTPS 浏览器探测修复候选

维护者在 Windows 第三十五批第三小批执行的原始日志显示：`pnpm run test:unit` **50/50 文件、596/596 用例、退出码 0**；`vp check` **341 个格式文件、196 个受检文件零警告错误、退出码 0**；`pnpm run docs:check` **86 份 Markdown、退出码 0**；完整 `pnpm run ready` **退出码 0**，含 HTTP E2E **51/51**、React/Vue/NestJS 类型检查与构建通过。日志未给独立 `git rev-parse HEAD`，不能将结果绑定到本次后续新增的浏览器补丁提交。

维护者同时启动的两套 Vite Web 均为 HTTPS（React 15173、Vue 15174），但 `scripts/test-studio-browser.mjs` 原探测仍为 HTTP：`pnpm run test:browser` 和 `pnpm run test:release:preflight:browser` **均在 React 首页探测处退出码 1**，没有开始浏览器内容校验。确认是测试目标 URL 协议拼接错误，不是本轮已证明的前端业务缺陷。

修复候选将目标解析独立到 `scripts/studio-browser-targets.mjs`，读取既有 `SCADA_OIDC_DEV_HTTPS_ENABLED`，仅访问回环地址，HTTPS 禁止降级；通过严格 Node HTTPS 证书校验并显式读取 `NODE_EXTRA_CA_CERTS` 只读探测，不关闭 TLS。新增 `test:studio:browser:config` 并纳入 `ready`，有 **6 项** Node 离线用例。协作容器使用与 GitHub Blob SHA 相同的两个文件，`node --test` **6/6 通过**，另以临时本机自签 HTTPS 服务验证不可信证书拒绝、显式信任后通过；不代表真实 Windows 双框架专项通过。

**新 HEAD 仍待 Windows 实测**：`pnpm run test:studio:browser:config`、`vp check`、`pnpm run docs:check`、`pnpm run ready`、`pnpm run test:browser` 和 `pnpm run test:release:preflight:browser`；Chrome/Edge 必须信任本机 CA，不得使用忽略证书参数。新增配置测试不计入 596 项 Vitest，完整 `ready` 应包含独立 Node 6 项检查。

## 2026-11-18 · PR #87 合并与第三十五批第四小批服务端预检待测

维护者上传 Windows 原始记录证明 PR #87 的 `test:browser`：React/Vue × 两分辨率各 **19/19**，退出码 **0**；`test:release:preflight:browser` 双框架均通过，退出码 **0**；`test:unit` **596/596**，`vp check` **343 文件格式正确 / 198 受检零告警**，`docs:check` **86 Markdown**，完整 `ready` **退出码 0**，包括 HTTP E2E **51/51**、双框架/服务端构建。日志未附本地 `git rev-parse HEAD`。GitHub HEAD 经核对为 `c16595774798e213f2da4bfea4cfd718677cf3be`，维护者明确授权后 PR #87 Squash 合并至 `main@602540baa570dfca21bd56f71ec634bb0263312d`。

第三十五批第四小批引入只读 `GET /api/v1/projects/:projectId/versions/:revision/release-preflight`；只允许经 OIDC/BFF 认证且拥有 `version:read` 的用户读取与当前水位完全匹配的服务端历史快照兼容报告。使用同事务工程行共享锁、权限复核、历史快照 SHA-256/数据库字段检查与 Core 静态门禁。新加 **6** 项仓储 Vitest、**4** 项 NestJS Mock HTTP E2E。拟定目标 **602/602** 单测、**55/55** HTTP E2E、`vp check` 零警告、文档检查与完整 `ready` 退出码 **0**；目标不是实测结果。

需 Windows 在最新功能分支记录 `git rev-parse HEAD`，分别运行 `pnpm run test:unit`、`pnpm run test:e2e:server`、`vp check`、`pnpm run docs:check`、`pnpm run ready` 并保留各自退出码。现有真实 PostgreSQL `test:db` 未为新接口新增专用数据库场景；Mock HTTP E2E 不等于真实 OIDC + PostgreSQL 只读 HTTP 实测。此批不改 Prisma 迁移，不建立正式发布权限或数据写入。

## 2026-11-18 · PR #88 验收合并与第三十五批第五小批真实 PostgreSQL HTTP 发布预检候选

维护者上传的 Windows 原始日志已确认第四小批 `pnpm run test:unit` **602/602**、`pnpm run test:e2e:server` **55/55**、`vp check` **343 格式文件/198 受检零告警**、`docs:check` **86 份**、完整 `pnpm run ready` **退出码 0**，React/Vue 与 NestJS 构建成功；完整 `ready` 包括 Node 浏览器协议安全门禁。原始日志未包含独立本机 `git rev-parse HEAD`，因此不宣称这些结果已经严格绑定到 GitHub SHA。PR #88 的 GitHub HEAD `874ea667e5858e73eeb7363c005c104f2bc34fe5` 已核对，按维护者本轮明确授权 Squash 合并至 `main@058277f20088d20e0d3f6cd58ff553868cc92c48`。

第五小批只修改 **`apps/server/test/projects-cas-cookie-http.db-spec.ts`** 的隔离 PostgreSQL + NestJS Cookie HTTP 回归，并沿用该文件原有的 `SCADA_TEST_DATABASE_URL` 本机 `adui_scada_test` 白名单及 `withFixture` 随机租户清理。新增 **4 项**：两个会话的当前版本只读报告及匿名 401，真实修订水位推进后的旧版 409 与新版本兼容性错误，撤销第二主体 `version:read` ACL 后 404，以及**仅在本次随机测试租户**破坏历史快照数据库摘要后 500 且不产生新版本。成功/拒绝请求均对照真实 PostgreSQL 的 head、版本数量和审计数量；绝不访问既有租户工程、生产数据库或工业设备。被破坏的测试行在 `finally` 内随随机租户清理，不引入迁移。

**候选暂未实测**：新分支需要 Windows `git rev-parse HEAD`，分别执行 `vp check`、`pnpm run docs:check`、`pnpm run ready` 和独立 **`pnpm run test:db`**。现有 `ready` 不包含真实数据库专项；旧 `602/602`、`55/55` 为第四小批实测基线，不能视为当前新 HEAD 已验收。此批复用服务端内部测试可信主体签发，**不执行真实 Keycloak 授权码/JWKS 交互**；只证明隔离库真实 HTTP/Cookie/ACL/Prisma 路径，不代替真实 OIDC 浏览器验收与发布安全审查。

## 2026-11-18 · PR #89 新用例未使用会话参数的 Vite+ 修复待复测

维护者 Windows 执行 `vp check --fix` 报告 `apps/server/test/projects-cas-cookie-http.db-spec.ts:539`：`eslint(no-unused-vars)` 1 条警告及 `typescript(TS6133)` 1 条错误，都是新数据库发布预检用例未使用的 `sessionA` 解构；该次**格式化完成，但代码检查失败**。没有证据表明后续 `test:db` 或完整 `ready` 已运行。

已在 PR #89 同一功能分支最小删除该用例未使用的 `sessionA` 参数，保留 `tenantId`、`sessionB`、原 `subjectA` 主体标识、版本水位、静态兼容报告和审计断言。GitHub 回读源码的静态核对通过；**新的 Windows `vp check`、`docs:check`、`ready` 和隔离 PostgreSQL `test:db` 均待维护者执行**，未以代码修复冒充测试通过。详见 `docs/AI_MISTAKES.md` E-050。运行 `vp check --fix` 可能留下本地格式变动，更新远端分支前应先检查 `git status --short` 和 `git diff`，不得直接清理用户本地改动。

## 2026-11-18 · PR #89 授权合并与第三十五批第六小批真实 Keycloak 发布预检候选

第五小批 PR #89 的 Windows 原始证据：本机独立 `adui_scada_test` 的 4 项 Prisma 迁移最新、`pnpm run test:db` **4/4 文件、36/36 项，退出码 0**；`vp check` **343 格式文件、198 受检零告警**，`test:unit` **602/602**、HTTP E2E **55/55**、86 份 Markdown 文档检查、完整 `ready` **退出码 0**。测试负向分支故意破坏随机测试租户摘要时，NestJS 内部 ERROR 堆栈是预期受控 500 的服务端日志，不是对外响应泄漏，也不影响整套测试最终成功。用户日志未含本机 `git rev-parse HEAD`，不能把测试结果严格绑定到某 SHA。GitHub PR #89 合并前 HEAD 为 `8f09025a0a3b15e6e8ac0d134103a51a7606e284`，获维护者本轮明确授权 Squash 合并至 `main@9825a80badffa7863590b893a337c4c52e9e0d29`。

第六小批在该主线新分支增加 `scripts/test-oidc-release-preflight.mjs`、同名 `.cases.mjs` 与根命令。浏览器专项只复用已有可信 Keycloak 登录 / HTTPS 双 Origin，选取真实 `project:read` + `version:read` 的已保存工程，逐一 GET 读取与核对版本、摘要、200 报告、无缓存、400、409，检查 React/Vue 返回一致且工程 head 未变化。没有任何正式发布写入或工业设备请求；不创建、删除、更新工程/ACL，也不从浏览器读取 Cookie 或密钥。新离线用例共 **11 项**，独立 Node 命令已加入常规 `ready`；真实交互式浏览器专项必须另行执行。

**协作环境中已完成的验证仅限于**：从 GitHub 最新页面函数源码提取后在隔离 V8 直接执行的 11/11 安全契约用例，以及额外 8/8 正向/负向请求模拟；这不是 Windows Node `node --test`、Vite+、完整 `ready` 或真实 Keycloak 浏览器执行记录。**本分支这些 Windows 命令与真实 Keycloak 登录均待实测**，不得宣称已经通过。原先的 Vitest 602/602、NestJS HTTP E2E 55/55 与 test:db 36/36 只属于合并前验收基线。

## 2026-11-18 · PR #90 OIDC 发布预检测试对象展开 Lint 警告与修复候选

维护者在 Windows 执行 `vp check --fix` 时，`scripts/test-oidc-release-preflight.cases.mjs:190` 出现 **1 条** `typescript(no-misused-spread)` 警告、**0 错误**。原因是 Mock `Map` 中的响应正文存在数组/对象联合类型，测试将 `old.body` 未经非数组对象校验直接展开；格式化完成不能视为静态检查通过。

PR #90 功能分支已最小增加 `assert.ok(old?.body && !Array.isArray(old.body), "发布预检测试夹具正文必须为对象")` 后才展开原正文，保留所有四个负向断言。GitHub 回读已验证此断言存在。**新 HEAD 的 Windows `vp check`、`pnpm run test:release:preflight:oidc:config`、`pnpm run docs:check`、完整 `pnpm run ready` 及交互式真实 Keycloak 浏览器专项均待执行**；不得将修复前的检查或其他 V8 模拟结果记作 Windows 新 HEAD 通过。参见 `docs/AI_MISTAKES.md` E-051。

## 2026-11-18 · PR #90 合并与第三十五批第七小批共享 API Client 待验收

PR #90 已依据维护者明确授权 Squash 合并至 `main@1e891193f0a4fb9191b1f24bdf369713c7e54aeb`，合并前 GitHub HEAD `72437a996c163fec05f55560f68f782eea8da488`，Assignee `@adui-dev`。Windows 原始日志中 `pnpm run test:release:preflight:oidc:config` **11/11**、`vp check` **345 格式文件/200 受检零告警**、`docs:check` **86 份**、完整 `ready` **退出码 0**（Vitest **602/602**、HTTP E2E **55/55**、三端构建成功）；另由维护者两次实际执行真实 Keycloak React/Vue 双 Origin 发布预检浏览器专项，结果均通过、退出码均 **0**。日志没有独立本地 Git HEAD，不得将 Windows 结果宣称为严格 SHA 级绑定。

第七小批仅修改 `@adui/scada-api-client` 和对应测试/文档：添加只读 `preflightRelease(projectId, revision)` 与响应字段、摘要、问题码、no-store 的白名单验证；单测新增 **8** 项，已有 Studio 会话测试 Mock 补齐新方法。服务端 NestJS GET 与 React/Vue UI 不改，正式发布/回滚/工业设备写入不开放。新分支在协作环境中完成源码与现有契约静态核对，**未实际执行 Windows `vp check`、`test:unit`、`test:e2e:server`、`docs:check`、完整 `ready` 或双框架真实浏览器专项**。下一轮目标：Vitest **610/610**、HTTP E2E **55/55**、Vite+ 零警告、文档检查及完整 `ready` 退出码 0，目标不是已取得的结果。测试应先核对 `git rev-parse HEAD` 与工作区状态，不覆盖维护者本地改动。

## 2026-11-18 · PR #91 授权合并与第三十五批第八小批待验收

PR #91 Windows 原始测试证据：`pnpm run test:unit` **50/50 文件 610/610 项，退出码 0**；`test:e2e:server` **6/6 文件 55/55 项，退出码 0**；`vp check` **345 格式文件 / 200 受检零告警，退出码 0**；`docs:check` **86 份，退出码 0**；`pnpm run ready` **退出码 0**，React/Vue/NestJS 编译与构建成功。HTTP E2E 中 Health 503 是显式模拟就绪失败的负向用例，不代表 E2E 整体失败。测试日志没有独立本地 Git HEAD，因此不严格绑定到单笔 SHA。PR #91 GitHub 合并前 HEAD `ea4c6f93cf16edabb070e81fb0c9fc23c455c3f0`，获得维护者明确授权后 Squash 合并至 `main@1e4626bf7e8a2f08e5c4bc52c8907f3bc2149b28`。

第八小批只读共享水位编排新增 5 项 Vitest，React/Vue 同步增加手动点击后对照已保存快照的服务端预检组件及 ACL 失败通知，并调整既有静态发布预检浏览器专项的手动按钮/默认未查询断言。保持工程 Schema、Studio 保存/载入、草稿和 CAS 状态逻辑不变。**当前新 HEAD 未执行 Windows `test:unit`、`vp check`、`docs:check`、`ready`、`test:release:preflight:browser` 或真实 Keycloak UI 点击验收**。预期 Vitest **615/615**、HTTP E2E **55/55**、完整 `ready=0`，仅属待实测目标。真实浏览器专项需在 React/Vue 开发服务已启动的环境执行；如 HTTPS 代理已启用，沿用现有可信 TLS Lab 设置，不可降级证书验证。

## 2026-11-18 · PR #92 合并与第三十五批第九小批 OIDC Studio UI 候选

第八小批维护者 Windows 日志：`pnpm run test:unit` 51/51 文件、**615/615 项通过，退出码 0**；`test:e2e:server` 6/6 文件、**55/55 项通过，退出码 0**；`vp check` **349/204 零告警**，`docs:check` **86 份**，完整 `ready` **退出码 0**，双框架/服务端构建通过；`test:release:preflight:browser` React/Vue 双端通过退出码 0。没有单独本地 HEAD。经用户本轮授权，PR #92 从 GitHub HEAD `8c779edf1cbd59d2700e842fa75a6750ead8aeb2` Squash 合并至 `main@172181972b424a19f8a00def6127fd35cb15a389`。

第九小批候选新增真实 OIDC Studio 手动预检按钮专项、12 项 Node 离线契约及命令。浏览器在页面初始化前阻断任何工程写入，使用已有授权工程核对双框架真实 UI 四段 GET、已保存快照与未保存画布的区分、401/404/409 模拟拒绝和 IndexedDB/CAS 保护，结束时复核真实工程水位与摘要。本轮协作环境从 GitHub 实际源文件提取函数后，使用受控 V8 模拟运行新增契约 **12/12**，这**不是** Windows Node `--test`、真实 Chrome/Edge/Keycloak 登录或完整仓库检查通过。新分支 `pnpm run test:release:preflight:oidc:studio:config`、`vp check`、`test:unit`、`docs:check`、`ready` 与真实 `test:release:preflight:oidc:studio:browser` 均**待实测**，不得提前标为已通过。原有 Vitest 615/615 与 E2E 55/55 是合并前基线。

## 2026-11-18 · PR #93 E-052 两处测试文件 Lint 警告最小修复待验收

维护者 Windows 在第三十五批第九小批 Draft PR #93 上实际执行 `vp check --fix`：**0 错误 / 3 警告 / 206 个受检文件**，分别是 `typescript(unbound-method)` 两条（Node 测试夹具直接引用对象方法 `runtime.fetch`）与 `typescript(no-base-to-string)` 一条（浏览器只读守卫使用 `String(input)`）。`--fix` 只完成格式化，**没有**取得零告警验收。

本轮远程最小修复在原 Draft 分支上将夹具 Fetch 定义为箭头函数，保持原引用相等的断言；正式页面注入的 Fetch 守卫改为从字符串、Request.url 或 URL.href 中严格读取地址，无法识别的对象固定中文拒绝、不发送网络请求；既有 12 项离线单测不删减，新增 URL 对象成功读取与未知对象拒绝的内部断言。后续需以 GitHub 最新 HEAD 对齐 Windows 本地工作区，执行 `pnpm run test:release:preflight:oidc:studio:config`、`vp check`、`pnpm run docs:check` 和完整 `pnpm run ready`，再于可信本机 Lab 单独执行真实 `test:release:preflight:oidc:studio:browser`，每条记录退出码。**修复后这些 Windows 测试及真实浏览器专项均尚未执行**；此前 PR #92 的完整 `ready=0` 不代表 PR #93 质量验收。

## 2026-11-18 · PR #93 授权合并与第三十五批第十小批迟到 401 候选

用户 Windows 上传原始日志：`pnpm run test:release:preflight:oidc:studio:config` **12/12**、`vp check` **351/206 零警告和错误**、`docs:check` **86 份**，Vitest **51/51 文件 615/615**、HTTP E2E **6/6 文件 55/55**，React/Vue/Server 类型检查、构建及完整 `pnpm run ready` **退出码 0**。用户另独立真实执行 `test:release:preflight:oidc:studio:browser`，React/Vue 均完成真实 Keycloak 登录、工程载入、GET 预检、未保存画布及模拟 409/401/404 的安全检查，退出码 **0**。未提供本机独立 HEAD，GitHub 合并前 HEAD `f0f09b5fb48fb488a12a01c393c07da33e046358` 与上一版差异仅格式化；维护者明确授权 Squash 合并至 `main@3d1a08ba44b5a3d7a78a90b9dbb2fd515a67f77f`。Windows 日志不能声称严格 SHA 绑定。

第十小批仅修复 React/Vue 预检请求期间编辑后迟到 401/403/404 的父级会话拒绝传播，并扩展既有真实 OIDC 浏览器专项的单次延迟 401 挂起与安全释放；增加 Node 离线第 **13** 项。GitHub 最新文件的页面安全函数及 13 条契约已在隔离 V8 等价测试环境中模拟 **13/13 通过**；**这不是** Windows `node --test`、`vp check`、完整 `ready` 或真实 Keycloak 浏览器验收。新分支 Windows 必须重新执行 `test:release:preflight:oidc:studio:config`、`vp check`、`docs:check`、`ready` 和真实 `test:release:preflight:oidc:studio:browser` 并提供退出码；Vitest **615/615** 与 HTTP E2E **55/55** 为待测预期。没有发布写入/回滚或设备操作。

## 2026-11-18 · PR #94 正式验收与第三十五批第十一小批 ADR-0069 待评审

用户 Windows 附件实际验证 PR #94：`pnpm run test:release:preflight:oidc:studio:config` **13/13、退出码 0**；`vp check` **351 个文件格式正确、206 个受检文件零告警/错误，退出码 0**；`docs:check` **86 份退出码 0**；完整 `pnpm run ready` **退出码 0**，其中 Vitest **615/615**、NestJS HTTP E2E **55/55**、React/Vue/Server 编译与构建均通过。独立真实 Keycloak 双 HTTPS Origin Studio 浏览器专项，React/Vue 均通过编辑期间迟到 401、409/404 与草稿/CAS 保护，退出码 **0**。该日志未附本地独立 HEAD，不能宣称严格 SHA 绑定；维护者明确授权，GitHub PR #94 HEAD `19f86ee6c99632b4c2e1b8ea17c634e083da8855` Squash 合并为 `main@9727acdcf45516661f92a9f094d1158aa2c24651`。E-053 仅属已修正的潜在逻辑问题，不应据此宣称真实生产事故。

第十一小批新增独立 **Proposed** [ADR-0069](adr/0069-release-pointer-atomic-publication-design.md)，讨论独立发布指针、发布代次、只追加事件、事务内权限/快照校验、回滚以及 Runtime 正式发布态读取。文档仅用于安全与架构评审；**没有**可运行的新发布 API、Prisma 迁移或 Runtime 指针消费。新分支 `docs:check`、`vp check`、完整 `ready` **尚未执行**；文档数预计由 **86 增至 87**，仅为待测计数，不是实测。先验证文档状态与相对链接，再按 `docs/HARNESS.md` 运行完整质量链；FR-008 仍为规划中。

## 2026-11-18 · PR #95 已合并与第三十五批第十二小批评审矩阵候选

前批 PR #95 的 Windows 质量链：`docs:check` **87 份，退出码 0**；`vp check` **352 格式文件、206 受检文件零告警/错误，退出码 0**；完整 `pnpm run ready` **退出码 0**，包括 Vitest **615/615**、HTTP E2E **55/55**、OIDC Studio 离线安全 **13/13**、React/Vue/NestJS 类型检查和构建。维护者明确授权，PR #95 GitHub HEAD `d5ceea382b92734b408b41d546b9ba93646e9914` Squash 合并到 `main@0bc70202f8d1cced27edd72d49fb1de05c44c58f`；原始日志没有 `git rev-parse HEAD`，不作 SHA 级严格绑定。文档验收不等于 ADR-0069 被批准，ADR 仍 Proposed。

第十二小批新增 `docs/RELEASE_TRANSACTION_REVIEW.md`，列出八项待维护者正式决定的发布/回滚权限、审批、幂等、回滚范围、Runtime、审计与工业安全选择，以及二十二项**未执行**数据库/HTTP/Runtime 负向测试，供下一阶段准入评审。本次未改生产代码，不宣称发布写事务、权限或真实 PostgreSQL 发布测试已实现。新增一份 Markdown 后预计文档检查 **88 份**，仅为待测试计数。**新分支 Windows `pnpm run docs:check`、`vp check`、`pnpm run ready` 均待实际运行**，此前 615/615 与 55/55 仅是合并前基线。

## 2026-11-19 · PR #97 ADR-0069 Accepted 决策文档同步（Windows 待验收）

维护者已于 2026-11-18 明确批准 ADR-0069 进入 Accepted，并批准 R-01～R-08 推荐基线。PR #97 将 ADR、决策记录、评审矩阵及 PROJECT_CONTEXT 设为 Accepted；本轮复核又发现 ARCHITECTURE、SDD、REQUIREMENTS、CODEBASE_MAP、HARNESS 和 VALIDATION 中仍保留“Proposed/待批准”现状描述，已在 PR #97 分支进行最小文档同步。

本轮仅修改文档，不涉及生产代码、Prisma Schema、数据库迁移、API、Runtime 或设备接口。FR-008 仍为规划中；T-01～T-22 仍是未来验收义务，不是已通过测试。

PR #97 当前分支：`docs/v0.3-b35-release-decision-record`。该分支新增/修改的 Markdown 文档同步完成后，**Windows `pnpm run docs:check` 尚待执行**；预计文件数需以实际命令输出为准。未提供本轮本地 HEAD 与退出码，不得将 PR #99 的 88 份文档检查结果外推为 PR #97 通过。

## 2026-11-18 · PR #99 Prisma Client 生成与测试解构错误修复待复测

维护者 Windows 在 PR #99 分支执行 `vp check --fix`，出现 12 项 TypeScript 错误：旧生成的 Prisma Client 不包含新发布模型 delegate；`project-api.db-spec.ts` 的 `Promise.all` 新增第五项查询但只解构四个变量，导致 `releaseState` 未声明及相邻推断错误。该次只证明格式化完成，代码检查失败。

已在 PR #99 最小修复：

- 补齐 `ScadaProjectVersion.releaseTargetEvents` 与发布事件目标版本关系的反向 Prisma 字段。
- 将工程创建数据库测试解构补齐第五个 `releaseState` 变量。
- 新增 E-054 记录防复发要求：Schema 变更后先 `pnpm run db:validate`、`pnpm run db:generate`，再执行 `vp check`。

**修复后尚未取得 Windows 新结果**。请先在正确分支执行 Schema validate 与 Client generate，再运行 `vp check`；随后执行隔离 PostgreSQL 首次/二次迁移、数据库测试、单元测试和完整 `ready`。旧生成客户端错误不能用类型断言或 `any` 绕过；格式化完成不能视为质量检查通过。参见 `docs/AI_MISTAKES.md` E-054。

## 2026-11-18 · PR #99 发布迁移 P3018、错误目标库与测试 Mock 修复待验收

维护者 Windows 原始日志确认：

- `pnpm run db:validate` 退出码 **0**；Prisma 7.10.1 Schema 有效。
- `pnpm run db:generate` 退出码 **0**；新 Prisma Client 生成成功。
- `vp check` **354 个文件格式正确、207 个受检文件零告警/错误，退出码 0**。
- `pnpm run db:migrate:deploy` 首次失败 **P3018 / SQLSTATE 42601**；随后二次部署 **P3009**，迁移状态显示 `20261118000000_release_state_and_events` 失败。
- **该次迁移目标实际为本机 `127.0.0.1:15432/adui_scada`，不是隔离库 `adui_scada_test`。** 不得把这次操作记录为隔离数据库验收。
- `pnpm run test:db` 因没有显式设置 `SCADA_TEST_DATABASE_URL`，5 个数据库测试文件在加载阶段全部拒绝运行、0 项测试执行；这是既有安全前置按设计工作，不应移除。
- `pnpm run test:unit` **50/51 文件、615/616 项**，唯一失败是 `project-api.store.spec.ts` 的事务 Mock 缺少 `scadaProjectReleaseState.create`；完整 `ready` 同样在该项退出码 **1**。
- `pnpm run docs:check` **88 份 Markdown，退出码 0**。

### 已在 PR #99 修复的代码问题

1. 重建 `20261118000000_release_state_and_events/migration.sql`：完整修复四条 SHA-256 CHECK，移除重复 SQL 片段，将 lifecycle/actor/rollback 约束放回正确 CREATE TABLE；加入显式 `BEGIN/COMMIT`；对首条权限 CHECK 增加存在性保护，以便在确认部分 DDL 后可安全制定恢复步骤。
2. `prisma-schema-comments.spec.ts` 新增迁移静态回归，检查四条完整哈希约束、两张表和事务边界。
3. `project-api.store.spec.ts` 的 `createHarness` 新增发布状态事务 Mock，核对创建工程后先建立 generation=0 未发布状态，再创建三项权限/版本/审计。

### 数据库安全处置

原 `adui_scada` 的失败迁移记录及首条 ALTER 是否已生效尚未通过只读 SQL 核对。**在检查前，不要再次对 `adui_scada` 执行迁移，不要执行 `migrate resolve`、DROP、DELETE 或手工清理 `_prisma_migrations`。** 已在 `docs/HARNESS.md` 增加只读状态查询及显式隔离 URL 的 PowerShell `try/finally` 流程。

修复后的迁移、静态回归、事务 Mock 和文档目前只完成 GitHub 源码静态核对；**尚未在 PostgreSQL 执行，也没有修复后 Windows Vitest/ready 结果**。后续必须先在独立 `adui_scada_test` 执行首次/二次迁移与 `test:db`，另行只读检查原 `adui_scada` 失败状态。详见 `docs/AI_MISTAKES.md` E-055～E-057。
本次修复另在现有 Prisma 注释测试文件增加 1 项迁移完整性静态回归，因此修复后的单元测试验收目标为 **618/618**（原始 615/616 是修复前日志，新增测试后计数同步增加 1）。该目标尚未由 Windows 实际运行确认。

## 2026-11-18 · PR #99 PostgreSQL 只读诊断命令路径修正（E-058）

维护者执行上一版只读检查时，Docker Compose 在读取 `deploy/docker/compose.postgres.dev.yaml` 阶段报文件不存在；**命令没有启动 psql、没有连接 PostgreSQL、没有执行 SQL，也没有修改数据库**。原命令中的 `public.\\_prisma_migrations` 另有多余反斜杠，若执行到 SQL 解析阶段会导致标识符语法错误。

已根据当前仓库真实配置核对并修正 `docs/HARNESS.md`：

- 当前唯一 Compose 文件：`deploy/docker/compose.yaml`。
- 项目名：`adui-scada`。
- PostgreSQL 服务名：`postgres`。
- Compose 环境文件：根 `.env` 与本机 `.local/docker/compose.env`。
- 正确系统表标识符：`public._prisma_migrations`，不带反斜杠。

修正后的 Windows 只读查询仍待维护者执行；原 `adui_scada` 的失败迁移记录、首条权限 CHECK 和发布表状态依旧**未检查**。本次 Compose 路径失败不代表 PostgreSQL 或数据库状态查询失败。详见 `docs/AI_MISTAKES.md` E-058。

## 2026-11-18 · PR #99 开发库失败迁移只读结果与权限约束恢复修复（E-059）

维护者 Windows 使用当前唯一 Compose 文件 `deploy/docker/compose.yaml` 执行只读查询，退出码 **0**。结果确认：

- 当前数据库为 `adui_scada`。
- `20261118000000_release_state_and_events` 迁移记录存在；`started_at=2026-11-18 07:03:15.496457+00`，`finished_at=NULL`、`rolled_back_at=NULL`。
- `scada_project_grants_permission_check` 存在，但定义仍只包含 `project:read`、`version:read`、`version:append`。
- `scada_project_release_events` 与 `scada_project_release_state` 均不存在。

这证明原迁移首条 ALTER 已持久化，后续建表未完成；此前“约束不存在才创建”的恢复保护会错误跳过该旧定义。PR #99 已修正迁移：事务内先 `DROP CONSTRAINT IF EXISTS`，再创建包含五项权限的新 CHECK；并在 `prisma-schema-comments.spec.ts` 新增静态回归，验证先删除后重建、完整权限集合。E-059 已记录该问题。

**尚未执行任何数据库恢复写入**。修复迁移需先在隔离 `adui_scada_test` 完成首次/二次部署、状态检查与 `test:db`；对现有 `adui_scada` 的 `migrate resolve --rolled-back` 和迁移重试，必须等待可恢复备份与维护者明确授权。修复后的 Windows 单测、Vite+、数据库专项与完整 `ready` 仍待执行。

## 2026-11-18 · PR #99 Windows Schema / Vite+ / Vitest 复验通过，PostgreSQL 与 ready 待验收

维护者最新 Windows 原始输出确认：

| 命令                   | 结果                                                      | 退出码 |
| ---------------------- | --------------------------------------------------------- | -----: |
| `pnpm run db:validate` | Prisma Schema valid                                       |      0 |
| `pnpm run db:generate` | Prisma Client 7.10.1 生成成功                             |      0 |
| `vp check`             | 354 个文件格式正确；207 个受检文件零警告、Lint 与类型错误 |      0 |
| `pnpm run test:unit`   | 51/51 文件、618/618 项通过                                |      0 |
| `pnpm run docs:check`  | 88 份 Markdown 通过                                       |      0 |

Vitest 日志明确包含 `apps/server/src/database/prisma-schema-comments.spec.ts` 4 项测试通过、`apps/server/src/projects/project-api.store.spec.ts` 13 项通过，说明迁移哈希/事务静态回归、旧权限约束替换静态回归及工程创建发布状态事务 Mock 均已进入并通过本轮单测。

**本轮未提供 `git rev-parse HEAD`，因此不能把上述 Windows 结果严格绑定到 GitHub 当前 PR #99 HEAD。** 本轮只证明 Schema、生成客户端、静态检查、全量单测和文档检查通过；不能据此声称真实 PostgreSQL 已执行修复迁移。

### 尚待执行

1. 按本文件引用的 `docs/HARNESS.md` PowerShell `try/finally` 流程，将 Prisma CLI 与 DB 测试的环境变量临时指向本机隔离库 `adui_scada_test`。
2. 修复迁移首次部署成功。
3. 同一隔离库二次部署无待执行迁移。
4. `migrate status` 显示最新。
5. `pnpm run test:db` 全部数据库测试通过，且迁移表/字段/索引中文注释、CHECK、FK、初始化状态均符合预期。
6. 执行完整 `pnpm run ready` 并记录最终退出码。

原开发库 `adui_scada` 的失败迁移记录和旧三项权限 CHECK 已由维护者只读确认。**仍未执行 `migrate resolve --rolled-back` 或任何开发库恢复写入**；必须先完成隔离库验收、可恢复备份，并取得维护者明确授权。

## 2026-11-19 · PR #99 隔离数据库迁移状态确认（E-060）

维护者 Windows 已确认：

- `docs:check`：88 份 Markdown 通过，退出码 **0**。
- 本机 Docker PostgreSQL 中存在数据库 `adui_scada_test`，数据库列表查询退出码 **0**。
- 将 `SCADA_DATABASE_URL` 与 `SCADA_TEST_DATABASE_URL` 临时指向该隔离库后，`pnpm run db:migrate:status` 成功连接 `127.0.0.1:15432/adui_scada_test`。
- Prisma 报告 5 条迁移已发现，唯一待执行迁移为 `20261118000000_release_state_and_events`；输出未报告 failed migration / P3009。
- 当前 Prisma CLI 对该 pending 状态返回退出码 **1**，PowerShell 包装因此提前停止；`finally` 已恢复原环境变量。本次没有执行任何迁移写入。

**判断**：这是预期的部署前状态，不是数据库故障。不得只按 status 退出码判断；必须结合输出区分 pending migration 与 failed migration。修复后的迁移可进入隔离库首次部署；部署成功后再进行第二次部署、status 和 `test:db`。

本轮更新 `docs/HARNESS.md` 与 E-060，明确当前 Prisma 7.10.1 对 pending 状态的实际退出码语义。**首次/二次部署、部署后 status、真实 `test:db` 和完整 `ready` 均仍待 Windows 执行。**

## 2026-11-19 · PR #99 隔离 PostgreSQL 迁移通过，DB 测试发现发布状态清理外键问题

维护者 Windows 最新日志确认，所有数据库命令均在本机隔离库 `adui_scada_test`（`127.0.0.1:15432`）执行：

| 验收项                     | 实际结果                                           | 退出码 |
| -------------------------- | -------------------------------------------------- | -----: |
| 首次 `db:migrate:deploy`   | 成功应用 `20261118000000_release_state_and_events` |      0 |
| 二次 `db:migrate:deploy`   | No pending migrations to apply                     |      0 |
| 部署后 `db:migrate:status` | Database schema is up to date                      |      0 |
| `test:db`                  | 4/5 文件、30/41 项通过；1 文件 11 项失败           |      1 |

11 项失败全部集中在 `projects-cas-cookie-http.db-spec.ts` 的 finally 清理。Prisma 报 `scada_project_release_state_project_fkey` RESTRICT：新建工程会同时创建发布状态行，旧测试清理没有先删除该状态便删除工程。日志中的“数据库工程版本元数据与快照不一致”来自主动篡改快照摘要的最后一个安全测试；该测试期望 HTTP 500 并验证内部错误不会泄漏，不是 11 项失败的共同根因。

### 已在 PR #99 修复

- 双 Cookie HTTP DB 测试：先删发布状态，再删发布事件、审计、版本、授权、工程。
- 工程版本 DB 测试：补齐发布状态/事件清理。
- 工程 API DB 测试：将原先先删事件、后删状态调整为状态优先，符合状态对最后事件的外键方向。
- `docs/HARNESS.md` 增加带 RESTRICT 外键的测试夹具清理顺序。
- `docs/AI_MISTAKES.md` 新增 E-061。

本次仅修改测试清理逻辑与文档；没有放宽/删除生产外键，没有修改迁移 SQL，没有执行数据库清理写入。**修复后的 `test:db`、最新文档 `docs:check` 和完整 `ready` 仍待 Windows 复验。**

## 2026-11-19 · PR #99 正式发布 Schema 隔离 PostgreSQL 与完整质量链验收通过

维护者最新 Windows 日志确认：修复后的三处 PostgreSQL 测试清理逻辑已在真实隔离库验证通过。

### 隔离 PostgreSQL 专项（独立于 `ready` 执行）

| 验收项                   | 实际结果                                         | 退出码 |
| ------------------------ | ------------------------------------------------ | -----: |
| 首次 `db:migrate:deploy` | 已应用 `20261118000000_release_state_and_events` |      0 |
| 二次 `db:migrate:deploy` | No pending migrations to apply                   |      0 |
| `db:migrate:status`      | Database schema is up to date                    |      0 |
| `test:db`                | 5/5 文件、41/41 项通过                           |      0 |

`projects-cas-cookie-http.db-spec.ts` 11/11、`prisma-project-version.db-spec.ts` 12/12、`project-api.db-spec.ts` 7/7、`oidc-schema.db-spec.ts` 6/6、`release-schema.db-spec.ts` 5/5 全部通过。日志中的“数据库工程版本元数据与快照不一致”是最后一个测试主动篡改摘要时产生的预期服务端异常；该测试本身通过，不是测试失败。

### 完整 `pnpm run ready`

| 验收项                                            | 实际结果                                              |
| ------------------------------------------------- | ----------------------------------------------------- |
| 依赖目录                                          | 12 个清单、52 项 Catalog 依赖通过                     |
| 共享配置 / 环境 / LF                              | 10 个 TSConfig 消费端通过；根环境和换行检查通过       |
| 中文文案                                          | 231 个自有代码或配置文件检查通过                      |
| Vite+                                             | 354 文件格式正确；207 受检文件零警告、Lint 和类型错误 |
| 单元测试                                          | 51/51 文件、618/618 项通过                            |
| React / Vue / draft-storage / API Client 类型检查 | 全部通过                                              |
| Server 类型检查                                   | 通过                                                  |
| SSE 客户端 / TCP 故障单测                         | 8/8、4/4 通过                                         |
| OIDC、Docker、浏览器配置安全门禁                  | `ready` 中各脚本均执行成功                            |
| HTTP E2E                                          | 6/6 文件、55/55 项通过                                |
| 文档检查                                          | 88 份 Markdown 通过                                   |
| React / Vue 构建                                  | 均成功                                                |
| NestJS Server 构建                                | 成功                                                  |

维护者最终输出：`pnpm run ready` **退出码 0**。`test:db` 是单独执行的隔离 PostgreSQL 专项，并不包含在 `ready` 脚本内；两者分别通过。

### 验证边界与后续

- 维护者上传的 Windows 日志没有包含 `git rev-parse HEAD`，因此本记录不声称所有上述执行结果严格绑定到 GitHub 当前分支 SHA；PR 分支后续文档提交还需重跑 `docs:check`。
- 原开发库 `adui_scada` 的历史失败迁移记录仍未恢复；隔离库通过不代表开发库已完成迁移。对原库执行 `migrate resolve --rolled-back` 与迁移重试仍须可恢复备份及维护者明确授权。
- 正式发布 API、回滚 API、Runtime 发布指针切换、CAS/幂等业务逻辑、双人审批和任何工业设备写入均未在本批开放。
- PR #99 继续保持 Draft，Assignee 为 `@adui-dev`；PR #97 已完成 Accepted 决策文档验收并合并至 `main`，PR #99 后续评审以前置决策已进入主线为准。

## 2026-11-19 · PR #97 合并与 PR #99 分支同步

PR #97 已完成维护者 Windows 文档验收后 Squash 合并至 `main`，合并提交为 `8a622f8766856069065ee7d5cbadeb826646e676`。该提交正式将 ADR-0069 Accepted 决策、R-01～R-08 批准基线及对应文档同步纳入主线。

PR #99 已从原功能分支 `c38de5ca38cc619a1128a84b63eca3523f42c9d7` 合流最新 `main`。本次只合并 PR #97 的十份文档变更；PR #99 原有 Prisma Schema、迁移 SQL、权限实现和测试源码保持不变。该同步不执行任何数据库命令，也不触碰原开发库 `adui_scada`。

PR #97 的 Windows `docs:check` 为 89 份 Markdown、退出码 0；该终端记录没有同时提供本地 HEAD，因此不声称其结果严格绑定到 PR #99 同步后的 HEAD。PR #99 同步后仍须在 Windows 最新 HEAD 执行 `vp check` 与 `pnpm run docs:check`；此前 618/618 单测、41/41 隔离 PostgreSQL 测试、55/55 HTTP E2E 和完整 `ready=0` 对应的代码未被本次文档合流修改，但本次同步本身不构成重新执行这些测试的证据。

PR #99 继续保持 Open / Draft，Assignee 为 `@adui-dev`。原开发库 `adui_scada` 的失败迁移仍冻结；恢复操作必须等待可恢复备份和维护者单独明确授权。

## 2026-11-19 · PR #99 发布状态复合外键完整性修复（E-062，隔离 PostgreSQL 验收通过）

静态评审发现原发布 Schema 中，状态表的 last_release_event_id 只引用全局事件 UUID；没有同时约束租户、工程、发布代次、目标修订和 SHA-256。状态及发布事件对历史版本的外键也只绑定修订号，不能由数据库保证摘要与不可变快照一致。该问题在发布 API 尚未实现时发现，不是已发生的跨工程写入事故。

PR #99 已新增不可变增量迁移 20261119000000_release_state_event_integrity，不修改已经在隔离库应用的 20261118000000_release_state_and_events。新迁移增加：

- 工程版本 tenant_id/project_id/revision/content_hash 复合唯一键。
- 发布事件来源与目标版本的复合外键，确保 SHA-256 与实际版本一致。
- 发布状态目标版本复合外键，确保指针摘要与不可变快照一致。
- 发布状态末次事件复合外键，确保租户、工程、代次、目标修订、摘要与事件 UUID 完全一致。
- 上述复合外键所需索引及中文数据库索引注释。

新增 prisma-schema-comments.spec.ts 静态回归和 release-schema.db-spec.ts 真实 PostgreSQL 负向用例，覆盖跨工程事件引用、错误代次、错误状态摘要、错误事件目标摘要拒绝及正确关联成功。测试清理遵循发布状态、发布事件、历史版本、工程的外键依赖顺序。

**维护者 Windows 实测结果**：

| 验收项              |                                                实际结果 | 退出码 |
| ------------------- | ------------------------------------------------------: | -----: |
| 第二条迁移首次部署  | 成功应用 `20261119000000_release_state_event_integrity` |      0 |
| 第二条迁移二次部署  |                                            无待执行迁移 |      0 |
| `db:migrate:status` |                           Database schema is up to date |      0 |
| `test:db`           |                                      5/5 文件、42/42 项 |      0 |

发布 Schema DB 测试 6/6，真实 PostgreSQL 已拒绝跨工程事件引用、错误代次、错误状态摘要和错误事件目标摘要，并接受合法关联。原开发库 `adui_scada` 未执行迁移恢复或其他写操作。

## 2026-11-19 · PR #99 Prisma Schema 关联属性 P1012 修复（E-063，已修复并通过后续验收）

维护者 Windows 在最新候选执行 `pnpm run db:validate`，Prisma 7.10.1 对 `releasedVersion`、`lastReleaseEvent`、`fromVersion`、`toVersion` 四个字段级关系报 P1012（28 条解析错误）。原因是 `@relation(...)` 参数被拆成多行；Prisma Schema 字段级属性需要保持单行。`db:generate` 同样失败；`test:unit` 在 Vitest 启动前调用 `db:generate`，因此没有执行任何 Vitest 用例。

PR #99 已将四个 `@relation(...)` 属性恢复为单行，并在 `prisma-schema-comments.spec.ts` 新增静态回归，确保每个关系属性都在同一字段行闭合。维护者随后在 HEAD `e02e48e4ae46fb0e02ab6ee3ab3b21872d58134f` 重新执行 `db:validate`，原 28 条解析错误已消失，但继续暴露 `lastReleaseEvent` 一对一关系的复合唯一约束问题；该独立问题已记录为 E-064。未修改已应用迁移、第二条增量迁移 SQL、数据库或权限业务逻辑。

维护者在 E-063 修复后的后续 Windows 检查结果：

- `vp check`：355 个文件格式正确；207 个受检文件零警告、Lint 与类型错误。
- `docs:check`：89 个 Markdown 文件通过。
- `db:validate`、`db:generate`：原字段多行解析错误已消失，但随后因 `lastReleaseEvent` 一对一复合字段不唯一而返回 P1012，退出码 1。
- `test:unit`：在 db:generate 阶段因同一 P1012 失败，Vitest 未启动，不能计作单测失败项或通过项。
- 本轮没有执行 `db:migrate:deploy`、`test:db` 或完整 `ready`，没有数据库写入证据。

**修复后待维护者 Windows 执行**：

| 验收项                    |                               目标 |
| ------------------------- | ---------------------------------: |
| `pnpm run db:validate`    |                           退出码 0 |
| `pnpm run db:generate`    |                           退出码 0 |
| `vp check`                |                     零警告、零错误 |
| `pnpm run test:unit`      |                            620/620 |
| 隔离 PostgreSQL `test:db` |                              42/42 |
| `pnpm run docs:check`     | 89 份 Markdown，实际计数以命令为准 |
| 完整 `pnpm run ready`     |                           退出码 0 |

数据库迁移专项仍须使用 `docs/HARNESS.md` 中的 PowerShell `try/finally` 环境变量保护流程，仅连接本机隔离 `adui_scada_test`。原开发库 `adui_scada` 的失败迁移保持冻结，不执行 resolve、deploy、reset、DROP、DELETE 或手工修改 `_prisma_migrations`。

## 2026-11-19 · PR #99 Prisma 一对一发布事件关系 P1012 修复（E-064，已修复并通过后续验收）

维护者在 HEAD `e02e48e4ae46fb0e02ab6ee3ab3b21872d58134f` 的 Windows 检查中，E-063 的字段多行解析错误已消失；Prisma 7.10.1 继续报告 `lastReleaseEvent` 一对一关系 defining side 的六个字段不具备唯一约束。`db:generate` 同样失败，`test:unit` 在 Vitest 启动前因 Client 生成失败而中止。`vp check` 355 个文件格式正确、207 个受检文件零警告/错误；`docs:check` 89 份通过。

根因是原关系将三个可空发布指针字段纳入复合关系，而 Prisma `@@unique` 要求组合字段全部必填。不能把“未发布”状态字段改为必填，也不能通过改成一对多弱化业务关系。

PR #99 已将 Prisma ORM 一对一导航关系改为使用已有全局唯一 `lastReleaseEventId -> eventId`；`lastReleaseEventId` 仍可空且保留 `@unique`。第二条迁移中的六字段 PostgreSQL 复合外键保持不变，仍强制校验租户、工程、代次、目标修订、摘要和事件 UUID。无需新增迁移或额外唯一索引。

静态回归已同步断言：Prisma 关系只使用唯一事件 ID，而 SQL 仍包含完整六字段复合外键。此次未修改任何迁移 SQL 或数据库。

**结案验证（后续维护者 Windows 实测）**：

- Prisma Client 7.10.1 生成成功，说明 E-064 修复后的 Prisma Schema 已被 Prisma 解析。
- `pnpm run test:unit`：51/51 文件、620/620 项通过，退出码 0。
- `vp check`：355 文件格式正确、207 受检文件零警告/Lint/类型错误，退出码 0。
- `pnpm run ready`：最终退出码 0。
- 第二条增量迁移部署后，隔离 PostgreSQL `test:db`：5/5 文件、42/42 项通过，退出码 0。

本案例已关闭。原开发库 `adui_scada` 的失败迁移保持冻结，不执行 resolve、deploy、reset、DROP、DELETE 或手工修改 `_prisma_migrations`。

## 2026-11-19 · PR #99 发布复合外键静态断言误报修复（E-065，Windows 与隔离 PostgreSQL 验收通过）

维护者新一轮 Windows 测试确认：`db:validate` 退出码 **0**，`db:generate` 退出码 **0**，Prisma Client 7.10.1 正常生成；`vp check` 为 355 个格式文件和 207 个受检文件零警告错误，退出码 **0**；`docs:check` 89 份 Markdown 通过，退出码 **0**。

`test:unit` 已实际执行 Vitest，共 **51 个测试文件（50 通过、1 失败），619/620 项通过，退出码 1**。唯一失败处位于 `prisma-schema-comments.spec.ts:119`：对六字段末次发布事件外键和其引用表使用了单行字符串查找，而迁移 SQL 实际将列名逐行排版。测试中该六字段 `FOREIGN KEY` 断言还重复出现。错误属于静态断言的空白格式依赖；不能据此推断真实 PostgreSQL 外键失败，也没有运行新迁移或数据库专项的证据。

本次仅修改上述静态用例：精确检查 `ADD CONSTRAINT scada_project_release_state_last_event_fkey`、外键侧六字段、被引用事件表的六字段及 `ON DELETE RESTRICT ON UPDATE CASCADE` 的连续组合，只忽略 SQL 排版空白，不改变字段名、顺序或完整性门禁。移除重复断言。没有改动已应用的迁移 SQL、Schema、数据库或发布业务写入。

维护者随后提供 Windows 最新质量链结果：`pnpm run test:unit` **51/51 文件、620/620 项通过**，退出码 0；`vp check` 355 个文件格式正确、207 个受检文件零警告/Lint/类型错误，退出码 0；`docs:check` 89 个 Markdown 通过，退出码 0；完整 `pnpm run ready` 覆盖依赖目录、共享配置、环境、中文文案、Prisma Client 生成、Web/Server 类型检查、单元测试、SSE/OIDC/Docker 配置专项、HTTP E2E **6/6 文件、55/55 项**、文档检查，以及 React、Vue、NestJS 构建，最终退出码 **0**。Prisma Client 7.10.1 在单测与 ready 中均成功生成。

**后续真实 PostgreSQL 验收现已完成**：维护者在本机隔离 `127.0.0.1:15432/adui_scada_test` 首次应用 `20261119000000_release_state_event_integrity`，退出码 0；二次部署 `No pending migrations to apply`，退出码 0；`db:migrate:status` 为 up to date，退出码 0；`pnpm run test:db` 为 **5/5 文件、42/42 项通过**，退出码 0。发布 Schema 文件 6/6，其中四类非法复合引用均被真实 PostgreSQL 拒绝，合法关联成功。此前 41/41 是第一条迁移验收，42/42 是新增第二条迁移后的最终结果。

**验证边界**：维护者提供的本轮终端日志未包含 `git rev-parse HEAD`，故上述 Windows 结果只能记录为本轮实际日志，不能严格绑定到当前 GitHub SHA `1296814729a6ba0ae8f7d1d9a6c01bcce3c53f79`。本次文档同步后还需重新执行 `docs:check`。原开发库 `adui_scada` 失败迁移继续冻结，未经可恢复备份与维护者明确授权不得执行恢复写入。

## 2026-11-19 · PR #99 E-065 修复后的完整工程质量链与真实 PostgreSQL 验收通过

维护者提供的 Windows 日志显示：

- `pnpm run test:unit`：51/51 文件、620/620 项通过，退出码 0；其中 Prisma Schema 注释与复合外键静态回归 6/6 通过。
- `vp check`：355 个文件格式正确，207 个受检文件零警告、Lint 和类型错误，退出码 0。
- `pnpm run docs:check`：89 个 Markdown 文件通过，退出码 0。
- 完整 `pnpm run ready`：退出码 0；依赖目录 12 清单/52 项 Catalog、共享配置、根环境与 LF、231 个文件中文文案检查、Prisma Client 7.10.1 生成、React/Vue/Draft Storage/API Client 类型检查、Server 类型检查、620/620 单测、SSE 客户端 8/8、TCP 故障代理 4/4、OIDC/Docker/浏览器专项配置、NestJS HTTP E2E 6/6 文件/55/55 项、89 份文档及 React/Vue/NestJS 构建全部执行完成。

本次日志没有给出 `git rev-parse HEAD`，不得把这组实测结果声称为严格绑定到当前远端 SHA。此前单独 `db:validate` 退出码 0、`db:generate` 退出码 0 的日志已证明 Prisma Schema 语义校验通过；本轮 `test:unit` 和 `ready` 又实际成功运行 Prisma Client 生成。

**第三十五批 B 阶段当前验收结论**：工程质量链与第二条迁移的真实 PostgreSQL 专项均已通过。完整 `ready` 不包含 `db:migrate:deploy` 或 `test:db`，因此本次分别执行并记录，不能把两类验收互相替代。第二条迁移首次/二次部署、status 和 42/42 数据库测试的具体结果见本节上方 E-062/E-065 记录。

维护者本轮 Windows 日志没有附 `git rev-parse HEAD`。当前 GitHub PR 分支在本次文档更新前的 HEAD 为 `d217dde085a5654d8dfe4cc01ef3756ab338466e`；该提交只调整三份文档的格式，没有改动本批代码或迁移。不能将日志未提供的本地 SHA 伪写为已核验。原开发库 `adui_scada` 的失败迁移仍冻结，不执行 `migrate resolve`、`migrate deploy`、reset、DROP、DELETE 或手工编辑 `_prisma_migrations`；恢复仍须可恢复备份和维护者单独明确授权。

## 2026-11-19 · 第三十五批 B 阶段最终验收汇总

维护者 Windows 已提供以下实际结果：

| 检查               |                                                                                                                                 结果 | 退出码 |
| ------------------ | -----------------------------------------------------------------------------------------------------------------------------------: | -----: |
| `docs:check`       |                                                                                                                       89 份 Markdown |      0 |
| `test:unit`        |                                                                                                               51/51 文件、620/620 项 |      0 |
| `vp check`         |                                                                                   355 文件格式正确、207 受检文件零警告/Lint/类型错误 |      0 |
| 完整 `ready`       | 依赖、配置、环境、中文文案、Prisma Client、类型检查、单测、SSE/OIDC/Docker/浏览器专项、HTTP E2E 55/55、React/Vue/NestJS 构建全部完成 |      0 |
| 第二条迁移首次部署 |                                                      `20261119000000_release_state_event_integrity` 成功应用到隔离 `adui_scada_test` |      0 |
| 第二条迁移二次部署 |                                                                                                                         无待执行迁移 |      0 |
| 迁移状态           |                                                                                                        Database schema is up to date |      0 |
| `test:db`          |                                                                                                                   5/5 文件、42/42 项 |      0 |

真实 PostgreSQL 发布 Schema 用例 6/6，覆盖两张发布表和中文注释、约束与索引、generation=0 初始状态，以及跨工程事件引用、代次不匹配、状态摘要不匹配、事件目标摘要不匹配拒绝和合法引用成功。日志中“数据库工程版本元数据与快照不一致”的 TypeError 是主动篡改随机测试租户摘要的预期负向 HTTP 500，相关测试通过，不构成失败。

**提交绑定说明**：维护者日志没有包含 `git rev-parse HEAD`。本次执行时 GitHub 远端分支已存在仅调整文档格式的提交 `d217dde085a5654d8dfe4cc01ef3756ab338466e`（父提交 `f725bbb21df5fc3861782d3ca206abdd2916ef4f`）；该提交没有修改业务代码、Prisma Schema 或迁移 SQL。测试结果按维护者提供的真实日志记录，不虚构本地 SHA。

原开发库 `adui_scada` 的历史失败迁移继续冻结；本轮所有迁移和真实数据库测试均限定在本机隔离 `adui_scada_test`，没有获得或执行原开发库恢复授权。

## 2026-11-19 · 第三十五批 C1 Mock 警告修复候选（E-066，待 Windows 复验）

维护者 Windows 的首次 `vp check --fix` 在 `prisma-project-release-store.spec.ts` 报告 8 条警告、0 个错误。候选提交 `6bc35e269b4f7c6099fa1c8da9933263cad3f0a5` 已为 7 个 Mock 增加显式函数签名，并将安全门禁调用 Mock 独立为 `gateAssertReady`，避免 unbound-method。

GitHub 回读静态核对确认该文件不再包含无泛型参数的 `vi.fn()`，也不再直接引用 `harness.gate.assertReady`。这只是源码静态核对，**不是 Windows Lint 或测试通过记录**。修复后的 `vp check`、发布仓储单测、全量 `pnpm run test:unit`、`pnpm run docs:check` 与完整 `pnpm run ready` 均待维护者实测。未提供的命令退出码不得推断。

## 2026-11-19 · 第三十五批 C1 请求校验测试断言修复候选（E-067，待 Windows 复验）

维护者 Windows 最新日志：`vp check` 359 个文件格式正确、211 个受检文件零警告/错误（退出码 0）；`test:unit` 51/52 文件、632/633 项通过，唯一失败是发布仓储输入校验测试将目标修订不匹配的专属错误误判为失败；`docs:check` 89 个 Markdown 通过（退出码 0）。

候选修复只调整 `prisma-project-release-store.spec.ts`：七类非法输入分别声明预期错误正则，覆盖请求字段白名单、目标修订必须等于预期 head、UUID v4 幂等键格式。生产校验、异常文案和事务逻辑均不修改。**修复后 Windows 定向测试、全量单测、vp check、docs:check 和完整 ready 尚待执行**；当前不能宣称 C1 单测通过。

## 2026-11-19 · 第三十五批 C1 发布事务单元阶段验收通过（E-066/E-067 关闭）

维护者 Windows 在修复最新候选代码后提供以下实际结果：

| 验证项                | 实际结果                                                                                        | 退出码 |
| --------------------- | ----------------------------------------------------------------------------------------------- | -----: |
| 发布事务定向测试      | `vp test run apps/server/src/projects/prisma-project-release-store.spec.ts`，1/1 文件、13/13 项 |      0 |
| `vp check`            | 359 个文件格式正确；211 个受检文件零警告、Lint、TypeScript 错误                                 |      0 |
| Prisma Client         | Prisma 7.10.1 生成成功                                                                          |      0 |
| `pnpm run test:unit`  | 52/52 文件、633/633 项                                                                          |      0 |
| `pnpm run docs:check` | 89 个 Markdown 文件                                                                             |      0 |

E-066（7 个 Mock 类型参数和 1 个 unbound-method 警告）与 E-067（目标修订不匹配用例的宽泛错误断言）均已关闭。生产请求校验逻辑没有因测试修复而放宽。

**提交绑定边界**：维护者日志没有提供本地 `git rev-parse HEAD`。GitHub PR #100 当前候选分支 HEAD 为 `7c619941f486b639298e4015d6538b995919d8c5`；本节只记录维护者实际提供的 Windows 结果，不声称这些日志已严格绑定到该 SHA。

**仍待执行的 C1 验收**：

- `pnpm run test:e2e:server`（完整 `ready` 中会执行）。
- 按 `docs/HARNESS.md` 的 PowerShell `try/finally` 隔离环境流程执行 `pnpm run test:db`，目标仅限本机 `adui_scada_test`。
- `pnpm run ready`，覆盖配置、环境、中文文案、双框架/Server 类型检查、HTTP E2E、文档和构建。

C1 不新增 Prisma 迁移。`test:db` 必须使用本机隔离库；原开发库 `adui_scada` 的历史失败迁移继续冻结，不执行恢复写入。当前生产 `ProjectReleaseSafetyGate` 仍默认 fail-closed，不能把单元测试中的测试门禁替身视为生产放行。

## 2026-11-19 · 第三十五批 C1 PostgreSQL 首次执行被环境变量保护阻断（E-068，待复验）

维护者 Windows 日志确认：

| 验证项             | 实际结果                                                                         |                               退出码 |
| ------------------ | -------------------------------------------------------------------------------- | -----------------------------------: |
| `docs:check`       | 89 个 Markdown 文件通过                                                          |                                    0 |
| `vp check`         | 359 个文件格式正确；211 个受检文件零警告/Lint/TypeScript 错误                    |                                    0 |
| Core 构建          | 通过                                                                             | 0（由 test:db 前置脚本继续执行确认） |
| Prisma Client      | 7.10.1 生成成功                                                                  |                                    0 |
| `pnpm run test:db` | 6 个 Suite 在模块加载阶段因缺少 `SCADA_TEST_DATABASE_URL` 退出；0 个测试用例执行 |                                    1 |

**原因与安全结论**：当前 PowerShell 进程未设置 `SCADA_TEST_DATABASE_URL`。六个 DB spec 的导入前置检查按设计拒绝运行；没有证据显示测试连接 PostgreSQL 或执行数据库写入。这不是事务、迁移、约束或并发测试失败。不得删除环境变量保护或把测试 URL 改为开发库/生产库。

**修复方式**：`docs/HARNESS.md` 新增 C1 专用 PowerShell `try/finally` 包装，自动从根 `.env` 推导本机 `adui_scada_test`，在当前进程同时设置两个数据库 URL，运行 `pnpm run test:db` 后恢复原环境变量。C1 不新增迁移，因此该重跑步骤不执行迁移部署。

**待执行**：维护者按 `docs/HARNESS.md` 新增的完整脚本重跑 `pnpm run test:db`。文档更新后还须重新执行 `pnpm run docs:check` 与 `vp check`；本节记录的 89 份/359 文件结果来自本次文档更新之前的 Windows 日志，不能冒充更新后的检查结果。原开发库 `adui_scada` 的失败迁移继续冻结。

## 2026-11-19 · 第三十五批 C1 PostgreSQL 双 Cookie 测试模块依赖修复（E-069，待复验）

维护者 Windows 在正确设置隔离 PostgreSQL 环境后执行服务端数据库专项，Core Node 构建与 Prisma Client 7.10.1 生成成功。实际结果：

| 数据库测试文件                        |                            结果 |
| ------------------------------------- | ------------------------------: |
| `oidc-schema.db-spec.ts`              |                             6/6 |
| `prisma-project-version.db-spec.ts`   |                           12/12 |
| `project-api.db-spec.ts`              |                             7/7 |
| `projects-cas-cookie-http.db-spec.ts` | 测试模块初始化失败，11 项未执行 |
| `release-schema.db-spec.ts`           |                             6/6 |
| `release-transaction.db-spec.ts`      |                           10/10 |

Vitest 汇总：5/6 文件通过，41 项通过、11 项 skipped，1 个 Suite 初始化失败，命令退出码 1。失败原因为 `ProjectApiController` 构造函数新增的 `PrismaProjectReleaseStore` 未注册到双 Cookie 数据库测试的手工 NestJS TestingModule；其依赖 `ProjectReleaseSafetyGate` 也缺失。该错误发生在测试模块编译阶段，不是 11 项断言失败，也不能据此判定发布事务或 PostgreSQL Schema 有缺陷。

**最小修复**：PR #100 提交 `055e2115174fba27cc745f2277e251b94ab4eb74` 仅为 `projects-cas-cookie-http.db-spec.ts` 增加 `PrismaProjectReleaseStore` 和 `ProjectReleaseSafetyGate` 的导入及 Provider 注册，继续复用现有真实 PrismaService 与默认 fail-closed 安全门禁。未修改生产代码、数据库 Schema、迁移或测试断言。

**待维护者复验**：先运行双 Cookie 定向数据库测试，再完整运行 `pnpm run test:db`；通过后执行 `vp check` 和完整 `pnpm run ready`。当前尚无修复后的 Windows 实测结果，不得将本次 5/6、41 passed 记录为修复已通过。

## 2026-11-19 · 第三十五批 C1 最终验收与 PR #100 合并（E-068 / E-069 结案）

维护者 Windows 在 PR #100 最终验收 HEAD `f576cacaadd2376f8e75d5270482ac9a356f81ed` 完成完整质量链。此前 E-068 的隔离 URL 缺失问题通过 `docs/HARNESS.md` 的 PowerShell `try/finally` 包装解决；E-069 的双 Cookie 测试 NestJS Provider 遗漏通过最小测试夹具修改解决。

| 验收项目                           |                                                    最终结果 |              退出码 |
| ---------------------------------- | ----------------------------------------------------------: | ------------------: |
| PostgreSQL 专项                    |                                        6/6 文件、52/52 用例 |                   0 |
| 双 Cookie HTTP CAS                 |                                                       11/11 | 0（包含于 test:db） |
| 正式发布事务 PostgreSQL            |                                                       10/10 | 0（包含于 test:db） |
| 发布 Schema 完整性                 |                                                         6/6 | 0（包含于 test:db） |
| `vp check`                         | 359 文件格式正确；211 个受检文件零警告/Lint/TypeScript 错误 |                   0 |
| `docs:check`                       |                                         89 个 Markdown 文件 |                   0 |
| 单元测试                           |                                    52/52 文件、633/633 用例 |                   0 |
| SSE 客户端 / 故障代理              |                                                    8/8、4/4 |                   0 |
| OIDC / Docker / 浏览器配置安全专项 |                                                    全部通过 |                   0 |
| NestJS HTTP E2E                    |                                        6/6 文件、59/59 用例 |                   0 |
| React / Vue / NestJS 构建          |                                                      均成功 |                   0 |
| 完整 `pnpm run ready`              |                                                    全链完成 |               **0** |

数据库日志中的“数据库工程版本元数据与快照不一致”来自随机测试租户主动篡改摘要的预期负向用例；对应 HTTP 测试通过，不是 Suite 失败。

**合并记录**：PR #100 已按维护者明确授权 Squash 合并至 `main`，合并提交为 `8db55e4b1bb97d69c08dc9238eb61f76071b7e72`。PR Assignee 为 `@adui-dev`。测试结果对应合并前 HEAD `f576cacaadd2376f8e75d5270482ac9a356f81ed`。

E-068 与 E-069 均已关闭。C1 交付的是服务端发布事务及其默认 fail-closed 安全门禁；生产 `ProjectReleaseSafetyGate` 仍返回 503。Runtime 发布态读取、回滚事务、运行时读取授权、双人审批和生产安全评审仍未完成；不授予任何 PLC/DCS 或其他设备写入权限。原开发库 `adui_scada` 的历史失败迁移继续冻结，未执行恢复写入。

## 2026-11-19 · 第三十五批 D1 服务端只读发布读取候选（待维护者验收）

候选分支 `codex/b35-d1-release-read-runtime` 新增独立 `release:read` ACL、`GET /api/v1/projects/:projectId/releases/current` 和权限 CHECK 增量迁移 `20261119180000_release_read_permission`。本轮没有修改 React/Vue、SSE、生产发布安全门禁或设备接口。

**新增自动化覆盖（尚未执行）**：

- 权限单测：工程读取、历史版本读取和发布写权限均不能继承 `release:read`。
- 发布仓储单测：未发布状态不读取 head/快照；已发布读取核对不可变快照 SHA-256、数据库元数据及最后发布事件。
- HTTP E2E：独立 ACL、可信会话、未发布状态和 no-store。
- 隔离 PostgreSQL：权限 CHECK 接受 `release:read`；未授权拒绝、显式授权读取、仅 release:read 访问、跨租户相同工程 ID 隔离及快照正文篡改拒绝。
- 迁移必须在本机隔离 `adui_scada_test` 首次/重复部署并核对状态；原开发库 `adui_scada` 的历史失败迁移继续冻结，禁止将本迁移应用到生产库。

**尚未实测**：本候选尚未执行 TypeScript/Lint、单测、NestJS HTTP E2E、隔离 PostgreSQL 迁移/测试、文档检查或完整质量链。不得把源码静态核对当作测试通过。

维护者验收顺序：在根目录确认工作区和分支后，先用 `docs/HARNESS.md` 的隔离数据库 PowerShell `try/finally` 模板将当前进程的 `SCADA_DATABASE_URL` 与 `SCADA_TEST_DATABASE_URL` 限定到本机 `adui_scada_test`；执行 `pnpm run db:migrate:deploy`、`pnpm run db:migrate:status`、`pnpm run test:db`。随后执行 `vp check`、`pnpm run test:unit`、`pnpm run test:e2e:server`、`pnpm run docs:check`、`pnpm run typecheck:server` 和 `pnpm run build:server`；最后可执行完整 `pnpm run ready`。每条命令记录独立退出码。

## 2026-11-20 · 第三十五批 D1 隔离 PostgreSQL 迁移与真实数据库专项验收通过

维护者 Windows 在仓库根目录按限定本机隔离数据库的 PowerShell `try/finally` 流程执行；Prisma 明确报告目标是 `127.0.0.1:15432/adui_scada_test`，脚本结束时输出「数据库环境变量已恢复」。对应测试日志：

- 首次 `pnpm run db:migrate:deploy`：识别 **7 条迁移**，成功应用 `20261119180000_release_read_permission`。
- 第二次 `pnpm run db:migrate:deploy`：仍识别 7 条迁移，提示 `No pending migrations to apply`。
- `pnpm run db:migrate:status`：`Database schema is up to date!`。
- `pnpm run test:db`：**6/6 个测试文件、57/57 项测试通过**；其中 `release-transaction.db-spec.ts` **15/15**，包含 D1 新增的独立 `release:read` 授权、未发布状态、仅发布读取权限、同名跨租户工程隔离和快照正文篡改拒绝；`release-schema.db-spec.ts` **6/6**。完整流程输出「D1 PostgreSQL 专项验收通过」。

两条 NestJS `ExceptionsHandler` 错误堆栈分别是主动篡改随机测试租户中工程版本元数据和已发布快照摘要的预期负向测试；对应 Suite 全部通过。不能为了隐藏错误日志降低完整性校验或跳过负向测试。

**前次误操作及保护边界**：维护者此前未设置隔离环境而直接运行迁移命令，Prisma 指向已冻结的 `adui_scada` 并返回 P3009；随后 `test:db` 因缺少 `SCADA_TEST_DATABASE_URL`，6 个 Suite 在导入阶段拒绝、0 测试执行。这些失败命令不属于本次通过的隔离数据库验收；原 `adui_scada` 开发库仍冻结，不得执行迁移修复、重置、修改历史表或生产操作。

**后续质量门禁**：此前另一次维护者日志已有 `vp check` 359/211 零告警、单测 633/633、HTTP E2E 59/59、文档 89 份通过，但该日志未提供 `git rev-parse HEAD`，不能严格绑定 D1 远程最新提交。GitHub D1 PR #102 于本次记录前已出现格式调整提交 `45eb631f452f10aeffa0dbe30a8485afc37864aa`；数据库日志同样未包含本地 SHA。此次仅确认 D1 隔离数据库专项通过；最新 HEAD 的 `vp check`、全量 `pnpm run ready` 等仍需维护者复验。PR 保持 Draft，未经明确授权不得合并。

## 2026-11-20 · 第三十五批 D2a 共享发布只读 Runtime 候选（待验收）

基线：PR #102 已 Squash 合并至 `main`（`7056a4bd1347cdbc9741e2aebdfa96e19bd347bc`）。维护者 D1 Windows 隔离 PostgreSQL 6/6 文件、57/57 用例、迁移 7/7，最终 `pnpm run ready` 退出码 0；单测 639/639、NestJS HTTP E2E 62/62、`vp check` 359/211、`docs:check` 89 份通过。测试日志未提供本地 `git rev-parse HEAD`，不宣称严格 SHA 绑定。

D2a 在独立 Draft PR 中新增 Core 发布响应严格校验、同源 API Client 发布指针读取、共享 Runtime 发布态以及三组负向测试。验收应覆盖：

- 解析：只接受 `UNRELEASED` 或字段齐全的 `RELEASED`；拒绝额外 head、错误摘要、跨工程、非法事件与时间、被篡改快照。
- 网络：同源 Cookie GET、`no-store`、响应大小限制、401/403/404、AbortSignal、非法工程 ID。
- Runtime：只有验证过的发布态允许 `verified`，Tag 质量始终 `UNAVAILABLE`；断网/撤权清空正文，代次回退和同代次变更拒绝，新代次合法回滚允许较低修订，stop/旧请求不能覆盖最新状态。

**当前未实际执行** D2a 的 `vp check`、`pnpm run test:unit`、`pnpm run docs:check` 和完整 `pnpm run ready`，不能把测试源文件存在当成测试通过。D2a 无数据库迁移或 PostgreSQL 数据写入，默认不要求重新执行 D1 的迁移。D2a 不属于生产发布授权或真实 Keycloak/HTTPS 现场验收。

## 2026-11-20 · 第三十五批 D2b 发布指针刷新候选（待维护者验收）

**基线**：PR #103 已获得维护者合并授权并 Squash 合并到 main，提交 `5f45bacbc90dd841dfb8b1992605d4652464361a`。D2a Windows 全量单测 662/662、HTTP E2E 62/62、`vp check` 364/216、`docs:check` 89 份、完整 `ready` 退出码 0。本轮 D2b 新增测试**尚未实际运行**。

D2b 增量测试覆盖：单次定时刷新对新发布代次切版；未变化发布指针仍验证权限与 SHA-256；离线 1x/2x/4x 有界退避并在恢复时重读发布快照；401/403/404 撤权和坏摘要停止自动刷新；隐藏页清除正文、重显时拒绝回退；请求无响应触发超时撤下旧画面并恢复；手动/定时并发单 GET；跨工程旧回包和已取消定时回调失效；合法新代次回滚与非法代次变更；stop 资源清理与非法配置/工程 ID 拒绝。

维护者在 Windows 的独立验收建议：

```powershell
git fetch origin
git switch --track origin/feat/b35-d2b-release-pointer-refresh
git rev-parse HEAD
vp check
Write-Host "vp check 退出码：$LASTEXITCODE"
pnpm run test:unit
Write-Host "单测退出码：$LASTEXITCODE"
pnpm run docs:check
Write-Host "文档检查退出码：$LASTEXITCODE"
pnpm run ready
Write-Host "完整质量链退出码：$LASTEXITCODE"
```

若本地已有同名分支，使用 `git switch feat/b35-d2b-release-pointer-refresh` 并执行 `git pull --ff-only`。切换前先处理未提交修改；D2b 不增加 Prisma 模型或迁移，默认无需对冻结开发库、生产库或隔离库执行数据库部署。不得把代码存在、模拟时钟单测或旧批次的 Windows 结果误记成 D2b 实测通过。生产发布门禁、PLC/DCS 写入均继续默认拒绝。

## 2026-11-20 · 第三十五批 D3/D4 双框架已发布运行 UI 候选（待维护者实测）

D2b PR #104 已按维护者授权合并，main 合并 SHA `95c1c0e4b3423ba9acfcf425f3b82de304f04633`；Windows 实测 D2b 的 `vp check` 366/218、单测 677/677、HTTP E2E 62/62、`docs:check` 89 份，`ready` 退出码 0。此批新增两套“已发布运行”入口、共享静态发布 SVG 渲染与对应单测；**未在当前候选 HEAD 上执行任何质量检查**。

候选验收边界：React/Vue 导航均独立出现已发布运行入口，未输入工程 ID 时零发布 API 请求；非法 ID 无网络请求；未授予 release:read 或无有效 Cookie 返回安全拒绝；未发布返回独立状态；真实已提交发布快照通过 SHA-256 校验才可显示静态 SVG；断网、10 秒超时、撤权、代次回退及切后台都必须撤下旧画面；停止/导航离开清除会话，返回时不会恢复草稿或 Demo；静态 SVG 不填充模拟 Tag、没有现场 GOOD，BAD 占位不当作故障诊断。

建议维护者 Windows 在最新 PR HEAD 上执行：

```powershell
git status --short
git fetch origin
git switch --track origin/feat/b35-d3-d4-dual-published-runtime-ui
git rev-parse HEAD
vp check
Write-Host "vp check 退出码：$LASTEXITCODE"
pnpm run test:unit
Write-Host "单元测试退出码：$LASTEXITCODE"
pnpm run docs:check
Write-Host "文档检查退出码：$LASTEXITCODE"
pnpm run ready
Write-Host "完整质量链退出码：$LASTEXITCODE"
```

如果本地已有分支则正常 switch/pull；提交前处理工作区未保存修改。本批不需要 Prisma 迁移。**真实双浏览器 Keycloak/HTTPS、release:read 独立授权、无发布/已发布/撤权和可见性等 E2E 尚未执行**，不可把静态检查和 Demo 浏览器测试视为正式发布 Runtime 工业安全验收。

## 2026-11-20 · 第三十五批 D5a 真实 OIDC/HTTPS 已发布运行只读拒绝候选（待验收）

基线：PR #105 已处于 Merged，合并 SHA `637ebbce3191c998b3264733645da947a3739e9f`，与 main HEAD 一致。维护者此前日志确认 PR #105 单测 680/680、NestJS HTTP E2E 62/62、React/Vue/Server 构建通过，`vp check` 370/222、`docs:check` 89 份及完整 `ready` 退出码 0，但未提供本地 SHA；不作为 D5a 的验收证据。

D5a 独立候选包含只读浏览器安全门禁、10 项 Node cases 和真实双 Origin OIDC 浏览器运行程序。候选源文件**尚未在 Windows 上实际运行**，不能声称类型/Lint、自动测试、真实 IdP、TLS 或浏览器专项通过。

候选 Windows 验收顺序：

```powershell
git status --short
git fetch origin
git switch --track origin/test/b35-d5a-published-runtime-oidc-readonly
git rev-parse HEAD
pnpm run test:published:oidc:config
Write-Host "D5a 门禁单测退出码：$LASTEXITCODE"
vp check
Write-Host "vp check 退出码：$LASTEXITCODE"
pnpm run docs:check
Write-Host "docs:check 退出码：$LASTEXITCODE"
pnpm run ready
Write-Host "ready 退出码：$LASTEXITCODE"
```

真实浏览器专项仅在先按 `docs/HARNESS.md` 核对本机可信 Keycloak/HTTPS 双 Origin、预绑定身份、证书 CA 和当前数据库目标**之后**，另行显式运行：

```powershell
pnpm run test:published:oidc:browser
Write-Host "真实发布只读浏览器专项退出码：$LASTEXITCODE"
```

如本地分支已存在，正常 `git switch` 并 `git pull --ff-only`，先保护工作区未提交修改。

**边界**：D5a 只验证随机不存在工程的拒绝，绝不创建工程、发布记录、数据库授权或写入。真实已授权 `release:read`、已发布快照、ACL 撤销、页面隐藏/恢复与断网专项另行实现，禁止将 D5a 自动化当作全部 D5 验收。生产 `ProjectReleaseSafetyGate` 继续 fail-closed，冻结开发库不得被执行迁移操作。

## 2026-11-20 · 第三十五批 D5a 浏览器原生 setter Lint 修复（PR #106，待 Windows 复验）

维护者在 D5a 候选 `test/b35-d5a-published-runtime-oidc-readonly` 上运行 `vp check --fix`，实际得到 224 个文件、**0 错误 / 1 条 `typescript(unbound-method)` 警告**，位置为发布读取脚本 `HTMLInputElement.prototype.value` setter 解引用。该次检查不能记录为零警告通过。

修复仅涉及 D5a 页面输入注入：改用 `Reflect.set(inputPrototype, "value", projectId, input)` 通过原生属性 setter 绑定输入框接收者，保留安全 ID 校验、缺失 setter 拒绝、冒泡 `input` 事件和真正的 React/Vue 页面交互。在原 10 项 Node 安全门禁中扩充受控输入 setter/事件/VM 独立作用域回归；不放宽真实 404、同源只读请求、Token/Cookie 脱敏或服务端安全门禁。

**已执行的仅是协作环境 Node.js 22 等价函数隔离行为验证：5/5 检查通过。** 该环境不能解析 github.com，未检出完整仓库，所以没有运行真实 `test:published:oidc:config`、`vp check`、`docs:check`、`ready` 或真实 Keycloak/HTTPS 浏览器专项；待 Windows 维护者按上文 D5a 验收顺序在最新 HEAD 复验，不得用该局部验证冒充整仓通过。PR 保持 Draft、不合并。

## 2026-11-20 · D5a Windows 离线质量通过，真实登录后等待作用域错误（PR #106，待复验）

维护者在 Windows 实际运行 D5a 的 `pnpm run test:published:oidc:config` **10/10 通过，退出码 0**；`vp check` **372 个格式文件 / 224 个受检文件零警告、错误，退出码 0**；`pnpm run docs:check` **89 份通过，退出码 0**；完整 `pnpm run ready` **680/680 单元测试、62/62 服务端 E2E、双框架和服务端构建完成，退出码 0**。该日志未记录 `git rev-parse HEAD`，不能将结果绑定到最新远程 SHA。上一节 E-070 的原生 setter Lint 故障已由 Windows 检查关闭。

真实 `pnpm run test:published:oidc:browser` 在维护者人工 Keycloak 登录成功后输出“正式发布运行只读专项真实登录失败”，退出码 **1**。经仓库源码定位，该文本对应共享 `waitForLogin` 已返回后 React/Vue 循环中的错误等待：`waitForState` 引用了 `run()` 局部 `browser`，又重复执行 CDP evaluate，`ReferenceError` 被通用捕获吞没。不是已证实的 Keycloak/HTTPS/BFF 登录失败。

E-071 候选仅修正等待回调执行、收紧导航异常重试，并将首次 OIDC 登录与 React/Vue BFF 后续会话检查的失败标签分离；Node 门禁增加 2 项，**修复后完整 Windows 质量链和真实浏览器专项均待重新验收**。不修改正式发布授权、ACL、迁移或生产安全门禁；PR 仍为 Draft，未合并。

## 2026-11-20 · D5a Windows HEAD 绑定质量通过，真实浏览器失败阶段待定位（E-072）

维护者提供本地 `git rev-parse HEAD` = `e12599a94c0c11f97e95a26ff978281812ee39ac`，`test:published:oidc:config` **12/12 通过**，`vp check` **372 文件格式正确 / 224 文件零警告错误**，`docs:check` **89 份通过**，单测 **680/680**、服务端 HTTP E2E **62/62**，完整 `ready` **退出码 0**；E-071 等待作用域修复已通过该 HEAD 的离线质量检查。随后独立 `test:published:oidc:browser` 在人工登录后输出统一脱敏错误，**退出码 1**。现有错误不能定位到具体页面步骤，也不能视为 Keycloak 登录失败或浏览器崩溃。浏览器在 `finally` 中按设计关闭隔离 Profile。

E-072 候选增加固定阶段和安全错误类别诊断，登录后等待 React/Vue 实际导航 DOM 完成再进入页面，防止页面尚未渲染时误点。新增两项 Node 防回归，预计由 12 项增至 14 项。本批**尚未在 Windows 执行修复后的门禁、完整 `ready` 与真实浏览器专项**；不能将上一 HEAD 的通过日志当作新提交的执行证据。未修改 NestJS、Prisma、用户 ACL、正式发布指针、生产发布门禁或工业设备写入。

## 2026-11-20 · D5a 最终真实双框架验收并合并 PR #106

维护者 Windows HEAD `1b7eaab6e4637361e4c84d316902a62cd6f09d9a` 的离线安全门禁 **14/14 通过**，`vp check` **372 文件格式正确 / 224 受检零告警错误**，`docs:check` **89 份通过**，`pnpm run ready` 单测 **680/680**、服务端 HTTP E2E **62/62**、React/Vue/Server 构建完成且完整退出码 **0**。独立 `pnpm run test:published:oidc:browser` 在真实 Keycloak/HTTPS 双 Origin 中 React/Vue 两端均验证相同可信主体、发布入口、无选择时零请求、随机不存在工程 GET 404、安全拒绝、零发布 SVG 和零工程写入，退出码 **0**。经明确授权 PR #106 Squash 合并，合并 SHA 与 `main` HEAD 均为 `fede2b649c4c6d6ca0ffcc79ee3b56ccef9d932a`，E-071/E-072 已关闭。该验收**不涵盖**真实授权、发布快照、撤权或故障恢复。

## 2026-11-20 · 第三十五批 D5b1 真实授权只读状态专项候选（待 Windows 验收）

在已合并的 D5a 基线上新增 `test:published:oidc:authorized:config`（默认加入 `ready`）和 `test:published:oidc:authorized:browser`（必须由维护者在可信本机 Keycloak/HTTPS Lab 中主动启动）。脚本只接受 `--status UNRELEASED|RELEASED --project-id d5b-(unreleased|released)-<UUID v4>` 且状态与前缀必须一致。必须使用事先由授权维护者创建的、真实绑定当前登录主体独立 `release:read` 权限的本机隔离工程；脚本本身**不执行**创建工程、ACL 授予、正式发布或任何数据库写入。

真实浏览器操作使用 D5a 的同源 GET 门禁与真实 DOM 导航，确保两端同一 BFF 主体、选择前零发布请求、目标仅请求一次 `GET /api/v1/projects/:projectId/releases/current` 且 HTTP 200；`UNRELEASED` 必须显示无 SVG、generation 0，`RELEASED` 必须由共享 Core/Runtime 完整性校验后展示非空 SVG 与正修订号/代次，两端状态摘要一致，Tag 均维持 `UNAVAILABLE`。不输出工程正文、凭据、工程 ID 或 SVG 源码，异常只报告固定阶段。**不能使用生产发布 API 构造测试数据**，因为 `ProjectReleaseSafetyGate` 仍默认拒绝；已发布场景只有预置合法隔离快照才能进行，未预置则应拒绝并记录阻塞，不能伪装测试通过。

候选预计新增 **7 项** Node 安全测试（尚未在 Windows 实测）；仓库修改、`vp check`、`docs:check`、`ready` 与真实 Keycloak/HTTPS 授权场景仍需完整验证。没有启动真实数据库写入、调整生产发布安全门禁或开放工业设备写入。

## 2026-11-20 · D5b1 Windows 离线通过，真实授权读取在示例 ID 处失败（E-073）

维护者实际运行 `test:published:oidc:authorized:config` **7/7 通过，退出码 0**，`vp check` **374 文件格式正确 / 226 受检零告警**，`docs:check` **89 份通过**，完整 `pnpm run ready` **680/680 单测、62/62 HTTP E2E、React/Vue/Server 构建完成，退出码 0**。原始完整质量日志未附 `git rev-parse HEAD`；不能将结果严格绑定到后续修复提交。

随后维护者直接使用 HARNESS 中展示的 `d5b-unreleased-12345678-1234-4234-8234-123456789abc` 示例 ID。真实 Keycloak 登录成功，React BFF、导航与输入成功；在 React 发布读取阶段输出“异常已脱敏”，专项 **退出码 1**，Vue 未执行。该示例 ID 的真实工程存在性和独立 `release:read` ACL **尚未得到证实**；原脚本只等待成功状态，可能将 HTTP 404 等受控拒绝误报为超时，不能从本日志断定实际 HTTP 状态。

E-073 候选改为同时识别成功/拒绝/离线/错误终态，对单一 GET 的 HTTP 404（工程不存在或未授权）、401、403、非 200 与客户端状态不一致分别固定脱敏诊断；新增 3 项 Node 回归，预计从 7 项增至 10 项；HARNESS 改为人工输入已存在工程 ID，不再提供可直接复制的虚构 UUID。保持 D5b1 一次只读 GET、零数据库写入、默认发布安全门禁 fail-closed。新提交的 Windows 全量 `ready`、真实 UNRELEASED/RELEASED 两种授权浏览器仍待验证，PR 保持 Draft。

## 2026-11-20 · D5b1 专用未发布工程准备候选（明确授权、尚未执行）

维护者实际验证 Docker `adui_scada` 数据库完成 7/7 Prisma 迁移、未解决迁移 0、保留 39 工程/168 ACL、39 条有效 UNRELEASED 状态和 0 发布事件；此前已备份 SHA-256 校验并在隔离恢复副本上完成 `pg_restore` 和迁移回放。随后授权仅为本机可信 Lab 创建一个 D5b1 专用未发布工程并为已验证 `lab-engineer` 授予该工程独立 `release:read`。

新增 `scripts/prepare-oidc-published-unreleased.mjs` 和 9 项 Node 安全回归；默认只读预检，显式 `--apply --confirm-lab adui_scada` 才调用受保护的工程创建 HTTP API 并在 SQL SERIALIZABLE 事务内加一条 ACL。已有工程、其他权限、发布状态与工业设备不写入。失败后不自动删除已创建工程，须按 ID 单独核查。工具编写阶段已完成 V8 隔离函数行为检查（7 项基本检查通过），**并非整仓 Node 9/9 或 Windows 真实数据库/浏览器测试通过**。新提交的 `test:published:oidc:fixture:config`、`vp check`、`docs:check`、`ready` 和真实夹具写入/双框架读取仍待执行。PR #107 保持 Draft，不提前合并。

## 2026-11-20 · D5b2 本机双框架发布只读故障注入（待真实验收）

在已由维护者成功完成的 PR #107 / D5b1 真实授权 `UNRELEASED` 基础上，新增 9 项本地 Node 故障模拟安全用例和 `test:published:oidc:offline:browser`。先通过真实 Keycloak/BFF、React/Vue HTTPS 同源读取已授权工程，后**仅在浏览器 JS Fetch 层**模拟一次精确 GET 网络异常，检查离线态清空、Tag 质量 `UNAVAILABLE`、真实刷新恢复与停止读取，所有工程 API 受先前只读门禁保护。绝不在 DB 写入、删除 ACL、变更发布指针或启用设备输出。本批尚未运行 Windows Node/浏览器测试、`vp check` 和完整 `ready`，不要将模拟故障表述为真实 TCP 断网。

## 2026-11-20 · D5b3 只读模拟 HTTP 404 安全拒绝专项（待 Windows 真实验收）

前置证据：维护者 D5b2 Windows `test:published:oidc:offline:config` 9/9、`vp check` 378/230 零警告、`docs:check` 89 份、`ready` 680/680 单测和 62/62 E2E 且最终退出码 0；真实 React/Vue HTTPS Keycloak 浏览器首次读取→单次模拟 Fetch 网络失败→恢复与停止退出码 0；PR #108 已 Squash 合并至 `main`，提交 `0b073e574daf93c9b521c53bf56a8ebdc125a525`。

新 D5b3 只新增 browser 测试和 Node 9 项安全门禁：通过真实受保护 GET 200 确认当前 UNRELEASED，浏览器仅为当前工程模拟一次本地 404（非真实授权拒绝），验证 `denied` 无快照及清空状态，再通过真实 GET 200 恢复、停止读取。不删除真实 ACL，不写工程，不发布，设备安全边界不变。新增 `test:published:oidc:denied:config` 进入 `ready`，手工浏览器为 `test:published:oidc:denied:browser`。新代码尚未在 Windows 运行，真实 ACL 撤销和 RELEASED 快照仍待独立验收。

## 2026-11-20 · D5b3 Windows 全量验收完成 / D5b4a 只读预检候选

维护者提交真实日志：D5b3 Node 安全门禁 **9/9**，Vite+ **380 个格式文件/232 个受检文件零告警**，Markdown **89 份**，完整 `ready` 最终退出码 **0**，包含 **680/680** 单测与 **62/62** 服务端 E2E、React/Vue/NestJS 构建；双框架真实 Keycloak/HTTPS 授权读取、浏览器模拟单次 404、真实授权恢复及停止均退出码 **0**。该实测与“真实 ACL 撤销”有明确区别。PR #109 Squash 合并 `main@33c8d31d8eae6c46b8a3ab5ddaabf44a3f8fa227`。

新增 D5b4a `preflight-oidc-published-revocation.mjs` 和 **10 项** Node 只读安全测试，根 `test:published:oidc:revoke:preflight:config` 纳入 `ready`。真实预检命令为 `pnpm run oidc:lab:published:revoke:preflight`，严格本机 Keycloak/HTTPS 与 PostgreSQL 目标；事务为 `REPEATABLE READ READ ONLY`，在 ROLLBACK 后结束，核对原 D5b1 测试夹具及授权、迁移、预绑定身份，D5b4 工程必须尚不存在。没有 INSERT/UPDATE/DELETE/发布或浏览器写入，不能使用旧 D5b1 工程做真实撤权。新 Node 和本机数据库预检尚未实测，PR 继续保持 Draft，等待维护者验证。

## 2026-11-20 · D5b4a 已验收合并，D5b4b 隔离工程准备候选

D5b4a 真实本机 PostgreSQL READ ONLY 预检和 Windows 质量链均由维护者确认退出码 **0**。新增 10/10 Node；`vp check` 382/234 零告警，`docs:check` 89 份；完整 `ready` 680/680 单测、62/62 E2E、React/Vue/NestJS 构建成功，退出码 0；PR #110 Squash 合并至 `main@bbcf827b95d609b73052aaa2076d137ae01e92b5`。数据库无 D5b4 工程，原 D5b1 专用工程和四项 ACL 未变。

本批 D5b4b 只新增独立测试工程准备脚本与 11 项 Node 守卫：命令 `oidc:lab:published:revoke:fixture` 默认仅只读检查前置条件，唯一候选写入模式要求 `--apply --confirm-lab adui_scada` 且需维护者另外授权；正式工程 API 仅创建 `d5b4-revoke-<UUIDv4>` 的最小空白首版；新增 ACL 只允许该工程的 `release:read`，整个过程中事务内核对 D5b1 原 ACL 保持完整。真实浏览器在创建后只读验证 200/UNRELEASED。未在本批执行写入、撤权或双框架 HTTP 404 真实验收。候选 Windows `ready` 与真实预检尚待执行，不能计入已通过项。

## 2026-11-22 · D5b4b 已验收合并，D5b4c 单工程只读预检候选

维护者提交 Windows 真实日志：D5b4b 安全门禁 **11/11**、`vp check` **384 格式文件 / 236 受检文件零警告**、`docs:check` **89** 份、完整 `pnpm run ready` **680/680** 单测与 **62/62** E2E，双框架与 NestJS 构建成功，退出码 **0**；真实 PostgreSQL Lab 默认只读预检退出码 **0**。PR #111 Squash 合并到 `main@67526a8972f90325ed534ef8c05a5d43cffd7357`；**尚无 D5b4 工程或真实撤权**。

新增 D5b4c `preflight-oidc-published-revocation-target.mjs` 和 10 项 Node 只读安全测试；严格从参数传入受控 `d5b4-revoke-<UUIDv4>` 工程，PG `REPEATABLE READ READ ONLY` 原子快照比对 D5b4 工程唯一性、首版/审计/未发布、恰好四项权限以及 D5b1 基线工程完整性。结束后 ROLLBACK，拒绝任何工程/ACL 写入。新专用工程尚未创建，真实预检不应被当成已通过；Windows 质量链和 Node 10 项仍待验收。

## 2026-11-22 · D5b4c 首轮 Windows 质量链 5 秒超时与最小修复候选

维护者提交的真实日志显示：`test:published:oidc:revoke:target:config` **10/10 通过**，`vp check` **386 格式文件/238 受检文件零告警**，`docs:check` **89 份**；完整 `ready` 的单元测试运行到 **679/680**，仅原有 `project-api.store.spec.ts` 接近 2 MiB 边界用例在 Vitest 默认 **5000ms** 内没有完成（该用例耗时约 14.1 秒），因此 `ready` **退出码 1**；后续 E2E、文档和构建**没有执行**，不可写成通过。D5b4 独立工程还未创建，实际数据库只读目标核验尚无夹具且未运行。

PR #112 补丁仅优化测试用例构造方式：把循环里最多 256 次整份接近 2 MiB JSON 序列化，改为初始 1 次和完成时 1 次序列化，中间累积 ASCII 字段与填充值的精确字节；保持每字段 8192 字符上限、请求容量 `PROJECT_SNAPSHOT_MAX_BYTES - 24`、受控超限异常、事务和工程 INSERT 零调用的断言。无生产代码、权限、Prisma 或快照上限变更。新逻辑仅作隔离纯 JS 等价性检查；`vp test run apps/server/src/projects/project-api.store.spec.ts`、`vp check`、`docs:check` 和完整 `pnpm run ready` **仍需在 Windows 当前最新 PR HEAD 重新执行**。参见 `docs/AI_MISTAKES.md` E-074。

## 2026-11-22 · D5b4c PR #112 Windows 修复后全量质量链通过（合并前验收）

维护者上传的 Windows PowerShell 原始输出确认：`pnpm run build:core` 成功；`vp test run apps/server/src/projects/project-api.store.spec.ts` **13/13**，其中接近 2 MiB 的合法请求与超限拒绝用例 **103 ms**，整份定向测试 **122 ms**。新增 `pnpm run test:published:oidc:revoke:target:config` **10/10**；`vp check` **386 个文件格式正确、238 个受检文件零警告/Lint/类型错误**；`pnpm run docs:check` **89 个 Markdown 通过**。修复后完整 `pnpm run ready` 包含 **57/57 单元测试文件、680/680 测试**（近 2 MiB 用例全量并行耗时 **254 ms**）、**6/6 HTTP E2E 文件、62/62 测试**、SSE/本机安全配置及 React/Vue 与 NestJS 构建，命令最终打印 **退出码 0**。首轮 **679/680、退出码 1** 的历史失败记录保留，不代表当前仍受该超时阻塞。

GitHub 合并前复核 PR #112 候选 HEAD 为 `061c42ba756ccbf8d91788a57f615c1faac9b406`，对 `main@67526a8972f90325ed534ef8c05a5d43cffd7357` 领先 3 提交、落后 0 提交，Draft 且 Assignee 为 `@adui-dev`。**原始 Windows 复验日志未包含本地 `git rev-parse HEAD`**，因此不把运行结果伪称为对该 SHA 的严格本机绑定。本段属于验收后文档补录，不能视为补录提交再次完成 Windows `docs:check` 或 `ready`。

本小批只完成独立工程**存在后**的只读 SQL 门禁和离线安全测试。维护者尚未授权创建 `d5b4-revoke-<UUIDv4>` 工程，故真实 PostgreSQL 目标预检前置条件不足，**未运行、不得伪造成功**；没有执行 ACL 删除、恢复、真实授权 404、发布状态写入或工业设备操作。后续创建专用工程与真实撤权须分别获得明确授权。

## 2026-11-22 · D5b4d 真实撤权前后只读验收契约（未执行的测试计划）

已核对 `scripts/preflight-oidc-published-revocation-target.mjs` 的真实只读事务、`scripts/prepare-oidc-published-revocation.mjs` 的显式写入入口，以及既有 D5b1/D5b3 双框架发布读取脚本。当前实现的 D5b4c 目标只读预检必须先有唯一合法专用工程；D5b3 的 404 为浏览器内部模拟，不是生产服务端真实 ACL 撤销后的 404。下一阶段验收矩阵与前置条件详见 `docs/HARNESS.md`。

本次仅更新文档规划，无业务代码/权限/SQL/迁移/脚本变动，未连接数据库、未创建专用工程、未撤销或恢复 ACL、未启动真实 Keycloak 浏览器专项。**没有执行 D5b4d 新增的 Node、Windows `vp check`、`docs:check` 或完整 `ready`；不得将 PR #112 的验证结果记作本分支测试通过。** 后续任何新增写入操作需单独明确授权，且不得复用旧 D5b1 工程。

## 2026-11-22 · PR #113 D5b4d 双阶段真实只读浏览器候选与离线安全门禁

新增 `scripts/test-oidc-published-revocation-readonly.mjs` 与 `scripts/test-oidc-published-revocation-readonly.cases.mjs`，根 `test:published:oidc:revoke:readonly:config` 加入 `ready`，`test:published:oidc:revoke:readonly:browser` 仅人工执行。离线测试定义 **15 项**，包括严格阶段/随机 ID、CDP 自包含原生输入、响应不篡改、真实 Fetch 状态、no-store 与重定向拒绝、POST/跨 Origin 拦截、200/404 不可互换、401/403 拒绝、非法页面状态、额外 GET、资源清理及异常脱敏；这些是**用例定义数量，并非 Node 14/14 通过证据**。

本次从 GitHub 回读脚本并移除 ESM import/export 后，在隔离 V8 中完成两份脚本语法解析；选取主脚本的 12 条纯函数 Mock 路径进行对照，**12/12**；另用隔离 V8 配合受限 Node 断言/测试函数代理执行本批 15 条源测试定义，**15/15**。这两项均**不是**正式 Node `node --test`、Chrome 或 PostgreSQL 实测。这只能作为有限开发自检；**Windows 真实 Node 15 项、`vp check`、`docs:check`、完整 `ready`、React/Vue 登录浏览器与真实数据库只读检查仍未运行**。新增文档提交本身亦未经 Windows 质量链验证，具体 HEAD 需 Windows `git rev-parse HEAD` 对照。

没有创建 D5b4 专用工程、进行数据库 INSERT/DELETE/UPDATE、撤销 ACL、恢复权限、正式发布、工程内容写入或工业设备操作。新浏览器脚本的 `after` 阶段即使返回 HTTP 404，也**不证明 ACL 被真实撤销或工程真实存在**，后续必须单独授权、执行真实 PostgreSQL 撤权后只读审计并核对旧 D5b1 基线完整。

## 2026-11-22 · D5b4e 撤权后 PostgreSQL 只读审计候选（待 Windows 与真实数据库授权）

PR #113 Windows 原始日志：D5b4d Node 15/15、`vp check` 388 个格式文件/240 受检文件零告警、`docs:check` 89 份、`pnpm run ready` 680/680 单测和 62/62 HTTP E2E、React/Vue/NestJS 构建成功，退出码 0；经维护者明确授权 Squash 合并至 `main@19f027838908a385f5966cc4285f41528a436dde`。日志没有本机 `git rev-parse HEAD`，不得把它写为严格 SHA 验收。真实 D5b4 工程、ACL 撤销和双框架服务端撤权 404 没有执行。

本小批仅在 `scripts/preflight-oidc-published-revocation-target.mjs` 增加撤权后阶段严格 ACL 断言，**复用原 SQL、固定身份/迁移及只读事务**；新建独立 `scripts/preflight-oidc-published-revocation-after.mjs` CLI 和 **11 项** Node 安全用例。原 D5b4c 撤权前默认四项权限检查保持不变。根 `test:published:oidc:revoke:after:config` 加入 `ready`，真实数据库 `oidc:lab:published:revoke:after` 不加入 `ready` 且必须由维护者另行授权准备真实目标工程后手工执行。

协作端从 GitHub 回读新旧源码并以隔离 V8 模拟运行原 10 项与新增 11 项断言，**21/21** 符合预期，相关脚本 V8 语法解析通过。**该结果不是 Node `node --test`、Windows `vp check`、`docs:check`、完整 `ready` 或真实 PostgreSQL 证明**；本 PR 尚无这些独立验收结果。未连接数据库、未创建工程、未撤销/恢复 ACL、未执行 SQL 写入、未修改发布状态或工业设备。单次“恰好三项 ACL”快照也无法独立证明历史撤权操作确实发生。

## 2026-11-22 · D5b4f 同一阶段真实只读验收编排候选

维护者提供的 PR #114 Windows 日志：D5b4c 10/10、D5b4e 11/11、`vp check` 390 格式文件/242 受检零警告、`docs:check` 89 份、完整 `ready` 680/680 单测及 62/62 HTTP E2E，React/Vue/NestJS 构建成功且退出码 0。该 PR 已按维护者明确授权 Squash 合并至 `main@aa512cf30d4b524f187d6cb8e46c77840fd72036`。用户日志未包含 `git rev-parse HEAD`，不虚构本机 SHA 对照。

D5b4f 只新建只读编排脚本与 10 项 Node 安全测试，使用同一显式专用工程 ID，分别对 `before` 和 `after` 执行**已有 PostgreSQL 阶段只读核查、已有 React/Vue 真实只读 GET、重复 PostgreSQL 只读核查**，任一步失败即停止。子进程通过 `process.execPath` 固定 Node 脚本/参数执行且 `shell:false`，不调用数据库写入、工程创建或 ACL 撤销/恢复；真实命令没有纳入 `ready`，只有离线门禁加入。历史 D5b4a～e 的安全契约和生产源码未更改。

已回读 GitHub 脚本并在隔离 V8 以受控 Node Assert 模拟执行新测试定义 **10/10**，两份脚本 V8 语法通过。**尚未运行** Windows 原生 `node --test`、`vp check`、`docs:check`、完整 `ready`，也没有已授权的 D5b4 专用工程、真实撤权、前后浏览器或 PostgreSQL 专项结果。跨阶段验收、真实 ACL 变更及生产/设备安全仍未完成。

## 2026-11-22 · D5b4g 单条撤权事务代码候选与验收边界

维护者 PR #115 Windows 日志已确认：D5b4f 离线安全用例 **10/10**，`vp check` **392 个格式文件/244 受检零警告错误**，`docs:check` **89 份**，完整 `pnpm run ready` **680/680 单测、62/62 NestJS HTTP E2E、React/Vue/NestJS 构建成功、退出码 0**。PR #115 经明确授权 Squash 合并至 `main@7fa1ad5734aed653140cb0ec56a1473d036a8cd4`；上传日志未包含本地 `git rev-parse HEAD`，不假设 Windows SHA 完全一致。

新候选仅增加 `scripts/revoke-oidc-published-read-target.mjs` 与 **13 项**对应 Node 安全测试，根 `test:published:oidc:revoke:single:config` 进入 `ready`，真实 `oidc:lab:published:revoke:single` 不进入自动链。它只在明确确认的未来本机 Lab 中，复用 D5b4c/e 原只读查询与完整三/四 ACL 断言；默认只读，未来写入需精确 `--apply --confirm-lab adui_scada --confirm-project <同一目标 ID>`；事务锁内只能删除专用工程单条 `release:read`，对旧 D5b1 和其余三项权限始终只读，失败回滚、未知 COMMIT/后置只读失败禁止自动重试或授权恢复。抽取的共用查询不改变 D5b4c/e 原事务次序和只读性质。

从当前 GitHub 候选源码执行**隔离 V8/Mock 模拟**：新增 D5b4g **13/13**、原 D5b4c/e **21/21**，三项脚本语法解析通过。此项**不是**正式 Windows Node、真实 PostgreSQL、`vp check`、`docs:check` 或完整 `ready` 通过证明；正式质量链与任何真实写入执行均未进行。本轮未创建 D5b4 专用工程、未连接真实数据库、未执行 DELETE/INSERT/UPDATE、未撤销或恢复 ACL、未修改工业设备。

## 2026-11-22 · D5b4 真实单条 ACL 撤销与 React/Vue 前后验收已通过

维护者已明确授权在可信本机 OIDC Lab 中仅为一份新 `d5b4-revoke-<UUIDv4>` 专用工程执行真实创建、独立 `release:read` 授权及一次定向撤销；原 D5b1 工程不得写入。以下结论来自维护者两轮 Windows PowerShell 实际日志，**不是离线 Mock、模拟 404 或本协作端直接连接数据库的结果**。真实测试工程 ID 以维护者本地日志为准，不在公开验收文档完整披露。

- **D5b4b 创建成功**：脚本首先确认无其他 D5b4 专用工程，随后使用真实 Keycloak/BFF 会话经正式工程 API 创建唯一新工程；数据库事务添加该工程一条 `release:read`，真实发布 GET 200 / UNRELEASED 验证通过。创建后未重试，也未自动删除或清理测试工程。
- **D5b4c/f 撤权前成功**：明确传入同一真实工程 ID，PostgreSQL `REPEATABLE READ READ ONLY` 验证其首版、审计、零发布、恰好四项 ACL 与原 D5b1 四项授权完整；`--phase before` 按数据库只读 → React/Vue 真实 HTTPS 同源读取各一次 HTTP 200 → 数据库只读复核顺序完成，两个框架均通过停止读取后的资源清理。
- **D5b4g 单条权限撤销成功**：写入前单独只读预检通过；维护者随后明确调用一次 `--apply --confirm-lab adui_scada --confirm-project <同一 ID>`。脚本报告定向 `release:read` 撤销及提交后的独立 PostgreSQL 只读审计通过；没有自动重试、ACL 恢复或发布状态变更。
- **D5b4e/f 撤权后成功**：单独 `oidc:lab:published:revoke:after` 确认专用工程仅缺少 `release:read`、其余 `project:read` / `version:read` / `version:append` 完整且原 D5b1 工程不变。`--phase after` 按数据库只读 → React/Vue 真实 HTTPS 同源 GET 各一次 HTTP 404 / denied → 停止读取清理 → 数据库再次只读复核完成，最终打印本阶段三项检查通过。

维护者**曾在实际撤权之前提前运行** D5b4e `after` 命令，返回“独立工程 release:read 权限不符合预期”，D5b4f `after` 则在首次数据库核查失败后停止；这是正常 fail-closed，不属于真实撤权失败。随后按顺序执行 D5b4g 单条撤权，再次执行后置审计和双框架检查才真正通过。此前仅打印的“闭环通过”手工 `Write-Host` 不能作为证据；本结论依赖后续真实命令完整成功输出。

**核验证据边界**：用户提交的日志未逐条打印 `$LASTEXITCODE` 或本机 `git rev-parse HEAD`，但 D5b4f 最终成功消息只有在子步骤均返回 0 时才会输出，且没有失败或异常输出。因此记录为**基于本机真实命令成功输出的专项验收通过**，不宣称已独立核验本机提交 SHA。GitHub 记录时 `main@2dd95347c86c15261dfb71f6f0a756d9d0a61362` 是当前已合并实现，但不能据此逆推本机 HEAD 精确一致。本次文档补录没有重新运行 Windows `vp check`、`docs:check`、`ready`。

**未覆盖**：真实发布态 `RELEASED`、Studio 画布/IndexedDB 草稿字节级保护、撤权期间多标签页竞态、长时断网与工业现场控制。因此仅将 **D5b4 独立测试工程的发布运行时真实撤权闭环** 标记通过，不升级为完整 SCADA 工业安全认证。测试工程保持撤权后仅三项基础 ACL 的现状，未获得额外授权前不得恢复权限或对其他工程撤权。

## 2026-11-22 · D5b5 Studio 同工程撤权后发布 GET 与本地草稿保护候选

PR #117 已按维护者明确授权 Squash 合并至 `main@3c2e51c385ddaacb5015b0ea600610e9f3f764a1`，补录 D5b4 真实专用工程创建、单条 `release:read` 撤销、React/Vue 200→404、前后 PostgreSQL 只读终验。该历史成功日志未附本地 Git HEAD 或所有独立退出码，补录文档时亦未重新执行完整质量链。

本小批新增 `scripts/test-oidc-studio-revoked-draft.mjs` 与 **11 项** `scripts/test-oidc-studio-revoked-draft.cases.mjs`，通过现有真实 Studio 工程列表 UI 只读打开同一仍拥有三项基础 ACL 的 D5b4 工程，在隔离浏览器存储本地草稿并形成未保存画布编辑，发起独立同源真实发布指针 GET 404，前后严格比对无网格 SVG、工程 JSON SHA-256、IndexedDB 草稿数及内容摘要、自动保存状态与 CAS 基线。项目 API 的非 GET 在页面脚本执行前被已审核的只读门禁阻断。该 GET **不是 Studio 正式发布状态消费流程**，不得宣称真实 401/404 迟到处理或多标签页竞争已通过。

从 GitHub 候选源码在隔离 V8/Mock 中完成两份脚本语法解析和 **11/11** 测试定义模拟执行，涵盖工程 ID 白名单、请求只读同源、404/no-store/非重定向、真实未保存图元准备、草稿/画布/CAS 漂移、额外请求和脱敏；**不是**原生 Windows Node、`vp check`、`docs:check`、完整 `ready`、真实浏览器或 PostgreSQL 实测。本批未运行任何真实远端写入，未重新授予或撤销 ACL、创建/恢复工程或修改服务端/工业设备。Windows 实际验证与浏览器结果待维护者补证。

## 2026-11-22 · D5b5 Windows 首轮失败与 E-075 跨 Realm 断言最小修复

维护者提供 PR #118 Windows 原始执行日志：`pnpm run test:published:oidc:revoke:studio:config` **11 项中 10 通过、1 失败**，唯一失败为独立 CDP 页面 GET 的请求记录 `assert.deepStrictEqual`，报告 `Values have same structure but are not reference-equal`，位于 `scripts/test-oidc-studio-revoked-draft.cases.mjs:90`。同轮 `vp check` **396 格式文件/248 受检零警告错误**，`docs:check` **89 份**通过；完整 `pnpm run ready` 中 Vitest **680/680** 通过，但在同一 D5b5 Node 用例处停止，**最终退出码 1**，未执行后续 HTTP E2E 和双框架构建。原日志未提供本机 `git rev-parse HEAD`。

**原因**：`runInNewContext` 独立 Realm 中构造的 `fetch` 选项对象被 Node 侧 Mock 缓存为嵌套属性，虽字段相同但严格相等还比较原型；之前隔离 V8/Mock 的简化 `deepEqual` 未覆盖 Node 原生跨 Realm 对象语义，因此此前“11/11 模拟符合预期”不能替代本次原生测试失败。**最小修复只改测试 1 行**，将 `requests` 以 `structuredClone` 转到当前 Node Realm 后继续严格 `assert.deepEqual`，并未修改生产代码、请求内容、参数白名单、GET/404/no-store、草稿保护断言或安全边界。

协作环境用 Node **v22.16.0** 的真实 `node:vm` / `node:assert/strict` 独立复现：旧断言触发 `ERR_ASSERTION`，新断言通过；请求方法、凭据、缓存、重定向、额外请求和多余字段六种负向篡改仍严格拒绝。**本修复 HEAD 的 Windows `node --test`、`vp check`、`docs:check`、完整 `ready` 均待维护者重新执行**。尚未执行 D5b5 真实 Keycloak/HTTPS 双框架浏览器；没有重新创建专用工程、恢复 ACL 或执行数据库写入。

## 2026-11-22 · D5b5 React/Vue Studio 真实已撤权发布 GET 本地保护专项验收通过

维护者在 Windows 本机 `main` 执行 D5b5 真实 Keycloak/HTTPS 浏览器专项，Git 工作区无未提交变更，`git fetch`、`git switch main`、`git pull --ff-only` 均正常；脚本设置 `expectedHead=039bfd01ecf34e3641556fc5536a6bda377cf732`，读取实际 `git rev-parse HEAD` 并检查相等，未抛出异常。这提供了**通过分支 HEAD 一致性校验**的证据；原始终端没有独立回显 `actualHead` 字符串，不能冒充直接打印的本地 SHA。

此前同一修复版本的 Windows 离线验收已完成：`test:published:oidc:revoke:studio:config` **11/11**、`vp check` **396 格式文件/248 受检零警告错误**、`docs:check` **89 份**、完整 `ready` **680/680 Vitest 单测、62/62 NestJS HTTP E2E、React/Vue/NestJS 构建成功、退出码 0**，已获明确授权合并 PR #118，Squash 后为上述 `main` HEAD。本次文档追加没有重新运行这些离线质量检查。

本次真实专项顺序和结果：

1. `pnpm run oidc:lab:published:revoke:after --project-id <既有已撤权 D5b4 工程 ID>`：D5b4e PostgreSQL 只读审计**通过**，工程仍仅缺少 `release:read`，其余三项工程/版本基础授权和原 D5b1 基线完整；未执行任何 ACL 写入或恢复。
2. `pnpm run test:published:oidc:revoke:studio:browser --project-id <同一工程 ID>`：真实受控 Keycloak BFF 登录后，**React** 按正式 UI 只读载入首版、在独立隔离浏览器保存 IndexedDB 草稿、新增未保存图元，执行一次同源真实发布 GET 404，逐项检查 SVG、工程 JSON 摘要、草稿数量与内容摘要、自动保存标记及 CAS 基线，全部保持不变；**Vue** 完成同样动作并通过。
3. 双框架脚本最终报告“同工程跨界面只读回归通过；没有创建工程、恢复 ACL 或写入服务端”；紧随其后的 `$LASTEXITCODE -ne 0` 保护分支未触发，最终人工成功输出只作为辅助，不独立替代脚本真实成功信息。

**正式结论**：D5b5 第一小批“React/Vue Studio 页面独立真实同源发布读取 404 后本地草稿和未保存画布保护”**真实浏览器验收通过**，且已使用先前完成撤权的现存专用工程，未创建新的数据库夹具或再次执行授权撤销。该结果是**真实浏览器与 PostgreSQL 只读回归**，不是浏览器模拟 404。

**不可扩大范围**：发布 GET 是从 Studio 页面发起的独立同源 Fetch，**不是** Studio 业务组件本身消费拒绝响应的发布状态机；草稿比较基于浏览器内读取值的记录数量和 SHA-256，而非 IndexedDB 物理文件字节；也未验证迟到 200/401/404 的真实时序竞态、同源多标签页同时编辑、真正生产设备或完整工业安全认证。后续专项应优先采用同一已撤权工程且零服务端写入的设计，不可为了重复构造撤权前状态恢复 `release:read`。

## 2026-11-22 · D5b5b 同源双标签页撤权后只读草稿保护候选

维护者 Windows 在 PR #119 文档分支执行 `docs:check` **89 份通过**、`vp check` **396 个格式文件/248 个受检文件零错误警告**，并明确授权合并；GitHub 已将文档 Squash 合并为 `main@8855becab403a334231be7b2fb253452a71c0c76`。用户日志未包含本地 `git rev-parse HEAD`，不把那次 Windows 结果严格绑定到 GitHub SHA，也不把此前 PR #118 的 `ready` 误写为此候选新增脚本的验收。

本小批新增 `scripts/test-oidc-studio-revoked-multitab.mjs` 与 **11 项**离线 `.cases.mjs`：复用已合并的 D5b5 单标签页 Studio 工程列表只读载入、SVG/JSON/IndexedDB 草稿/CAS 快照、真实发布 GET 404 安全断言及同源 Chrome 第二标签页连接/真实可见性切换。每个框架两标签都需属于同一真实 Keycloak/BFF 主体、首版修订号 1；**只在第一标签页手动保存一次本地 IndexedDB 草稿**，第二标签仅读取共享记录并建立自己的未保存图元。依次切换真实可见标签执行真实同源发布 GET 404、返回第一标签复核两页本地数据及零受阻工程 API Fetch。该流程**不调用任何服务端工程写入 API**、不创建测试工程、不恢复 `release:read`。

严格区别：本候选仅覆盖**同源双标签页并存、真实可见性切换、顺序只读 HTTP 404 与本地快照保持**；没有交错挂起多个 GET、模拟迟到 HTTP 200/401/404、验证 Studio 自身发布预检状态机，亦不覆盖 IndexedDB 物理文件字节一致性或工业控制认证。用户既有 D5b4 工程仍缺 `release:read`，原 D5b1 权限保持不变；若已不存在或被改变，脚本必须失败，不能调用写入修复测试状态。

已从 GitHub 分支回读三份相关 JS 脚本并执行**隔离 V8 语法解析**，新增 11 项测试在隔离 V8/Mock 中 **11/11 符合预期**。这个简化模拟无法证明 Node `node:vm` 跨 Realm 的原生 `deepStrictEqual` 或真实 CDP 行为，因此**不是**正式 Windows Node、`vp check`、`docs:check`、`ready`、Keycloak/HTTPS/Chrome 或 PostgreSQL 的通过证据。本分支正式质量链及真实浏览器专项均待维护者验收。

## 2026-11-22 · PR #120 D5b5b 双标签页测试未使用导入修复（待复验）

维护者 Windows 在 PR #120 的 `vp check --fix` 中发现 `scripts/test-oidc-studio-revoked-multitab.mjs:30` 的 `eslint(no-unused-vars)` 警告：导入了未使用的 `describeD5b5StudioFailure`；同轮工具报告 **0 个错误、1 条警告**，并完成格式化，故**不是零警告验收**。

远端候选仅删除这一项多余导入，保留双标签页专用的 `describeD5b5MultiTabFailure` 脱敏函数，未修改生产业务、工程 API、ACL 或测试断言。新增复盘为 E-076。当前协作环境不能执行维护者 Windows 的完整 Vite+/pnpm 与真实 HTTPS/Keycloak/Chrome 专项，因此修复后的原生 Node **11 项离线安全用例**、`vp check` 零警告、`docs:check`、`ready` 及 React/Vue 真实双标签页均**待验证**；此前的 V8/Mock 11/11 结果不能替代正式验收。目标继续只读复用已撤权 D5b4 工程，不恢复授权、不新增工程、不写入服务端。

## 2026-11-22 · PR #120 合并及 D5b5b Windows 全量验收补证

维护者提供的 Windows 日志确认 `pnpm run test:published:oidc:revoke:multitab:config` **11/11**、`vp check` **398 个格式文件/250 个受检文件零警告及错误**、`docs:check` **89 份**、完整 `pnpm run ready` **退出码 0**。其中 Vitest **57/57 文件、680/680 用例**、NestJS HTTP E2E **6/6 文件、62/62 用例**、React/Vue/NestJS 构建完成。E-076 的未使用导入问题由上述质量检查记录关闭。日志未包含本机 HEAD 的明确输出，不把实测严格绑定到某个 GitHub commit。

维护者随后明确授权合并 PR #120；GitHub 已将 `test/b35-d5b5-multitab-revoked-readonly@17fe4520e87d40aa2a31ee79265d9e2bce59e9f3` Squash 合并为 `main@eb3fdc5105d3cb5d88593db7fffd7702e91625c8`。**该日志只证明离线质量链**：D5b5b 真实双标签页 Chrome/Keycloak 测试未提供执行记录，不能在本文件记作通过。

## 2026-11-22 · D5b5c 已撤权发布双标签逆序交付候选

新增只读页面门禁、13 项 Node 测试定义及独立 React/Vue 真实浏览器脚本。目标是两页各真实读取同一已撤权 D5b4 工程的发布接口 404，待底层 `fetch` 获得真实 Response 后让两个页面 Promise 同时保持 pending，**先消费第二页，再消费第一页**。每个阶段需比较无网格 SVG、工程 JSON、IndexedDB 草稿数与摘要、自动保存状态及 CAS 基线，原有守卫必须统计每页精确一条目标 GET、无新增写入。只输出固定脱敏阶段及安全类别。

协作容器 Node 22.16.0 对同用途纯门禁原型执行了 `node --check` 与原生 `node --test`：**13/13 测试通过**，包含独立 VM 序列化与故障反向断言。该运行发生在隔离原型文件上，不冒充 GitHub 提交的正式 Windows `vp check` / `docs:check` / `ready`，也不代表真实 CDP、Keycloak、PostgreSQL 或工业安全验收。新 GitHub 分支的完整质量链和真实浏览器测试均**待维护者执行**。

本次不修改 React/Vue 生产业务、NestJS、Prisma 或工业网关。新增门禁不会模拟 HTTP 404，也不会保留 TCP 层挂起连接；它只控制**已到达响应在页面 Promise 的交付时序**。不能将其称为 Studio 自身处理迟到授权拒绝、真实 HTTP 网络竞态或工程写入 CAS 竞争。复用既有工程，不创建数据、不恢复 ACL、不做服务端写入。

## 2026-11-22 · D5b5c Windows 完整质量通过，但双项真实浏览器失败（E-077）

维护者 Windows 在本机执行 `test:published:oidc:revoke:late:config` **13/13**、`vp check` **401 个格式文件/253 个受检文件零警告错误**、`docs:check` **89 份**、完整 `pnpm run ready` **退出码 0**，包含 **680/680 Vitest 单测**、**62/62 HTTP E2E** 与 React/Vue/NestJS 构建。上传日志没有显示运行时本机 `git rev-parse HEAD` 输出，不能把结果严格绑定到某个远端提交。上述质量链通过不能替代真实 OIDC 浏览器专项。

维护者随后复用已撤销 `release:read` 的既有 D5b4 工程执行 PostgreSQL 撤权后 **READ ONLY** 审计，明确确认三项基础 ACL 和原 D5b1 基线完整，未执行写入或恢复。真实 D5b5b 双标签测试完成 React 双标签首版载入、本地草稿与未保存编辑准备，在**第一标签页发布读取**后的保护断言失败，退出码 **1**。真实 D5b5c 双标签测试进一步运行到两页原始响应都已完成网络读取并通过 pending 阶段严格的 `404 + no-store + 无重定向` 检查，在**第二标签页优先释放**后报告“内部异常已脱敏”，退出码 **1**，未覆盖 Vue。当前不能得出最终草稿、CAS 或后台 GET 一定出错的结论。

源码确认 D5b5b 在 `requireD5b5Preserved` 外层合并三种已知错误；D5b5c 没有将复用的保护错误列入安全白名单。修补方案只增加两条浏览器入口共享的固定中文失败分类与 **5+1 项**离线负向回归，原严格断言和 CDP/CDP 网络行为不变。可能出现的“多余工程 GET”“404/no-store 异常”“本地 SVG/IndexedDB/CAS 变化”将分别归类，未知异常仍不能回显敏感内容。

**尚待 Windows 最新 HEAD 重新执行**：`test:published:oidc:revoke:multitab:config`（原 11 项加 5 项），`test:published:oidc:revoke:late:config`（原 13 项加 1 项）、`vp check`、`docs:check`、完整 `ready`；再按 `docs/HARNESS.md` 先只读审计、依次运行真实 D5b5b 和 D5b5c。若首个真实专项仍失败，先用固定类别定位，不需重复 D5b4 授权撤销、不创建工程或修改数据库。失败继续保持 PR #121 Draft，不合并。

## 2026-11-22 · E-078 双标签真实只读响应结算时序候选

维护者 Windows 对上次 E-077 修补后的源码执行 D5b5b **16/16**、D5b5c **14/14**、`vp check` **401 格式文件/253 受检零警告**、`docs:check` **89**、完整 `ready` **退出码 0**（680/680 Vitest、62/62 NestJS HTTP E2E 与 React/Vue/NestJS 构建）。同一既有 D5b4 专用工程的撤权后 PostgreSQL READ ONLY 审计通过，`release:read` 仍缺失，三项基础权限及原 D5b1 基线未变化；没有执行 SQL 写入或恢复。

真实 Keycloak/Chrome 再次验收：D5b5b React 两标签的真实发布 GET 404 都已通过，最后“切回第一标签页并复核”报告“工程 API 只读约束或发布 GET 404 不符合预期”，退出码 1；D5b5c React 两标签真实 404 都已到达页面，两个 Promise 同时 pending 已验证，第二页优先交付之后报“工程响应数量不符”，退出码 1；**Vue 未执行，仍未通过双框架验收**。这些日志没有输出请求数量与请求生命周期，不能推断有额外写入或后台 GET 一定是根因。

源码证实 `installPublishedReadGuardInPage` 先 push `paths`，待 `fetch` 结束再 push `statuses`；先前脚本没有在记基线前保证旧 GET 的响应已结算。E-078 候选新增共享的有界等待：守卫必须 `blocked === 0`、请求与响应数组存在、状态数量不能反超路径数量；等未完成的原生 GET 补齐后才继续。**原严格每次只增加一条目标 GET/404、请求历史不可变化、最终 SVG/JSON/IndexedDB/自动保存/CAS 完全一致仍全部执行**，等待超时仍失败；不清空或忽略任何记录。新增 D5b5b 4 项离线测试定义（20 项），D5b5c 14 项不变。

**待维护者 Windows 在最新 HEAD 重验**：D5b5b 20/20、D5b5c 14/14、`vp check`、`docs:check`、完整 `ready`，随后 D5b4e 只读审计、D5b5b/D5b5c 真实 React/Vue。上次完整质量链不能替代新补丁测试；未知请求异常、长时间未返回或任何本地漂移均保持 fail-closed。

## 2026-11-22 · E-079 D5b5b 真实双框架通过，D5b5c 第一页逆序交付仍失败

维护者 Windows 明确打印 `git rev-parse HEAD = baa612ca029ff3f8a3bd6fe75b03ba24c7d85f9b` 并通过版本一致性检查；D5b4e PostgreSQL 撤权后只读审计**通过**，原 D5b4 工程仍仅缺少 `release:read`，三项基础 ACL 及 D5b1 基线完整。随后 D5b5b 真实 Keycloak/Chrome **React 与 Vue 各自两标签页**都完成正式 Studio 首版只读载入、第一标签保存一次 IndexedDB 草稿、分别新增未保存图元、顺序真实发布 GET 404、真实页面可见性切换与最终 SVG/JSON/草稿/CAS 不变检查，脚本整体退出码 0；**D5b5b 真实浏览器阻塞本轮关闭**。

D5b5c React 两个已完成网络读取的真实 404 Response 的 Promise 同时 pending、第二页优先交付严格通过；随后在第一标签后交付阶段失败，类别为 `D5b5 双标签读取期间工程请求数量不符`，进程退出码 **1**。Vue 尚未进入 D5b5c 阶段。末尾单独的无条件 `Write-Host` 打印“真实浏览器验收通过”不是测试成功结果，不能据此关闭 D5b5c。原脚本在**第一标签严格核验前主动切回第一可见标签**；可见性恢复可能引入常规背景 GET，但尚无请求数量的原始证据证明这就是唯一根因。

E-079 候选只将这一处 `switchToTab(browser, second)` 延后到两个原始 404 各自完成**严格单次目标 GET + HTTP 404 + no-store + 无重定向 + 本地完整状态**校验后的最终可见性恢复阶段。第一标签在仍然隐藏时完成原始 Response 交付，不伪造响应、不改变原守卫、不忽略额外 GET；最后仍切回第一标签执行 SVG/工程 JSON/IndexedDB/CAS 和零写入复核。新加 1 项隐藏标签页仍能独立完成逆序交付且两标签各一次 GET 的 Node 测试定义，D5b5c 目标由 **14 增至 15 项**。

本次 E-079 修补**尚未在 Windows 测试或真实 Chrome/Keycloak 复验**。上轮 D5b5b 20/20、D5b5c 14/14、`vp check` 401/253、`docs:check` 89、完整 `ready` 退出码 0 为**旧 HEAD** 的证据，不代表 E-079 新提交已通过。PR #121 保持 Draft；不修改 React/Vue/NestJS 生产代码、不恢复 ACL、不创建工程、不执行数据库或设备写入。

## 2026-11-22 · D5b6 已撤权正式发布运行页隐藏与重显只读候选

**前序真实验收结案**：维护者 Windows 对 PR #121 的 E-079 完整质量链执行 D5b5c Node 15/15、Vite+ 401/253 零警告/错误、文档 89、Vitest 680/680、HTTP E2E 62/62、React/Vue/NestJS 构建及 `pnpm run ready` 退出码 0。原已撤权 D5b4 专用工程通过 PostgreSQL **READ ONLY** 审计，仅缺 `release:read`，其他三项工程 ACL 和旧 D5b1 基线完整。真实 Chrome/Keycloak **D5b5c React 与 Vue 均**完成双页真实 404 同时挂起、第二页先交付、第一页后交付及最终 SVG/工程 JSON/IndexedDB/CAS 不变；D5b5b 顺序双标签 React/Vue 已在上一轮真实通过。上传日志未单独显示本地 HEAD；GitHub 已按维护者明确授权把 PR #121 Squash 合并至 `main@87f50a56fdf4372afdf9d65e2ddef9e476b0bcfc`，该证据不等于现场工业系统验收。

**本批只验证已实现的正式运行页业务生命周期**：不复用 Studio 手工发起 GET 来冒充运行页逻辑。React/Vue 各在自身可信 HTTPS Origin 中，用同一预绑定 Keycloak 会话与一个隔离 Chrome Profile，通过真实“已发布运行”入口、原生输入与“读取正式发布”按钮选择**原已撤权 D5b4 专用工程**。预先安装已有工程 API Fetch 只读守卫和 D5b4 原始响应观察器；运行页应从默认 `idle`、零 GET 开始，首次真实 GET 404 后进入 `denied`、零 SVG、发布代次/修订为空、Tag 质量 `UNAVAILABLE`。

随后打开第二个同源标签页并真实切换前台，第一运行页在真实 `visibilitychange` 后必须清空为 `idle`，**不得产生第二条 GET**。切回第一标签后，已存在的共享 `PublishedRuntimeRefresher.setVisible(true)` 必须重新向同一目标发起**恰好第二条**真实 GET 404，再次进入 `denied`，无快照、无发布水位、质量不可用。最后点击真实“停止读取”并核对 `idle`、运行内容清空且无第三条请求。每个阶段严格核对 `guard.paths/statuses` 与只读 Observer 的真实 `404 + no-store + 无重定向`，`blocked=0`，拒绝任何额外路径、重复请求、状态码错误、被阻断写入或本地残留发布数据。

**重要限制**：这只证明已撤权工程在运行页真实隐藏重显期间的拒绝和零陈旧显示；不覆盖真实已发布快照从 `verified` 到撤权的竞态、Studio 业务预检迟到拒绝、网络 TCP 级请求乱序、实时 Tag 正常质量、真实发布/回滚写入或工业设备。无写入模式、不新建工程、不变更 ACL、不再次撤权，也不运行现场设备指令。

新增 `test:published:oidc:revoke:visibility:config`（13 项 Node 安全回归定义，纳入 `ready`）和独立的 `test:published:oidc:revoke:visibility:browser`（真实浏览器，需要手动登录，**不纳入 `ready`**）。新代码刚提交 GitHub，协作端无法运行本机 pnpm/Vite+/Keycloak；**本批的 Windows Node/Vite+/docs/ready、真实 React/Vue 专项及数据库事后复核均待实际执行**。本批保持 Draft，未经维护者再次明确授权不得合并。

## 2026-11-22 · D5b6 真实双框架隐藏重显与数据库前后只读审计结案

**已补齐 Windows 真实验收**：维护者在本机完成 `test:published:oidc:revoke:visibility:browser`，脚本启动独立隔离 Chrome/Keycloak 会话，React 和 Vue 两端各自按真实“已发布运行”业务入口完成：初始零 GET → 首次真实 `404 + no-store + 无重定向` 并进入 `denied` → 第二标签使运行页隐藏并清空为 `idle`，无新增 GET → 第一标签恢复可见后发起恰好第二次真实 404 并继续 `denied` → 点击“停止读取”后保持 `idle`、无第三次 GET。原守卫同时核对工程只读、发布快照/代次/修订为空和 Tag 质量不可用。React 和 Vue 各自报告全阶段通过，实际进程结束后 `$LASTEXITCODE` 检查未触发异常，**真实浏览器专项退出码 0**。

**数据库前后对照**：同一已存在的随机 D5b4 专用工程在浏览器执行**前**和执行**后**均实际运行 `pnpm run oidc:lab:published:revoke:after --project-id <既有工程ID>`，两次 PostgreSQL **READ ONLY** 审计都通过：仅缺少 `release:read`，其他三项授权和原 D5b1 基线保持完整；命令明确未执行数据库写入或授权恢复。**只读状态符合预期，不单独证明撤权操作何时发生**。未新建工程、发布版本、恢复 ACL 或执行工业设备操作。

**版本关联**：维护者在浏览器完成后的同一 Windows 仓库明确打印 `git rev-parse HEAD = eda30a5f66930dfbfc9b39f404e1161e157b0613`，与 PR #122 合并前最终 HEAD 一致。PR #122 已按维护者明确授权 Squash 合并为 `main@28c057b5e551c54bc95c0864753718e0a8b348d4`；这是合并对应的内容来源，**并非声称 Windows 真实浏览器直接运行在该 Squash SHA**。此前维护者 Windows 已验证 D5b6 Node **13/13**、`vp check` **403 文件格式正确/255 受检零警告错误**、`docs:check` **89 份**、Vitest **680/680**、HTTP E2E **62/62**、React/Vue/NestJS 构建与完整 `pnpm run ready` **退出码 0**。

**结论与边界**：D5b6 已撤权运行页真实隐藏/重显、再次拒绝、停止清理及数据库前后只读状态的双框架验收完成，可据此结案 Issue #123。该验收仅针对已撤权且无可读取正式发布内容的工程，**不代表**真正已发布 `verified → denied` 运行中授权撤销竞态、迟到响应状态机、真实网络故障、生产发布/回滚写入或工业现场安全验证通过。本次仅补录文档，没有重新执行 Windows `vp check`、`docs:check` 或 `ready`；文档提交需要单独静态验收。

## 2026-11-22 · D5b7a 共享已发布 Runtime 刷新撤权与迟到响应的纯单测候选

PR #124 已经维护者同意并在 Windows `docs:check` **89**、`vp check` **403/255 零告警**后 Squash 合并为 `main@b0f00aa5034cd2f9a7196c506e3affbe4825abe4`；Issue #123 已按 `completed` 关闭。D5b6 实测仅证明同一已撤权的未发布隔离工程在正式运行页上的 React/Vue 首次 404、隐藏清空、重显再次 404、停止零新增 GET，以及浏览器前后 PostgreSQL **READ ONLY** 审计；不证明真实已发布工程在线撤权。

本小批 D5b7a 从该主线创建独立分支，**只在既有 `packages/runtime/test/published-runtime-refresher.test.ts` 新增 2 项 Vitest**，复用共享 `PublishedRuntime`、`PublishedRuntimeRefresher`、有效发布快照工厂和 `manualClock`。用注入的只读读取器模拟受控顺序：

1. 首次完整且可校验的 `RELEASED` 响应进入 `verified`；已开始的第二次刷新尚未结束时必须立刻切到 `loading`、撤下旧 snapshot 与发布代次、Tag 质量仍为 `UNAVAILABLE`；随后模拟 `forbidden`（对应 HTTP 403 语义）拒绝，必须进入 `denied`、旧画面及水位保持空、无新定时器或多余读取。
2. 已校验 `RELEASED` 后的一次自动刷新挂起且底层忽略中止；真实生命周期的 `setVisible(false)` 必须使旧 AbortSignal 失效并立即清空页面。重显后第三次读取模拟 `not_found`（对应 HTTP 404 语义），最终成为 `denied`；此时再向旧已废弃 Promise 释放一个本可验证的合法 `RELEASED` 响应，**绝不能恢复** `verified`、旧 snapshot、发布代次或后台刷新。

这两个测试不引入新生产 API、不访问数据库、Keycloak、网络、浏览器或工业网关，模拟状态**不能**冒称真实 HTTP 403/404、真实 PostgreSQL ACL 变更或生产“正在运行时撤权”场景已经通过。已有正式单测包含基础的 `verified → denied`、自动轮询停止与隐藏重新校验，本次新增覆盖它们之间的异步交错保护。

**验证状态**：代码及文档已推送候选分支并做 GitHub 静态回读，最新分支 Windows 真实 `vp test run packages/runtime/test/published-runtime-refresher.test.ts`（预计原 15 项增至 17 项）、`vp check`、`docs:check`、完整 `pnpm run ready`（Vitest 预计 682 项）均**尚未执行**。真实已发布工程的合法发布快照与受控撤权 Lab 准备、权限操作、浏览器 `verified → denied` 和数据库前后审计均独立待评审，**不得使用已撤权 D5b4 工程去恢复 ACL 或写入发布快照**。

## 2026-11-22 · D5b7b 已发布夹具只读元数据预检候选

从已合并的 `main@834defd4e50ad8f8e199e130e9bfc986a618ff52` 建立 `test/d5b7b-published-fixture-metadata`，只新增 `scripts/audit-published-fixture-metadata.mjs` 及 `.cases.mjs`，并在 `package.json` 加入离线脚本及 `ready`。本次不增加生产 HTTP/API、Prisma 模型或迁移、ACL 操作、Keycloak/Chrome 脚本、真实已发布工程、工业数据源或设备写入。

元数据分类器严格限定显式 `d5b7b-published-<UUID v4>`、可信本机 Lab 数据库用户/租户/主体、独立 `release:read`、安全整数代次及修订、64 位小写 SHA-256、末次事件 UUID、版本/事件与发布指针复合一致性。仅输出 `DENIED`、`UNRELEASED`、`RELEASED_METADATA_ONLY`；输入若夹带快照正文、数据库连接字段或元数据不一致，则返回固定中文拒绝。模拟 `RELEASED_METADATA_ONLY` **绝不等于**生产 `verified` 或实际已发布夹具存在。

**当前实测范围**：独立隔离容器 Node.js v22.16.0 已执行新脚本的 `node --check`，原生 `node --test` **14/14 通过**。第一次独立测试曾暴露 `head_revision` 超出安全整数上限仍被接受；修复安全上限后重新执行 14/14 通过。该运行发生在提交 GitHub 前的隔离代码副本，不是仓库完整工具链，也不等于 Windows 最终 HEAD 的验收。

**仍待维护者 Windows 复验**：记录分支完整 HEAD，运行 `pnpm run test:published:oidc:fixture:metadata:config`、`vp check`、`pnpm run docs:check` 与完整 `pnpm run ready`。未进行 PostgreSQL READ ONLY 实测、真实 Keycloak/Chrome、已发布工程证明或在线 ACL 撤权；生产 `ProjectReleaseSafetyGate` 继续固定 fail-closed。详见 Issue #126。

## 2026-11-22 · D5b7c 已发布夹具 PostgreSQL 只读审查候选

PR #127 已由维护者提供 Windows 离线 14/14、`vp check` 405/257 零错误告警、`docs:check` 89 份、`ready` 682/682 Vitest、62/62 HTTP E2E、双框架/服务端构建完整通过后，按明确授权 Squash 合并到 `main@0c3d3b2592121c6963c9e7a7112a92a8920b3ef0`。合并前 HEAD `98cbe816e0a1aaa91c1af71e4a68f5870611e2ac` 与前次审查相比只包含测试格式调整；未执行历史分支清理。

本批从最新 `main` 建立 `test/d5b7c-published-fixture-readonly`。新增仅用于手动调用的 PostgreSQL **READ ONLY** 审查脚本与原生 Node 安全 Mock 测试，所有 SQL 为带参数的元数据 `SELECT`，查询严格处于 `REPEATABLE READ READ ONLY` + `ROLLBACK`，不选取 `snapshot` 正文、不读取凭据、不触发写入。活动身份与 OIDC 预绑定先于目标工程查询；无 `release:read` 不访问发布状态。根 `package.json` 只把离线用例纳入 `ready`，真实 PostgreSQL 连接为另外的显式命令。

**验收现状**：本次完成 GitHub 源码、Schema 字段与迁移契约静态核对，**尚未在 Windows 正式运行新分支的 Node 离线专项、`vp check`、`docs:check` 或完整 `ready`**；也没有对真实 PostgreSQL 发起查询或证明存在 D5b7b 已发布夹具。只有真正执行后才能填报退出码。生产 `ProjectReleaseSafetyGate` 继续固定拒绝；任何真实 `verified → denied` 和 ACL 操作仍待独立授权。

## 2026-11-22 · D5b7d Issue #126 原 D5b1 只读基线安全门禁候选

PR #128 已经维护者 Windows 离线 12/12、`vp check` 407/259 零告警、`docs:check` 89、全量 Vitest 682/682、HTTP E2E 62/62、React/Vue/NestJS 构建与完整 `ready` 验收，按明确授权 Squash 合并至 `main@bdc35bafb9951b911dccfc4f99976b33e28a24ae`。合并前远程 HEAD `17296dcaaece30a3e35feb911e5e9ba1cbc80a13`，其最后一次提交仅涉及测试/源码格式调整。

本批依据 Issue #126 原工程基线要求，在 `test/d5b7d-baseline-readonly` 新增纯函数 `assertPublishedFixtureBaselineRows`，复核 D5b1 首版、原审计、零发布状态/事件及四项 ACL，并在 PostgreSQL **同一 READ ONLY + ROLLBACK 事务**中于读取目标工程之前执行。扩展 D5b7c 原 Mock 测试，要求原基线漂移时不查询目标工程；所有 SQL 仅为元数据 SELECT，不含 snapshot。

**实际执行**：隔离 Node.js 22.16.0 先对新增的纯函数及其单测文件运行 `node --check`，原生 `node --test` **5/5 通过**（实施前的独立代码副本）。这是新增纯函数的局部验证，**不是**当前 GitHub 完整 HEAD 的实际 Windows 验收。整合后 D5b7c Mock 的 14 项定义、`vp check`、`docs:check`、`pnpm run ready`、真实 PostgreSQL READ ONLY、Keycloak/双框架在线撤权均待执行，不能推断成功。

当前仍未确认存在真正已发布且具备受控授权的独立 D5b7b Lab 工程；不能据此关闭真实 `verified → denied` 阻塞，也不能调整 `ProjectReleaseSafetyGate` 或执行写入。

## 2026-11-22 · D5b7e Issue #126 全量目标 ACL 元数据保护候选

PR #129 已按维护者明确合并授权 Squash 合并至 `main@fb320f4731cd59535c0bd00222be93ce3fe486b7`，合并前 HEAD `a3168d553cf030f6bcd5130c4fb7ac6ef9acf549`；后者相比前次审查 HEAD 只调整了代码和文档格式。维护者 Windows D5b7d 基线专项 **5/5**、D5b7c 事务回归 **14/14**、`vp check` **409/261**、`docs:check` **89**、Vitest **682/682**、HTTP E2E **62/62**、双框架与服务端构建、完整 `ready` **通过**。历史分支清理继续暂停。

在最新主线发现 D5b7c SQL **先筛除非 `release:read` 授权行**，导致纯分类器不能看到异常授权、额外其他主体与多余发布权限的真实数据。D5b7e 最小修改目标 ACL 查询为同租户同工程**全量授权元数据**；先校验受控主体三项基础授权或四项含读取授权，无授权/三项仅返回 DENIED，其他异常 fail-closed；原 D5b1 基线和只读事务不变。D5b7c Mock 回归从 14 项定义扩为 **17 项**，新增完整 ACL 形态、额外/跨主体/重复/缺失权限以及孤立 ACL 拒绝用例。

**当前验证级别**：GitHub 远端代码/Schema/已有 D5b4 ACL 契约静态核对，尚未提供本批最新 HEAD 的 Node、`vp check`、`docs:check`、完整 Windows `ready` 实测日志；没有执行真实 PostgreSQL/Keycloak/浏览器操作，仍缺合法 RELEASED 夹具与实时撤权证据。此批不改生产发布安全门禁或 ACL 写入。

## 2026-11-22 · PR #132 Windows 修复验收与 D5b8a 服务端门禁代码候选

维护者提供 PR #132 修复后 Windows 日志：`docs:check` **90 个 Markdown 通过**；`vp check` **412 个格式文件、263 个受检文件零警告或错误**；完整 `pnpm run ready` 已执行并完成 Vitest **682/682**、D5b7f Node **16/16**、D5b7c **17/17**、HTTP E2E **62/62**、Vue/React 构建、NestJS 构建，最终退出码 0（原先 E-082 的 ADR 状态失败已复验关闭）。此次用户日志未包含 HEAD，因此不能把它伪装成与 PR #132 远程最终 SHA 一一绑定；PR #132 保持 Draft，不因用户说“继续”就自动合并。

D5b8a 在独立分支对正式 `ProjectReleaseSafetyGate` 增加安全阻塞评估，只输出固定类别、路径并保持原安全拒绝异常；含模拟 Tag 的工程、无 Tag 的纯静态工程均**不能发布**，数据库事务内没有新增任何写入。新增 `apps/server/src/projects/project-release-safety-gate.spec.ts` 六项 Vitest 测试定义，覆盖上下文隔离、Runtime 不兼容、无来源 Tag、静态工程仍拒绝、不触发 SQL 和异常信息脱敏。

**验证边界**：已在 GitHub 对照现存 Core `validateProjectReleasePreflight`、NestJS `PrismaProjectReleaseStore.publish` 调用顺序和严格安全门禁，并静态核对更新后的源码；**当前 D5b8a 最新 HEAD 尚未在 Windows 运行 `vp check`、`pnpm run test:unit`、`docs:check` 或完整 `ready`**。本批代码只是完成门禁审查能力的第一步，真正的 Runtime/Tag/工业资源策略仍需专项设计、实现和真实验收，不允许以 6 项离线测试替代。

## 2026-11-22 · D5b8a 首次 Windows Vite+ Mock 泛型警告与最小修复

维护者在 Windows 执行 `vp check --fix` 时，`apps/server/src/projects/project-release-safety-gate.spec.ts:77` 出现 **1 条 `vitest(require-mock-type-parameters)` 警告、0 条错误**：`const query = vi.fn();` 未声明 Mock 函数泛型。命令随后报告“Formatting completed”，**并不代表零告警的 `vp check` 已通过**。这是已记录的 E-005 同类缺陷复发，新增 E-083。

PR #133 已在原分支将上述单行改为 `const query = vi.fn<() => Promise<unknown[]>>();`，仍只断言 `expect(query).not.toHaveBeenCalled()`，不实际访问事务或数据库，不修改生产 Gate、HTTP 503 错误或发布指针。已完成 GitHub 远程文件回读与差异检查，**尚未取得修复后 Windows `vp check`、Vitest 及完整 `pnpm run ready` 的运行结果**；PR 保持 Draft，Issue #126 不因修复 Lint 就结案。

## 2026-11-22 · D5b8a 修复后 Windows 验收及 503 非空阻塞诊断新增回归

维护者上传 D5b8a Windows 真实日志：`vp check` **412 个格式文件、264 个受检文件零警告/错误**；`pnpm run test:unit` **58/58 文件、688/688 测试**，新服务端门禁 **6/6**；`pnpm run docs:check` **89 个 Markdown**；完整 `pnpm run ready` 已通过核心构建、类型检查、所有离线专项、Vitest 688/688、NestJS HTTP E2E **6/6 文件、62/62 用例**、React/Vue 和 NestJS 构建，末尾退出码检查无异常。E-083 原有 `vi.fn()` 无类型参数警告已由零告警复验关闭。日志没有打印本地 `git rev-parse HEAD`，不得将其直接绑定至 GitHub 最终提交 SHA。

在上述已验收版本之后，继续于原 Draft PR #133 **仅增强既有 HTTP E2E 的一条 503 安全断言**：构造包含 `TAG_SOURCE_UNVERIFIED`、`RUNTIME_ADMISSION_UNAVAILABLE`、`INDUSTRIAL_READ_POLICY_UNAVAILABLE` 的真实错误对象，检查 HTTP 响应仍严格等于 `{ statusCode: 503, message: 固定中文说明 }`，不泄漏内部阻塞代码、字段路径或 Prisma 信息。不修改发布安全门禁实现、正式事务、数据库、权限或设备控制。

**新的 E2E 断言尚未在 Windows 实测**，因此先前 62/62 / 688/688 / 完整 `ready` 的成绩仅作为原修复版本的证据，不能当作本次最终 HEAD 的运行通过。PR #132、#133 仍保持 Draft；Issue #126 的真实已发布独立夹具及 `verified → denied` 仍受安全门禁与独立审批阻塞，不得假装结案。

## 2026-11-22 · D5b7f 无 ID 已发布夹具受控只读发现候选

用户没有独立已发布 Lab 工程的真实 ID。针对 Issue #126，从 `main@4a39abc42e267f541c7990b3402d368658307866` 新建 `feat/d5b7f-readonly-discovery`。不把“没有 ID”当作“数据库不存在已发布工程”，也不绕过仍固定 fail-closed 的 `ProjectReleaseSafetyGate`。

本批新增 `scripts/discover-published-fixture-readonly.mjs` 以及 `.cases.mjs`，只允许无参数 CLI，在已验证本机 Lab、发布迁移、活动身份/预绑定和原 D5b1 基线的 `REPEATABLE READ READ ONLY` 事务中，按固定专用工程前缀/租户/主体独立读取授权和非零发布指针过滤，`LIMIT 2`，只查询 `project_id`。零个和多个均不暴露任何 ID；恰好一个符合 UUIDv4 的候选时，仍须使用已合并 D5b7c～D5b7e 审查器**重新开启只读事务**核对 ACL/发布指针/版本/事件，才允许输出该 ID 与 `RELEASED_METADATA_ONLY`。没有实际快照正文检验，不得声称 verified。

离线安全测试定义 **16 项**（参数拒绝、唯一性与上限、原基线漂移、迁移及可信身份、查询范围、SQL 故障回滚、二次复核拒绝、异常信息脱敏），增加 `test:published:oidc:fixture:discover:config` 并纳入 `ready`；**真实数据库命令** `oidc:lab:published:fixture:discover` 保持单独手动运行。本次已从 GitHub 回读代码与配置，但尚未执行 Windows 原生 Node/Vite+/文档/完整 ready，**也没有访问真实 PostgreSQL 或证明任何合法已发布夹具存在**，所有退出码以维护者未来真实日志为准。

无 Vue/React/NestJS 业务变更、SQL 写入、ACL 变更、设备控制或发布门禁调整。真实只读发现需要维护者在本机另行确认隔离 Lab 与只读操作边界，Issue #126 继续 Open。

## 2026-11-22 · D5b8 已发布测试夹具正式设计候选的验证边界

本批基于 `main@53e686d04e7bce5ad360c8901aa965db6e838cfe` 新建 `chore/d5b8-published-fixture-design`，只新增状态为 `Proposed` 的 [ADR-0070](adr/0070-isolated-published-fixture-safety-review.md) 并同步正式发布评审矩阵、项目上下文与代码定位。没有代码、数据库连接或写入。用户真实 Windows D5b7f 只读发现结果为 `NOT_FOUND`、退出码 1；这一结果是未发现符合**固定专用筛选条件**的工程，而不是所有发布状态均为空。

**当前仅有仓库代码与文档静态核对证据**：已读取 `AGENTS.md`、`AI_MISTAKES.md`、ADR-0069、`RELEASE_TRANSACTION_REVIEW`，核对正式发布仓储和 `ProjectReleaseSafetyGate`。后者目前固定拒绝是正确安全边界；不因本 ADR 提议而解除。尚未在当前分支 Windows 执行 `pnpm run docs:check`、`vp check` 或完整 `pnpm run ready`；**没有任何真实发布/回滚/撤权成功记录**，LF-01～LF-12 为未来需逐项提供的证据，不能标记通过。

维护者在验收分支后执行：`git rev-parse HEAD`、`pnpm run docs:check`、`vp check`、`pnpm run ready`，逐项核对退出码与 ADR 相对链接。不应运行 `db:migrate`、`test:db`、真实发现、发布、ACL 撤销或其他需额外审批的操作。文档检查成功不代表工业安全设计已被批准，Draft PR 合并也不授予发布权限。

## 2026-11-22 · D5b8 PR #132 首次 Windows 质量链失败与 E-082 状态修复

维护者提供 2026-11-22 在 `chore/d5b8-published-fixture-design` 的实际验收日志：首次 `pnpm run docs:check` 报 `ADR 状态无效：0070-isolated-published-fixture-safety-review.md`，**退出码 1**；`vp check` **412 个文件格式正确、263 个受检文件零警告或错误**；完整 `pnpm run ready` 已执行并通过 Vitest **57/57 文件、682/682 用例**、SSE/安全离线专项、D5b7b 元数据 14/14、D5b7d 基线 5/5、D5b7c ACL 17/17、D5b7f 无 ID 发现 16/16、NestJS HTTP E2E **6/6 文件、62/62 用例**，但在末尾再次因 ADR 状态失败，`ready` **退出码 1，不能记录为通过**。失败后的 `Write-Host "D5b8 质量链验收通过"` 为独立打印，不属于 `ready` 成功证据。

根因与 E-019 相同：原文件使用 `- 状态：Proposed（待维护者与工业安全专项评审，**未授权实施**）`，仓库 `scripts/validate-docs.mjs` 只接受状态行精确匹配枚举。PR #132 本分支已最小修改为 `- 状态：Proposed` 与独立 `- 审批：...`，不放宽正则、不修改业务逻辑；同步 E-082 复盘。远程修正文案已按现有正则静态核对，**尚未获得修复后 Windows `docs:check`、`vp check` 和完整 `ready` 的实际日志**，当前 PR 仍须重新验收且不能自动合并。

Issue #126 仍未结案：D5b7f 真实发现 `NOT_FOUND`，Proposed ADR-0070 只是正式发布安全门禁及独立夹具的待审批设计，未开放任何发布、撤权、数据库写入或现场设备操作。

## 2026-11-22 · D5b8b 已发布 Runtime 二次准入待验收

PR #132 Squash 合并 `86d078b942766d9bac2e5d383e91295385260621`；PR #133 在处理四份重叠文档的冲突后 Squash 合并 `129f804b2c3ff0055ef3b9d6a554e02c5e8c9aae`。维护者的 Windows 日志曾通过 688/688 Vitest、62/62 HTTP E2E、`vp check` 412/264、89 份 Markdown 和完整 `ready`，但日志未打印本地 HEAD；PR #133 后续合并冲突处理只移动文档段落，不将该记录伪称最终合并 SHA 的独立实测。

D5b8b 本轮仅新增共享 Runtime 二次静态兼容性检查：真实有效的已发布快照若与当前 Core SVG Runtime 不兼容，则不进入 `verified`，静态 SVG 渲染函数也拒绝继续输出。新增两项 Vitest 负向用例定义，另有一项循环验证规则/版本不兼容。代码已提交到独立分支，尚未运行 Windows Vitest、Vite+、文档检查、完整 `ready` 或真实双框架浏览器；以下为维护者后续验收命令，不属于已通过证据：

```powershell
git rev-parse HEAD
pnpm run test:unit
if ($LASTEXITCODE -ne 0) { throw "共享 Runtime 单元测试失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run ready
if ($LASTEXITCODE -ne 0) { throw "完整质量链失败" }
```

此项不能替代真实 Runtime 资源可用性、Tag 数据源、工业只读准入的专项审批；不执行 PostgreSQL、发布 POST、ACL 撤销、设备控制与分支清理。Issue #126 继续 Open。

## 2026-11-22 · D5b8b 合并验收与 D5b8c Tag 安全阻塞候选

维护者 Windows 在 PR #134 合并前实测 **58/58 测试文件、690/690 Vitest**、`vp check` **413 个文件格式通过/264 个受检零警告错误**、文档 **90** 份、服务端 HTTP E2E **62/62** 及 React/Vue/NestJS 完整 `ready` 成功；未附本地 HEAD SHA。PR #134 最新 HEAD `4a5122e5e47590acd501b78967b9e063a7fba83c` 通过维护者本轮明确授权合并到主线 `445424024b7faf82dd94c0a4faa6620a7d3049bd`，并没有测试用安全放行代码。

D5b8c 仅增强 `ProjectReleaseSafetyGate` 的静态 Tag 可信来源与绑定诊断，不新增真实来源记录、数据源认证、写操作、测试用通行证或运行时质量伪造。新增 3 项 Vitest 测试定义，覆盖隐藏绑定、`unknown` 类型、元数据伪造与诊断脱敏；服务端门禁仍在评估后无条件抛错，HTTP 响应继续固定 503 中文消息。**本轮没有执行仓库真实 Vite+ / Vitest / 完整 `ready` 测试，目标用例数不能写成已通过结果**。

维护者在本地同步 D5b8c Draft PR 最新 HEAD 后可执行：

```powershell
git rev-parse HEAD
pnpm --filter @adui/scada-server run test
if ($LASTEXITCODE -ne 0) { throw "D5b8c 服务端测试失败" }
pnpm run test:unit
if ($LASTEXITCODE -ne 0) { throw "D5b8c 全量单测失败" }
pnpm --filter @adui/scada-server run test:e2e
if ($LASTEXITCODE -ne 0) { throw "D5b8c HTTP E2E 失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "D5b8c Vite+ 检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "D5b8c 文档检查失败" }
pnpm run ready
if ($LASTEXITCODE -ne 0) { throw "D5b8c 完整质量链失败" }
```

离线质量链不含真实已发布夹具、正式发布 POST、ACL 撤权、工业网关与设备数据质量；这些工作需独立工业安全审核及明确操作授权，不能据本批结果改变 Issue #126 未完成状态。

## 2026-11-22 · D5b8d 工业只读阻塞细分待 Windows 验收

D5b8c 的维护者 Windows 日志包含明确 `git rev-parse HEAD = c555caf56c1208cf46c584aec72dd3533344072e`，与 PR #135 远程 HEAD 相同；实际 `pnpm run test:unit` **693/693**、`vp check` **413 文件格式通过/264 文件零警告或错误**、`docs:check` **90 份**，完整 `pnpm run ready` 包含 **693/693 Vitest、62/62 HTTP E2E** 和 React/Vue/NestJS 构建成功。维护者本轮明确同意合并后 PR #135 Squash 合并至 `main@b0e37d57e6c6c755e1a0ebe4198f3aa0905fbc23`；不将本次离线结果泛化为现场工业安全评审。

D5b8d 独立候选仅添加两类工业只读风险标记：图元绑定缺少工业只读操作策略证明、`rules[]` 非空表示存在未经审核的潜在执行规则。检查不执行规则、不尝试解释动作字段、不访问网络/数据库/设备，且包含隐藏/非首屏图元；仍无条件抛 `ProjectReleaseGateUnavailableError`。新增 **3 项单测定义**，既有 9 项加 3 项的目标值是 12 项，**不是已运行结果**。当前 GitHub 协作环境未执行 Windows Vite+、Vitest、HTTP E2E 或完整 `ready`；请在 PR 当前 HEAD 上逐一执行：

```powershell
git rev-parse HEAD

pnpm run test:unit
if ($LASTEXITCODE -ne 0) { throw "D5b8d 单元测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "D5b8d Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "D5b8d 文档检查失败" }

pnpm run ready
if ($LASTEXITCODE -ne 0) { throw "D5b8d 完整质量链失败" }

Write-Host "D5b8d Windows 离线验收通过" -ForegroundColor Green
```

该验收不包含真实 `adui_scada_test` PostgreSQL、Keycloak/HTTPS 已发布夹具、工业网关白名单、真实 Tag 质量/时效、规则安全审计或任何发布/撤权操作。ADR-0070 S0～S5 授权不得因单测绿灯而自动获得；生产 HTTP 503、禁止设备写入与 Issue #126 Open 均保持不变。

## 2026-11-22 · D5b8d Windows 实测与 D5b8e 安全评估异常兜底待验收

D5b8d PR #136 已由维护者 Windows 实测 **696/696 Vitest**（Gate **12/12**）、HTTP E2E **62/62**、Vite+ **413 格式文件/264 受检零告警错误**、Markdown **90** 份及完整 `pnpm run ready` 成功，随后凭维护者本轮明确授权 Squash 合并至 `main@e76d82e63fa36c754ed0ce0affb656c5a5bb0efb`。该日志未打印 `git rev-parse HEAD`，不能据此声称本机测试已严格绑定远端 HEAD；也未做真实工业网关或已发布夹具现场验证。

D5b8e 候选只改 `ProjectReleaseSafetyGate.assertReady` 的**评估异常**拒绝分类：发生评估错误时返回唯一固定内部代码 `SAFETY_ASSESSMENT_UNAVAILABLE`，不透出原始属性 getter 异常与工程数据；仍抛既有固定安全错误，对外 HTTP 503 不变。2 项新 Vitest 测试为**定义**而非已运行结果，预计 Gate **14**、全量单测 **698**，必须以本机实际输出为准。

在本地同步 D5b8e Draft PR 后执行：

```powershell
git rev-parse HEAD

pnpm run test:unit
if ($LASTEXITCODE -ne 0) { throw "D5b8e 单元测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "D5b8e Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "D5b8e 文档检查失败" }

pnpm run ready
if ($LASTEXITCODE -ne 0) { throw "D5b8e 完整质量链失败" }

Write-Host "D5b8e Windows 离线验收通过" -ForegroundColor Green
```

本次静态代码和 GitHub 差异核查不能替代上述实际 Vitest/Vite+。未执行正式发布 POST、ACL 更改、现场只读策略/Tag 数据源验收、真实 OIDC 已发布快照及动态撤权。正式 `assertReady` 在正常和异常路径均固定拒绝；Issue #126 Open、ADR-0070 Proposed。

## 2026-11-22 · D5b8f 正式发布静态工程与 HTTP 异常跨层回归待验收

D5b8e PR #137 在维护者 Windows **精确 HEAD `88c2c285b8361fd99c51eed48df8e6130484e647`** 实测 Vitest **698/698**、Gate **14/14**、Vite+ **413/264 零错误警告**、文档 **90**、HTTP E2E **62/62**、React/Vue/NestJS 构建及完整 `ready` 成功。获本轮明确授权后已 Squash 合并至 `main@a56549dbe614e4f4c18d17e0d01e7eff6d7a4c70`。

D5b8f 仅新增两项测试定义：

1. **仓储级**：合法静态快照（零 Tag/绑定/规则）经过现有真实 `publish` 事务及生产 `assertReady`，仍返回两类固定安全阻塞，发布事件不插入，发布指针与代次不更新。
2. **HTTP E2E**：已有 `ProjectReleaseGateUnavailableError` 携带 `SAFETY_ASSESSMENT_UNAVAILABLE` 时，正式 POST 只响应固定中文 503、`Cache-Control: no-store`，不暴露代码、路径或原始消息；不调用其他工程写入口。

**待验收，未在本轮 GitHub 协作环境执行真实质量链**。预计全量 Vitest **699**、正式发布仓储定向 **19**、HTTP E2E **63**；所有数量以维护者 Windows 实测为准，不能将测试定义冒充运行结果。请在 Draft PR 最新 HEAD 执行：

```powershell
git rev-parse HEAD

pnpm run test:unit
if ($LASTEXITCODE -ne 0) { throw "D5b8f 单元测试失败" }

pnpm --filter @adui/scada-server run test:e2e
if ($LASTEXITCODE -ne 0) { throw "D5b8f HTTP E2E 失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "D5b8f Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "D5b8f 文档检查失败" }

pnpm run ready
if ($LASTEXITCODE -ne 0) { throw "D5b8f 完整质量链失败" }

Write-Host "D5b8f Windows 离线验收通过" -ForegroundColor Green
```

以上是离线质量验收，不代表真实 PostgreSQL、Keycloak HTTPS 双框架 RELEASED、网关策略、工业只读主管审批和动态 `verified → denied` 已交付。正式发布 `assertReady` 仍无条件拒绝；Issue #126 保持 Open、ADR-0070 Proposed，任何创建夹具、真实发布和撤权写入必须单独授权。

## 2026-11-22 · D5b8g HTTP 失败日志脱敏待 Windows 验收

D5b8f 的维护者 Windows 质量日志显示原 HEAD `6012008684253b36e92168312baebcde667cfd11` 上单测 **699/699**、HTTP E2E **63/63**、`vp check` **413/264 零错误或警告**、Markdown **90** 及完整 `ready` 成功。合并前远端 HEAD `1347566d1aef13cfee9875f7ba963d76e6699a91` 仅增加 `docs/VALIDATION.md` 一行列表排版空行，已对比并记录，随后经维护者明确授权 Squash 合并至 `main@a738086b088c025176adcd4d9c49be7ae9414648`；该空行提交没有独立 Windows 全量复验记录。

D5b8g 候选在既有 `pino-http` 配置中新增 `err` 结构化固定序列化。**修复前**的实际 HTTP E2E 日志出现 Pino 默认 `err.stack` 与本机绝对路径，而非发布失败或泄漏真实生产凭据的证据。目标是不再序列化原始 HTTP Error 消息、堆栈、cause 和附加字段；继续保留请求 ID、方法、响应状态及固定中文成功/失败文案。这不意味着其他任意自定义应用日志都已经接受敏感内容专项评审。

新增 **3 项 Vitest 测试定义**，预计全量单测 **702**、HTTP E2E **63**，**本批当前尚未实测**，需核对本机精确 HEAD 后执行：

```powershell
git rev-parse HEAD

pnpm run test:unit
if ($LASTEXITCODE -ne 0) { throw "D5b8g 单元测试失败" }

pnpm --filter @adui/scada-server run test:e2e
if ($LASTEXITCODE -ne 0) { throw "D5b8g HTTP E2E 失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "D5b8g Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "D5b8g 文档检查失败" }

pnpm run ready
if ($LASTEXITCODE -ne 0) { throw "D5b8g 完整质量链失败" }

Write-Host "D5b8g Windows 离线质量链验收通过" -ForegroundColor Green
```

验收时还应核对 HTTP 503 日志仅包含受控 `err.type`，不再出现 `err.stack` 与原始异常消息；如果未得到此证据，不得声称真实 HTTP 日志已完成脱敏修复。本小批不包含 PostgreSQL、Keycloak/HTTPS 实际会话、工业网关或真正已发布测试夹具；正式发布 `assertReady()` 仍无条件拒绝。Issue #126 Open、ADR-0070 Proposed。

## 2026-11-22 · D5b9a 共享发布 Runtime 错误分类修复：只验新增差异

PR #139 维护者已在**精确 HEAD** `dd0c72ec3ddfebde701c4d8bd4fc811454a193bd` 实测单测 **702/702**、HTTP E2E **63/63**、Vite+ **413 格式/264 零警告错误**、Markdown **90**、完整 `ready` 成功；HTTP 503 失败日志仅 `err.type=HTTP_ERROR`，未出现原始 `err.stack`。该修复已合并为 `main@ba1fa7f896ea57d6dfa9516f645bd460ac7955c0`，不再重复验证。

D5b9a 仅在共享发布 Runtime `failureStatus` 的不可信 `kind` 属性访问处添加异常兜底，并新增 1 项定向 Vitest（原文件 11 → 12 项）：从已校验的发布态刷新遇到抛错 getter，`load` 不再冒泡、旧快照清空、最终状态固定 `error` 且 Tag 质量 `UNAVAILABLE`，不输出异常消息。**本候选测试尚未实际执行**；只针对新变更验收，避免重复跑上批完整安全专项、HTTP E2E、React/Vue 构建或 `ready`。

在本机检出当前 Draft PR 最新 HEAD 后仅需：

```powershell
git rev-parse HEAD

vp test run packages/runtime/test/published-runtime.test.ts
if ($LASTEXITCODE -ne 0) { throw "D5b9a 发布 Runtime 定向测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "D5b9a Vite+ 静态检查失败" }
```

只有这两个命令均成功，才能按新 HEAD 记录 D5b9a 本次修复的验收；并不因此宣称真实 PostgreSQL/Keycloak、双框架发布态浏览器与工业网关已经验收。生产 `ProjectReleaseSafetyGate.assertReady` 保持无条件拒绝，Issue #126 Open、ADR-0070 Proposed。

## 2026-11-22 · D5b9b 发布刷新取消等待：仅针对新增差异验收

上轮 D5b9a PR #140 由维护者 Windows 在精确 HEAD `8071ecdbbfcb5ea1cf20e62772f718f26de27f8d` 实测共享 Runtime **12/12**，`vp check` **413 格式文件、264 受检零警告错误**，据此按明确授权 Squash 合并为 `main@38dea9628c1130f532736ccd76f8d4202d0dfa41`。沿用 PR #139 已验收的完整 `ready` 与 HTTP E2E，不重复运行未改动套件。

本轮 D5b9b 只改共享 `PublishedRuntimeRefresher` 的隐藏/停止**本地等待结算**与定向测试；新用例故意令只读 Reader 永久挂起，断言不需触发超时回调即可在隐藏与停止后结束等待、取消 AbortSignal 并保持旧发布画面清空。变更未运行本机测试，预计目标定向用例由 17 → **18 项**，**不是已通过数量**。

维护者检出本 PR 最新 HEAD 后仅需执行：

```powershell
git rev-parse HEAD

vp test run packages/runtime/test/published-runtime-refresher.test.ts
if ($LASTEXITCODE -ne 0) { throw "D5b9b 发布刷新器定向测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "D5b9b Vite+ 检查失败" }
```

不要重复上批完整 `ready`、HTTP E2E、React/Vue 构建或已验证的发布安全门禁测试。定向测试证明的是**本地生命周期回收**，不能宣称忽略 AbortSignal 的第三方网络操作已经物理取消；真实 OIDC/HTTPS、RELEASED Lab 夹具、工业网关审批和 Tag 质量仍不在本批范围。正式发布默认拒绝，ADR-0070 Proposed，Issue #126 Open。

## 2026-11-22 · D5b9c 已发布多页面只读预览差异验收

D5b9b PR #141 已在维护者 Windows **精确 HEAD `7b8cc314b394d6a850ad5c33b5a7c9e27ecf1c8e`** 实测发布刷新器 **18/18**、`vp check` **413/264 零警告错误**，经授权 Squash 合并为 `main@9bbad56e76ae9a9de83c193950ec29fbd2c13979`。不重复执行已通过、且本批未修改的完整 `ready`、HTTP E2E。

D5b9c 新增已验证静态发布快照按页面 ID 渲染，以及 React/Vue 对等“组态页面”切换。共享单测覆盖真实有效多页面快照、默认首页、指定页面、非法页面拒绝和空 Tag 静态质量；双端从当前 `verified` 快照推导列表，切换不会重新访问发布服务器，失效页面回退新快照首页。**本批新测试与双框架静态检查尚未实测**；无需运行上批完整质量链，仅在 PR 最新 HEAD 做以下定向验收：

```powershell
git rev-parse HEAD

vp test run packages/runtime/test/published-runtime-view.test.ts
if ($LASTEXITCODE -ne 0) { throw "D5b9c 发布多页面预览定向测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "D5b9c Vite+ 检查失败" }
```

预计 `published-runtime-view.test.ts` 由 4 项变为 **5 项**，**不是本轮已通过证据**。真实 React/Vue 多页面已发布现场浏览器专项需要独立合法的 RELEASED 夹具，当前生产门禁无条件拒绝，不能为了演示私自创建夹具、修改数据库或临时开启发布。即使定向单测和静态检查通过，也不能据此声称真实 OIDC/HTTPS 多页面浏览器验收完成。Issue #126 Open，ADR-0070 Proposed。

## 2026-11-22 · D5b9d 共享报警生命周期状态机仅验证新增差异

D5b9c PR #142 维护者在精确 HEAD `36c1ecd6d096e5403559a2f92fa6a50be6b846ba` 实测发布静态 SVG 定向 **5/5** 与 Vite+ **413 格式文件、264 受检零警告错误**，经明确授权合并到 `main@228965e702e372d67737a9866f1af77107b3bc55`。旧批完整 `ready`、NestJS HTTP E2E 和 React/Vue 构建不重复执行。

本轮 D5b9d 为 FR-011 新增纯 Core 状态机及 **8 项**单元测试定义，不涉及真实设备触发、Tag 质量阈值、授权或任何报警确认写入。覆盖四个正式状态、三种纯事件、重复事件幂等、恢复/确认独立性、重触发清除旧确认、无实例及非法输入拒绝。**尚未在维护者 Windows 运行，因此 8 项仅为待验收目标，不是通过证据**。

维护者检出本 PR 的最新 HEAD 后仅执行一次：

```powershell
git rev-parse HEAD

vp test run packages/core/test/alarm-state.test.ts
if ($LASTEXITCODE -ne 0) { throw "FR-011 Core 报警状态机定向测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "FR-011 Vite+ 检查失败" }
```

无需重复上批完整 `pnpm run ready`、HTTP E2E、React/Vue 构建或真实已发布 Lab 浏览器。代码没有真实阈值与工业只读授权，定向单测通过也**不能**把 FR-011 标记为生产报警能力已实现；正式发布 Gate 仍无条件拒绝，Issue #126 Open，ADR-0070 Proposed。

## 2026-11-22 · D5b9e FR-011 报警事件回放：仅新增差异待验收

维护者已在 PR #143 **精确 HEAD `11b8f90689415974a1c74db2d610b471007c4f73`** 实测 Core 四态状态机 8/8，`vp check` **415 格式文件/266 受检零警告错误**；本轮明确授权 Squash 合并至 `main@597a6eabde176f4b5d17dfb7eb685c253c71c2ea`。此结果只属于已验收代码，未重复全量 `ready`。

D5b9e 纯内存 `replayAlarmEvents` 的新增 **5 项** Vitest 用例目前为代码定义，**并未实测**。拟验证空输入、触发→确认→恢复→重触发、有记录但不改变状态的重复事件、非法序列整体拒绝及输入不变。没有 HTTP、Prisma、工业网关、生产报警确认写入或 React/Vue UI 变更。因此仅需在 Draft PR 最新 HEAD 定向执行：

```powershell
git rev-parse HEAD

vp test run packages/core/test/alarm-replay.test.ts
if ($LASTEXITCODE -ne 0) { throw "FR-011 报警事件回放定向测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "FR-011 Vite+ 检查失败" }
```

避免重复执行已通过且无本批变更的完整 `ready`、HTTP E2E、React/Vue 构建或工业专项。定向测试即使通过也只验证纯内存状态回放：不证明报警规则阈值、真实 Tag 质量、持久化审计、操作者授权、时间顺序和工业安全。FR-011 仍规划中，正式发布 Gate 继续无条件拒绝；Issue #126 与 ADR-0070 维持原有独立安全边界。

## 2026-11-22 · D5b9f 数值报警输入质量筛选待 Windows 验收

PR #144 已由维护者在精确 HEAD `3e44212868462bfbc2f86f64d6f973510429ef9f` 实测事件回放 5/5、Vite+ 417/268 零警告错误，授权 Squash 合并至 `main@ed32c0807148cd3370f8213a7f9d113c34f0c81b`。D5b9f 新增数值质量筛选 **5 项测试定义，未实测**。仅修改共享 Core、公共导出、定向测试和文档；没有服务端或双端运行界面修改。请在本批精确 HEAD 执行：

```powershell
git rev-parse HEAD
vp test run packages/core/test/alarm-tag-quality.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警 Tag 质量筛选测试失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
```

有新增自有中文 JSDoc 和异常路径但不新增 throw 文案，需按仓库当前门禁结果补查 `messages:check`。以上定向质量测试不验证可信工业数据源、报警条件、服务端事件持久化和确认权限，不替代生产安全评审；本批不要求重复未改动模块的 HTTP E2E、React/Vue 浏览器与完整 ready。

## 2026-11-22 · D5b9g FR-011 报警时间窗口筛选候选：Windows 待验收

维护者 Windows 在 PR #145 `d41a4859fae150031f8fe96d45fd74c2e23e313e` 验收 5/5、Vite+ 419/270 零警告、文档 90 通过；最终合并源仅有另一次测试断言自动排版，差异已审查但未单独运行 Windows 测试。Squash 合并 `main@cd7b9df5a92c0876bac02a7e7dda1af1c424f9e8`。

D5b9g 新增 **6 项定义，尚未实测**。请在 Draft PR 精确 HEAD 验收：

```powershell
git rev-parse HEAD
vp test run packages/core/test/alarm-tag-freshness.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警时间窗口筛选测试失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批无现场可信时间来源、自动报警、确认 API、报警持久化、工业网关、发布能力或双端业务组件改动；未改动的 HTTP E2E、浏览器专项与完整 ready 不在本轮增量范围。真实工业报警与发布安全仍不得标为通过。

## 2026-11-22 · D5b9h FR-011 同会话报警序列候选待验收

PR #146 的维护者 Windows 实测精确 HEAD `d4d1575e931a40d57a4a9fafe54d12f5c2abefad`：时间窗口单测 6/6，Vite+ 421 格式文件及 272 受检零警告错误，docs:check 90，messages:check 296。Squash 合并后 `main@4729211eb48dd1914a4be9e22e1bae6a5dadcc11`。本次 D5b9h 新增 **6 项测试只是定义，未在 Windows 实测**。

请在 PR 最新精确 HEAD 运行：

```powershell
git rev-parse HEAD
vp test run packages/core/test/alarm-tag-sequence.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警候选序列检查测试失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批无协议接入、服务端采集会话、真实可信时间来源、报警触发/确认、数据库落地或工业设备写入；本地单元测试不意味着工业安全验收。未改动的 HTTP E2E、React/Vue 构建及完整 ready 不重复执行。

## 2026-11-22 · D5b9i FR-011 报警候选会话代次隔离待 Windows 验收

PR #147 在精确 HEAD `c5ed85ffe34503b9c085ffa02c20433bf79c4a28` 的维护者 Windows 定向测试 **6/6**，`vp check` **423/274** 零警告错误，文档 **90**、中文文案 **298**，授权 Squash 合并至 `main@c3444faa00bbb74ffbcb8228e93e1d21cb118126`。本轮 D5b9i **6 项测试仅定义，尚未实测**，在本 PR 最新 HEAD 执行：

```powershell
git rev-parse HEAD
vp test run packages/core/test/alarm-session-generation.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警会话代次隔离定向测试失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批不改既有网络、数据库及 UI，避免重复 HTTP E2E、React/Vue 浏览器测试与完整 ready。测试即使通过也不代表来源认证、服务端会话代次、不可变审计及生产工业安全完成；正式发布安全门禁仍 fail-closed。

## 2026-11-22 · D5b9j FR-011 初始快照基线：Windows 待验收

维护者已在 PR #148 精确 HEAD `c7b63389bc41a61eb5b29dbb85f107cd9ec303e2` 验收 **6/6** 定向测试、`vp check` **425/276** 零警告错误、文档 **90**、中文文案 **300**。PR #148 获授权 Squash 合并至 `main@9d11fedaf044598ccb57b1bc596ac2f3d2668d20`。D5b9j 本批仅有新增 **7 项测试代码定义**，**未执行 Windows 新增测试及完整 Vite+ 检查**。

在 PR 最新精确 HEAD 上执行：

```powershell
git rev-parse HEAD

vp test run packages/core/test/alarm-snapshot-baseline.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警初始快照基线测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批不修改浏览器、HTTP、Prisma、工业网关或数据源适配器，暂不重复无差异的完整 ready 与双端浏览器/E2E。定向测试即使通过，也不能证明上游 `sourceVerified` 真实、会话代次可信或生产报警/审计可用；正式发布 Gate 仍保持 fail-closed。

## 2026-11-22 · D5b9k FR-011 同会话增量基线：Windows 待验收

维护者 Windows 提供 PR #149 新增快照基线单测 **7/7**、`vp check` **427 格式文件/278 受检零警告错误**、`docs:check` **90 份**、`messages:check` **302 个自有文件**。PR #149 已经明确授权 Squash 合并至 `main@f5fdc99a8247299aa76f77005594788c916f1ac4`，合并前一笔额外提交只调整单测格式，无业务变化。

D5b9k 新增的 **9 项测试仅为代码定义，尚未 Windows 实测**。维护者可先按既定流程运行 `vp check --fix` 并提交必要格式改动，不要求固定或核对 HEAD；然后在当前 PR 分支执行：

```powershell
vp test run packages/core/test/alarm-tag-delta.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警增量基线测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

仅新增共享 Core 增量纯函数、定向单测、公共导出和对应文档；未修改 HTTP、双框架组件、Prisma 或工业采集，避免重复完整 ready / HTTP E2E / 双端浏览器专项。此测试不能证明 `sourceVerified` 的真实性，`DELTA_REJECTED` 及抛错后的基线废弃由未来上游实现；生产工业报警与发布许可仍未通过验收。

## 2026-11-23 · D5b9l FR-011 报警候选基线会话生命周期：Windows 待验收

PR #150 维护者 Windows 定向测试 **9/9**、`vp check` **429 格式文件/280 受检零警告错误**、`docs:check` **90 份**、`messages:check` **304 份**；经明确授权，Squash 合并至 `main@83cf07da36ced869a26f6ebbdb1b992a6cad92f7`。D5b9l 新增 **11 项测试定义，尚未在 Windows 执行**。

维护者可以先运行 `vp check --fix`，如有格式修改可正常提交；不要求手动检查或锁定 HEAD。在本批功能分支执行：

```powershell
vp test run packages/core/test/alarm-baseline-session.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警基线会话归约测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批仅修改共享 Core、定向测试、公共导出和文档，未涉及 HTTP、数据库、双端 UI 或协议适配，故不重复未改动模块的完整 ready 与浏览器专项。归约器返回基线清空结果不代表外部调用方已经安装/应用它；来源可信性、会话管理、工业报警与正式发布安全仍未验收。

## 2026-11-23 · D5b9m FR-011 会话回调令牌与本地状态托管待 Windows 验收

PR #151 维护者 Windows 对新增会话归约单测 **11/11**、`vp check` **431 格式/282 受检零警告错误**、文档 **90**、中文文案 **306** 均实测通过，经明确授权 Squash 合并至 `main@1c27139a205f8074beb83f64ea5b473457dc9c71`。本批 D5b9m 新增 **9 项单测为定义，尚未在 Windows 实测**。

维护者可以先执行 `vp check --fix`，正常提交所需格式化差异，不要求核对 HEAD。在当前 PR 功能分支执行：

```powershell
vp test run packages/core/test/alarm-session-controller.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警会话托管器定向测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批只增加 Core 同步状态托管、定向测试、公共导出及文档，无 HTTP、真实网络连接、自动定时器、Prisma、Vue/React 或工业网关改动。无需重复未改动模块的完整 ready、HTTP E2E 和双框架浏览器专项。令牌引用检查不是安全认证；没有可信时钟定期调用，已持有的 GOOD 基线不会自行超时；真实工业报警、审计和生产发布门禁不在本轮验收范围。

## 2026-11-23 · D5b9n FR-011 报警订阅适配与时效检查：Windows 待验收

维护者已在 PR #152 Windows 实测本地会话托管器定向单测 **9/9**、`vp check` **433 文件格式正确 / 284 受检零警告错误**、`docs:check` **90 份**、`messages:check` **308 文件**。PR #152 已获授权 Squash 合并至 `main@ae0ed62b9fab5cf2f91a1999bd26603f778d64f0`。本批 D5b9n **13 项测试仅为代码定义，尚未在维护者 Windows 实测**。

维护者可按既定流程先运行 `vp check --fix` 并提交自动格式化差异，不要求手动核对或固定 HEAD；然后在当前 PR 功能分支执行：

```powershell
vp test run packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警只读订阅适配测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批代码位于 Core 注入适配层，无真实网络/数据库/双框架页面或设备驱动变更，故不重复完整 ready、HTTP E2E 和 React/Vue 浏览器专项；适配器只演示外部回调与调度契约。单测通过也不代表调度实际间隔、系统时间可靠、来源核验真实或工业报警安全可用；正式发布安全 Gate 保持 fail-closed。

## 2026-11-23 · D5b9o FR-011 订阅资源取消重入保护：Windows 待验收

PR #153 维护者 Windows 已实际通过新增订阅适配单测 **13/13**、`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90**、`messages:check` **310**；经明确同意，Squash 合并到 `main@7d82b3d2889db16c4b8423cd140e09e180d40bf0`。本批 D5b9o 在此基础上修改现有适配器及其定向测试，**新增 4 项、当前文件合计 17 项，仅为定义，尚无 Windows 实测**。

先更新远程分支并切换到本批分支，再按维护者习惯运行 `vp check --fix`；若有变更，可正常提交。无需手动核对 HEAD。随后执行：

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9o-alarm-adapter-reentrant-cleanup
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9o-alarm-adapter-reentrant-cleanup
}
if ($LASTEXITCODE -ne 0) { throw "切换验收分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "Vite+ 自动修正失败" }

vp test run packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警订阅资源重入保护测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

此次仅改适配器资源清理顺序、旧代次回调保护、测试和文档，没有真实网络协议、HTTP、UI、数据库或工业网关变更；定向检查不替代完整生产安全验收。外部取消函数一旦抛错，仅能确认其已尝试调用，**不能宣称真实资源肯定已释放**。正式发布安全 Gate 仍 fail-closed。

## 2026-11-23 · D5b9o PR #154 条件式断言警告修复待复验

维护者 Windows 在本批运行 `vp check --fix`，报告 `packages/core/test/alarm-subscription-adapter.test.ts:280` 的 `vitest(no-conditional-expect)` **1 条警告、0 个错误**，且显示格式化完成。此输出**不是** `vp check` 零警告通过。现已按 E-003/E-086 将条件中的断言改为仅记录布尔结果，在 `adapter.stop()` 后统一执行断言；不改变实际重入场景和业务代码。该改动**尚未在 Windows 执行或复验**。请在本 PR 分支更新后重新运行定向测试及 `vp check`、`docs:check`、`messages:check`，核对退出码。

## 2026-11-23 · D5b9p FR-011 报警订阅异常原因保留：Windows 待验收

PR #154 已获维护者授权合并：Windows 定向单测 **17/17**、`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 份**；此前 `no-conditional-expect` 警告已复验消除。Squash 进入 `main@255c5a2ec3b88f0dd4dc54894cb6c03dda0aca6d`。本批 D5b9p 更新错误传播逻辑、增加 **3 项单测定义（本文件共 20 项）**，未执行新批 Windows 代码验证。

维护者先获取远程代码、切换功能分支；按既定习惯可运行 `vp check --fix` 并提交实际格式差异，不要求核对 HEAD，然后执行：

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9p-alarm-cleanup-error-reporting
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9p-alarm-cleanup-error-reporting
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5b9p-alarm-cleanup-error-reporting
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "自动修正失败" }

vp test run packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警订阅异常保留定向测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批仅修改框架无关 Core 适配器及其测试和文档，暂不重复无改动的 HTTP E2E、完整 ready 和双框架浏览器专项。异常保留只用于受控诊断，不证明取消函数实际成功释放资源，更不能当作设备来源身份认证或工业报警安全验收；正式发布 Gate 保持 fail-closed。

## 2026-11-23 · D5b9q FR-011 读取时效防护：Windows 待验收

PR #155 维护者 Windows 实测报警订阅异常保留 **20/20**、`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个自有文件**；经明确授权 Squash 合并至 `main@bec400c3cb8ad8cef22416712eaaf481e1e9105d`。本批 D5b9q 新增 **4 项测试代码定义（同文件合计 24 项）**，**尚未执行本批 Windows 验收**。

请先获取远程分支并切换。可按维护者工作流执行 `vp check --fix`，必要时正常提交格式化差异，不要求手动核对 HEAD：

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9q-alarm-snapshot-read-freshness
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9q-alarm-snapshot-read-freshness
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5b9q-alarm-snapshot-read-freshness
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "Vite+ 自动修正失败" }

vp test run packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警候选读取时效测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批仅调整共享 Core 订阅适配器的状态读取路径、定向测试和文档，没有 HTTP、真实采集、数据库或双端 UI 修改，暂不重复无变更的完整 ready 与浏览器 E2E。读取快照触发过期时可以停止订阅；外部消费者不得缓存旧值宣称仍为可信报警候选。时钟正确性、真实周期调度、可信来源核验和 FR-011 工业安全验收均尚未完成，发布 Gate 仍 fail-closed。

## 2026-11-23 · D5b9r FR-011 旧基线超龄续接阻断：Windows 待验收

PR #156 已经维护者 Windows 实测：订阅适配单测 **24/24**，`vp check` **435 格式文件/286 受检零警告错误**，`docs:check` **90 份**、`messages:check` **310 份**；按维护者明确授权 Squash 合并至 `main@fe02273d38d3291c2483061dbe8990b6024deff0`。本批 D5b9r 在此基础上新增 **6 项测试定义**，会话归约器 **16 项**、订阅适配器 **25 项**，**尚无 Windows 实测记录**。

保留维护者要求的 `git fetch origin` 和 `git switch`；可以在分支上先运行 `vp check --fix`，必要时提交格式变更，不要求核对 HEAD。后续验收：

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9r-alarm-stale-baseline-delta
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9r-alarm-stale-baseline-delta
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5b9r-alarm-stale-baseline-delta
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "Vite+ 自动修正失败" }

vp test run packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警基线与订阅适配定向测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批只修改共享 Core 会话归约器及定向测试与文档，不涉及 HTTP、Vue/React 页面、Prisma 或工业设备接入；不重复完整 ready 与浏览器专项。静态代码检查不能证明时钟可信、订阅调度有效、来源确实核验或 FR-011 生产报警安全。正式发布 Gate 保持 fail-closed。

## 2026-11-23 · D5b9s FR-011 底层报警增量旧基线时效：Windows 待验收

PR #157 维护者 Windows 已执行 `alarm-baseline-session.test.ts` **16/16**、`alarm-subscription-adapter.test.ts` **25/25**（合计 **41/41**），`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90**、`messages:check` **310**；维护者明确授权后 Squash 合并至 `main@54cec31bd1e7a6c1ae0d1e1a0b3d2a128515e845`。D5b9s 本批新增 **6 项测试定义**，`alarm-tag-delta.test.ts` 共 **15 项**，尚未进行本批 Windows 实测。

维护者流程保留 `git fetch origin` 与 `git switch`，首次切换支持 `--track`，执行 `vp check --fix` 后可以提交必要格式修正；不要求手动核对 HEAD：

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9s-alarm-direct-delta-freshness
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9s-alarm-direct-delta-freshness
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5b9s-alarm-direct-delta-freshness
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "自动修正失败" }

vp test run packages/core/test/alarm-tag-delta.test.ts packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警增量与会话回归测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批只改共享 Core 的底层增量 API 和对应单测、文档，未增加 UI、服务端接口、数据库或工业网关变动。上述检查不代表来源认证、可信时间、真实调度、报警阈值、确认授权或生产安全验收通过；发布 Gate 仍 fail-closed。

## 2026-11-23 · D5b9t FR-011 重复 snapshot 序列重置保护：Windows 待验收

PR #158 已由维护者 Windows 实测三份测试文件 **56/56**、`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90**、`messages:check` **310**；经明确授权 Squash 合并至 `main@ac39b5876fa2f255d993b0e8665cad51fe675bff`。本批 D5b9t 仅新增 **5 项测试代码定义**，会话归约器 **18 项**、托管器 **10 项**、订阅适配器 **27 项**，**当前尚未 Windows 实测**。

保留维护者要求的 `git fetch origin` 和 `git switch`；首次切换可用 `--track`，执行 `vp check --fix` 后可正常提交所需的格式化差异，不要求核对 HEAD。请执行：

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9t-alarm-duplicate-snapshot
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9t-alarm-duplicate-snapshot
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5b9t-alarm-duplicate-snapshot
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "Vite+ 自动修正失败" }

vp test run packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警快照会话回归测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批没有 HTTP、Prisma、Vue/React 或真实工业采集变动，不重复此前未改模块的完整 ready 与浏览器专项。重复快照在托管器中使会话失效、订阅适配器清理资源，不代表外部取消函数真实完成释放；上游来源与时间仍待认证，正式发布 Gate 继续 fail-closed。

## 2026-11-23 · D5b9t PR #159 Windows 首轮 54/55 与断言修正

维护者 Windows 执行三份 Core 定向测试：alarm-baseline-session.test.ts **17/18**、alarm-session-controller.test.ts **10/10**、alarm-subscription-adapter.test.ts **27/27**；合计 **54/55**，Vitest 命令失败，PowerShell 中断正常触发。尚无本轮 vp check、docs:check 与 messages:check 结果。

唯一失败来自已有基线的第二份坏质量 snapshot：测试期望 QUALITY_NOT_GOOD，新安全契约先返回 SNAPSHOT_ALREADY_ESTABLISHED 并清空基线。E-092 最小修复仅调整旧测试，保留未核验来源拒绝，验证重复坏质量快照先按重复初始化拒绝，并独立验证首次坏质量快照仍按质量拒绝。生产归约器及现有测试数量不变。

**修复后待 Windows 验收**：三份定向 Vitest 目标 55/55、vp check 零警告、pnpm run docs:check、pnpm run messages:check。没有修复后实际退出码，不能声称已通过；PR #159 保持 Draft，不提前合并。不涉及 NestJS、Prisma、Vue/React、设备采集或正式发布门禁。

## 2026-11-23 · PR #159 Windows 复验通过与 D5b9u 待验收

维护者本机 Windows 对 PR #159 的会话归约器 **18/18**、托管器 **10/10**、订阅适配器 **27/27**，合计 **55/55**，`vp check` **435 格式文件/286 受检零警告错误**、`pnpm run docs:check` **90 份**、`pnpm run messages:check` **310 个文件**。原 54/55 是修复前 E-092 历史日志，已以本次实际回归关闭；GitHub 按明确授权 Squash 合并 PR #159 至 `main@8cbd1d721f8e2a2c7b83733ff64bdb88b28d0dd6`，并再次确认 merged。该日志未附维护者本机 HEAD，不冒充对具体 SHA 的逐字本机复验，亦不等于完整 ready 或现场工业安全验收。

D5b9u 仅在共享 Core 添加失效态终止标记与固定拒绝结果，更新纯归约器既有测试及托管器一项对象断言；新增三项测试定义后目标 **21+10+27=58** 项。失效前首次正常 snapshot 和递增 delta 的契约不变，失效后的同代次重建路径改为拒绝，必须显式递增代次。**D5b9u 尚无 Windows 实测结果**。

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9u-alarm-invalidated-session
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9u-alarm-invalidated-session
}
if ($LASTEXITCODE -ne 0) { throw "切换分支失败" }

git pull --ff-only origin fix/d5b9u-alarm-invalidated-session
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "自动修正失败" }

vp test run packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警会话定向测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批未更改 HTTP、Prisma、Vue/React、真实协议或工业设备写入，当前只要求上述 Core 定向与静态门禁；如出现关联回归失败需扩大覆盖，不把未运行的全量 ready 或浏览器专项算作通过。PR 默认保持 Draft，必须经维护者新一轮验收并明确授权才能合并。

## 2026-11-23 · D5b9u PR #160 Windows 通过合并与 D5b9v 待验收

维护者提供 PR #160 Windows 定向结果：`alarm-baseline-session.test.ts` **21/21**、`alarm-session-controller.test.ts` **10/10**、`alarm-subscription-adapter.test.ts` **27/27**，合计 **58/58**；`vp check` **435 个格式文件 / 286 个受检文件零警告错误**；文档检查 **90**、中文文案 **310**。GitHub 合并前核对 `f8a5818` 仅有测试排版提交、无未解决审查意见与冲突；按维护者授权 Squash 合并 PR #160 至 `main@8f09f296fc5c3fc5df1c6633939ce80414e137f8`。Windows 日志未打印本机 HEAD，不把它编造为该提交的直接本机复验；没有完整 ready 及工业现场安全验收。

D5b9v 为底层序列函数补充先前基线复查，修正两份旧夹具并新增 **4 项测试定义**。当前仅静态核对 GitHub 差异，没有 D5b9v Windows 运行记录。验收覆盖序列 **9**、代次 **7**、低层增量 **15**、会话归约器 **21**、托管器 **10**、适配器 **27**，总计目标 **89** 项。

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9v-alarm-ordered-baseline-freshness
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9v-alarm-ordered-baseline-freshness
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5b9v-alarm-ordered-baseline-freshness
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "Vite+ 自动修正失败" }

vp test run packages/core/test/alarm-tag-sequence.test.ts packages/core/test/alarm-session-generation.test.ts packages/core/test/alarm-tag-delta.test.ts packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警旧基线质量时效回归失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批不需要真实 PostgreSQL、工业协议或浏览器写入；所有这些系统保持不变。当前仓库依赖未在协作环境完整安装，未执行本批 `vp` 或完整 `ready`，不得把预期 89/89 冒充验收通过。新的 Draft PR 须经维护者独立验收并另行授权后才允许 Squash 合并。

## 2026-11-23 · D5b9v PR #161 复验合并与 D5b9w 待验收

维护者 Windows 已运行 PR #161 六份定向测试：低层序列 **9/9**、会话代次 **7/7**、底层增量 **15/15**、纯会话归约 **21/21**、托管器 **10/10**、订阅适配器 **27/27**，合计 **89/89**；`vp check` **435 文件格式正确 / 286 文件受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 复核原 PR HEAD `489cb9d101988519c0e75bf5570d4e73343fda7f`、8 个文件和零未解决审查意见后，在明确授权下 Squash 合并至 `main@0db4b4f48511a5d6d6e7606586a16f12c6500088`。用户 Windows 日志无本地 HEAD 输出，不将其误写为本机 SHA 核验结果；未执行完整 `ready`、数据库及工业现场认证。

D5b9w 新增低层有序数值候选的 `SERVER_TIMESTAMP_REGRESSED` 拒绝状态。五项测试定义分别验证低层、同代次包装、直接增量、纯会话归约和适配器失效。原有测试不删除，关联测试目标：序列 **10**、会话代次 **8**、底层增量 **16**、会话归约 **22**、托管器 **10**、适配器 **28**，合计 **94** 项。尚无该新分支 Windows 原生运行结果。

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9w-alarm-server-timestamp-regression
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9w-alarm-server-timestamp-regression
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5b9w-alarm-server-timestamp-regression
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "自动修正失败" }

vp test run packages/core/test/alarm-tag-sequence.test.ts packages/core/test/alarm-session-generation.test.ts packages/core/test/alarm-tag-delta.test.ts packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警候选服务端时间顺序回归失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

这批只修改 Core 和文档，不涉及网络协议、数据库迁移、UI 或设备写入；暂不把 full ready、现场采集、报警触发与发布 Gate 视为已验收。协作容器无法解析 GitHub 域名，且没有 pnpm/vp 命令，无法在当前容器运行仓库真实质量链；目标 **94/94** 是待 Windows 执行的验收值。PR 默认 Draft，须经维护者另行授权才能合并。

## 2026-11-23 · D5b9w PR #162 Windows 通过合并及 D5b9x 待验收

维护者 Windows 已对 PR #162 六份共享 Core 定向测试 **94/94** 通过：低层序列 10、会话代次 8、增量 16、纯会话归约 22、托管器 10、订阅适配器 28；`vp check` **435 个格式文件/286 个受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 在明确授权下按 HEAD `37a3e5a12521ad52105d0136b7a72edd27cfa29e` Squash 合并 PR #162 至 `main@fd783df24b3748870c4a4b3825886cfb560f7152`。用户日志无本机 HEAD，不冒充合并 SHA 的本机实测，也不把该定向验证视为完整 ready 或工业现场安全认证。

D5b9x 仅新增等待首次快照时显式 `CHECK_FRESHNESS` 的时钟及最大年龄参数校验，任何非法输入都通过已有拒绝结果终止代次。原有正常等待、其他代次忽略、断连时无时钟依赖和无基线被动 `snapshot()` 不读时钟契约保持。新定义三项回归：纯归约器 22→23，托管器 10→11，订阅适配器 28→29；其余低层序列 10、代次包装 8、直接增量 16 不变，六份关联回归目标 **97**。D5b9x 尚未得到 Windows 实测结果。

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9x-alarm-pending-freshness-invalid-clock
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9x-alarm-pending-freshness-invalid-clock
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5b9x-alarm-pending-freshness-invalid-clock
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "自动修正失败" }

vp test run packages/core/test/alarm-tag-sequence.test.ts packages/core/test/alarm-session-generation.test.ts packages/core/test/alarm-tag-delta.test.ts packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警等待快照参数安全回归失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批未执行任何数据库迁移、真实工业网关或设备写入。协作端尚未运行项目完整 `vp`/Vitest 或 `ready`，目标 **97/97** 只是计划值；在维护者 Windows 实测与新一轮明确授权前，Draft PR 不得合并。

## 2026-11-23 · D5b9x PR #163 复验合并与 D5b9y 待验收

维护者 Windows 已对 PR #163 六份共享 Core 定向测试实测 **97/97**：序列10、代次8、增量16、纯归约23、托管11、适配29；`vp check` **435 个文件格式正确/286 个受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 复核最新 HEAD `9364ae11753ba22d642221f27249bf411fc623ec` 的额外差异仅是测试排版，无未解决审查意见，按明确授权 Squash 合并至 `main@2a0834c454e332ae2d9182748503f95039822091`。用户本机日志未打印 HEAD，因此不冒充对该具体合并 SHA 的本地复验；定向质量通过不等于完整 ready 和工业现场安全认证。

D5b9y 只在共享会话归约器明确执行 `CHECK_FRESHNESS` 且已有基线时增加代次和目标 Tag 归属校验，不一致通过既有原因拒绝并冻结终止态。新增两项测试定义：归约器 23→25；序列10、代次8、增量16、托管11、适配29 不变，六份回归目标 **99**。没有实际 D5b9y Windows 测试结果。

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9y-alarm-freshness-baseline-identity
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9y-alarm-freshness-baseline-identity
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5b9y-alarm-freshness-baseline-identity
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "自动修正失败" }

vp test run packages/core/test/alarm-tag-sequence.test.ts packages/core/test/alarm-session-generation.test.ts packages/core/test/alarm-tag-delta.test.ts packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警时效基线归属回归测试失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

未修改 NestJS、Prisma、工业网关、React/Vue、真实 PLC/DCS 或设备写入。当前仅完成远程静态代码检查，D5b9y 的 99/99 与四项质量门禁仍待维护者 Windows 执行；正式发布 Gate 持续 fail-closed。

## 2026-11-23 · D5b9y PR #164 Windows 通过合并与 D5b9z 待验收

维护者 Windows 已执行 PR #164 六份共享 Core 定向测试：序列 **10/10**、会话代次 **8/8**、增量 **16/16**、纯归约 **25/25**、托管 **11/11**、适配 **29/29**，共 **99/99**；`vp check` **435 文件格式正确/286 文件受检零警告错误**，`docs:check` **90 份**，`messages:check` **310 个文件**。GitHub 最终 HEAD `b87985092b60e45623ebcecf1c411526591b29fc` 的附加提交仅为一处测试排版，按维护者授权 Squash 合并至 `main@e8d36863b4887ad151f9e41affed4042556a02a0`。维护者日志未打印本机 HEAD，不宣称该合并 SHA 已被直接实测；这些检查不是完整 ready 或真实现场安全认证。

D5b9z 仅对公共纯归约器的 `invalidated: true` 且仍有非空旧基线的矛盾状态进行入口清理，同代次和旧代次都不得借返回状态继续暴露旧候选值。正常已失效状态仍保留原对象引用，其他路径不变。新增两项纯归约器测试定义，六份关联测试预计：低层序列 **10**、代次 **8**、增量 **16**、会话归约 **27**、托管 **11**、适配 **29**，总计 **101**。该分支目前只完成 GitHub 静态核对，尚无 Windows 实测。

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5b9z-alarm-invalidated-state-leak
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5b9z-alarm-invalidated-state-leak
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5b9z-alarm-invalidated-state-leak
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "Vite+ 自动格式化失败" }

vp test run packages/core/test/alarm-tag-sequence.test.ts packages/core/test/alarm-session-generation.test.ts packages/core/test/alarm-tag-delta.test.ts packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "矛盾终止态与报警候选安全回归失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批未修改真实设备通信、NestJS、Prisma、Vue/React、报警触发/确认、不可变审计或发布安全 Gate。当前 **101/101** 是新增定义后的验收目标，未经维护者 Windows 运行不能声称通过。PR 保持 Draft，需另一次明确合并授权。

## 2026-11-23 · D5b9z PR #165 Windows 通过合并与 D5c0a 待验收

维护者 Windows 已对 PR #165 六份共享 Core 定向测试运行：低层序列 **10/10**、代次 **8/8**、直接增量 **16/16**、会话归约 **27/27**、托管 **11/11**、适配 **29/29**，合计 **101/101**；`vp check` **435 个格式文件/286 个受检零警告错误**；`docs:check` **90 份**、`messages:check` **310 个自有文件**通过。GitHub 锁定 HEAD `c5b1a78c4879cbafbda7761a5e1c75640aa6dc1a` 按本轮授权 Squash 合并至 `main@25a468aa7fc45e0a09712c9295bebb04f6618459`。用户本机日志没有 HEAD，不能宣称在合并 SHA 上直接跑完本地质量链；定向验证不代表完整 ready、真实来源认证或工业现场安全。

D5c0a 只增强报警候选层的服务器时间格式约束：GOOD 数值候选必须有明确 `Z` 或 `±HH:mm` 的时区；无时区字符串不能因宿主 `Date.parse` 本地解释而被接收，`sourceTimestamp` 与通用 TagStore 的历史兼容性保持不变。上层现有 TypeError 映射为本代次 `INVALID_INPUT` 并撤销回调；没有接口/数据库/双框架改动。新测试定义包括时效筛选 7、初始快照 8、低层序列 10、代次包装 8、直接增量 17、会话归约 28、托管 11、订阅适配 30，八份回归目标 **119 项**，尚无 D5c0a Windows 实测。

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5c0a-alarm-explicit-server-timezone
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5c0a-alarm-explicit-server-timezone
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5c0a-alarm-explicit-server-timezone
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "Vite+ 自动格式化失败" }

vp test run packages/core/test/alarm-tag-freshness.test.ts packages/core/test/alarm-snapshot-baseline.test.ts packages/core/test/alarm-tag-sequence.test.ts packages/core/test/alarm-session-generation.test.ts packages/core/test/alarm-tag-delta.test.ts packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警候选服务器时区回归失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批未改变数据库、真实设备协议、NestJS、Vue/React 或工业写入。当前协作端没有执行 D5c0a 的原生 Vite+/Vitest，**119/119 为预计验收目标**，只有维护者 Windows 运行记录才能将其标记为通过。Draft PR 须另行验收和授权后才能合并。

## 2026-11-23 · D5c0a PR #166 Windows 通过合并与 D5c0b 待验收

维护者 Windows 已实测 PR #166 八份共享 Core 定向测试：时效 **7/7**、快照 **8/8**、序列 **10/10**、代次 **8/8**、增量 **17/17**、归约 **28/28**、托管 **11/11**、适配 **30/30**，合计 **119/119**；`vp check` **435 个格式文件正确/286 个受检零警告错误**，文档 **90** 份及中文文案 **310** 个文件通过。GitHub 最终 HEAD `319e424005cf0bb6a6c77f74037e85f5a93f8678` 额外提交仅格式化测试数组，经维护者明确授权 Squash 合并至 `main@abc6c0913c1510da0797c2a6dd9acd6761c9370c`。用户本机日志没有 HEAD，不把合并 SHA 冒充为本机精确实测，也不能将定向测试等同完整 ready 或工业安全专项。

D5c0b 新增报警候选日期实际存在性检查，避免 `2026-02-30` 等不存在的日期被 `Date.parse` 归一化后当作新鲜采集值。通用 TagStore、已有 UTC/偏移时间和质量/时效顺序不变。五项新增测试使八份回归定义目标成为：时效 **8**、快照 **9**、序列 **10**、代次 **8**、增量 **18**、归约 **29**、托管 **11**、适配 **31**，合计 **124 项**。**D5c0b 尚无 Windows 实测**；仅独立 Node 22 复现了隐式日期滚动并验证 7 个日历样例。

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5c0b-alarm-invalid-calendar-date
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5c0b-alarm-invalid-calendar-date
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5c0b-alarm-invalid-calendar-date
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "Vite+ 自动修正失败" }

vp test run packages/core/test/alarm-tag-freshness.test.ts packages/core/test/alarm-snapshot-baseline.test.ts packages/core/test/alarm-tag-sequence.test.ts packages/core/test/alarm-session-generation.test.ts packages/core/test/alarm-tag-delta.test.ts packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警候选公历日期有效性回归失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批未新增 HTTP、数据库迁移、工业网关、双框架页面或设备写入；正式报警触发、确认授权与不可变审计仍未交付。D5c0b 的 **124/124** 仅为测试定义的验收目标，必须取得 Windows 实际结果后才能按新授权合并。

## 2026-11-23 · D5c0b PR #167 Windows 通过合并与 D5c0c 待验收

维护者 Windows 对 PR #167 八份定向测试实测：时效 **8/8**、快照 **9/9**、序列 **10/10**、会话代次 **8/8**、增量 **18/18**、会话归约 **29/29**、托管 **11/11**、适配 **31/31**，合计 **124/124**；`vp check` **435 个文件格式正确 / 286 个受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 在最新 HEAD `1ccf2d7ac7a9fcd7a1cdb17bc71d892fdef9ce87`、零未解决意见且无冲突的条件下，按维护者授权 Squash 合并至 `main@1acb4b1d3750a67f6741ae7899d49c017b8946a8`。本机 Windows 输出没有 HEAD，不伪称合并后的 SHA 被直接测试，也不能由定向结果推导完整 ready 和现场安全认证。

D5c0c 仅补充报警候选服务器时间的规范小时范围：严禁 `24:00` 被 Date.parse 隐式跨日规范化；允许规范次日 `00:00`、日末 `23:59:59.999` 和明确时区的真实时间。新增五项回归定义：时效筛选 **9**、快照 **10**、序列 **10**、代次 **8**、增量 **19**、会话归约 **30**、托管 **11**、订阅适配 **32**；八份关联目标 **129** 项。**当前只有静态 GitHub 复核及独立 Node 日期解析复现，D5c0c 尚无 Windows 项目运行日志。**

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5c0c-alarm-midnight-rollover
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5c0c-alarm-midnight-rollover
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5c0c-alarm-midnight-rollover
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "Vite+ 自动修正失败" }

vp test run packages/core/test/alarm-tag-freshness.test.ts packages/core/test/alarm-snapshot-baseline.test.ts packages/core/test/alarm-tag-sequence.test.ts packages/core/test/alarm-session-generation.test.ts packages/core/test/alarm-tag-delta.test.ts packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警候选时间规范回归失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

该补丁没有数据库变更、真实网关接入、Vue/React 改动、PLC/DCS 写入或生产报警事件行为。未经维护者 Windows 独立执行不能声称 129/129 已通过，PR 默认 Draft、未获本批明确合并授权前不得合并。

## 2026-11-23 · D5c0c PR #168 Windows 合并与 D5c0d 待验收

维护者 Windows 对 PR #168 八份定向测试实测：时效 **9/9**、快照 **10/10**、序列 **10/10**、代次 **8/8**、增量 **19/19**、归约 **30/30**、托管 **11/11**、适配 **32/32**，共 **129/129**。`vp check` **435 个文件格式正确/286 个受检文件零告警错误**；`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 确认最终 PR HEAD `97cc7e91eae4de44253e0319554fed64d5033c69`，无冲突和审查阻塞；经明确授权 Squash 合并至 `main@93d3fe63b47c37a2c9ad72901920cbfe4ef33104`。用户 Windows 日志未打印本地 HEAD，不能冒充合并提交在 Windows 实际测试，以上验收不代表完整 ready 或现场工业安全认证。

D5c0d 只在报警候选对服务端时间毫秒精度增加显式边界：无小数秒、1/2/3 位小数秒继续允许，4 位及更多小数秒不能在 `Date.parse` 中被静默截断后参与未来时间或递增序列判断。仅 Core 一处生产文件变更，六项新增测试定义，使八份关联目标达到：时效 **10**、快照 **11**、序列 **11**、代次 **8**、增量 **20**、归约 **31**、托管 **11**、适配 **33**，合计 **135** 项。**D5c0d 尚未进行 Windows 项目验收**。

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch fix/d5c0d-alarm-submillisecond-truncation
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/fix/d5c0d-alarm-submillisecond-truncation
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin fix/d5c0d-alarm-submillisecond-truncation
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check --fix
if ($LASTEXITCODE -ne 0) { throw "Vite+ 自动格式化失败" }

vp test run packages/core/test/alarm-tag-freshness.test.ts packages/core/test/alarm-snapshot-baseline.test.ts packages/core/test/alarm-tag-sequence.test.ts packages/core/test/alarm-session-generation.test.ts packages/core/test/alarm-tag-delta.test.ts packages/core/test/alarm-baseline-session.test.ts packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts
if ($LASTEXITCODE -ne 0) { throw "报警毫秒精度与会话安全回归失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }
```

本批不涉及 NestJS、Prisma、Vue/React、工业网关、设备写入或发布门禁。目标 **135/135** 仅是测试定义数量，协作端没有运行原生仓库 Vitest、Vite+ 或完整 `ready`；必须取得维护者 Windows 实测后再授权合并。

## 2026-11-23 · PR #169 Windows 验收完成，D5c0e 设计门禁候选

维护者 Windows 提供 PR #169 八份 Core 定向测试 **135/135**：时效10、快照11、序列11、代次8、增量20、归约31、托管11、适配33；`vp check` **435 个文件格式正确/286 个受检文件零警告错误**、`docs:check` **90 份 Markdown**、`messages:check` **310 个文件**通过。GitHub 合并前 HEAD `b9977f6f2d2cf0506eaa8580e8609b7143ee6b89` 无未解决审查意见与冲突；经本轮授权 Squash 合并至 `main@50148bfd5ce5f66bdf18c32009ce2b076ddb9e3f`。本机 Windows 日志未包含 HEAD，不能视为对 Squash SHA 直接运行，也未运行完整 `ready`、数据库、OIDC 或工业现场验收。

D5c0e 仅补录 **FR-011 可信采集、时钟与序列缺口的待决设计门禁**，不修改 Core、TagStore、Runtime、NestJS、Prisma、工程 Schema、双框架 UI、测试源码、HTTP 或工业网关；本批无新增 Vitest 用例，原 135 项测试状态来自**上一批 PR #169**，不能当作 D5c0e 新分支的运行证据。文档核查建议在维护者 Windows 最新分支执行：

```powershell
git fetch origin
if ($LASTEXITCODE -ne 0) { throw "获取远程代码失败" }

git switch docs/d5c0e-alarm-trust-sequence-gate
if ($LASTEXITCODE -ne 0) {
    git switch --track origin/docs/d5c0e-alarm-trust-sequence-gate
}
if ($LASTEXITCODE -ne 0) { throw "切换功能分支失败" }

git pull --ff-only origin docs/d5c0e-alarm-trust-sequence-gate
if ($LASTEXITCODE -ne 0) { throw "更新功能分支失败" }

vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }

pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }

pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "中文文案检查失败" }

Write-Host "PR 文档门禁 Windows 验收全部通过"
```

**验收边界**：D5c0e 只要求文档契约明确区分当前“严格增长”与尚未设计的“连续/缺口恢复”，并列出可信来源、时钟、重连、服务端报警状态和不可变审计的待决条件。没有新增业务代码，不需重复八份 Core 定向测试；未经 Windows 运行不能声称本 PR 的 `vp check`、`docs:check`、`messages:check` 通过。正式发布安全 Gate 继续 fail-closed。

## 2026-11-23 · D5c0h FR-011 业务序列跳号既有契约回归候选

维护者已在 Windows 对 PR #172 最终 HEAD `ca3bf22a0b9877b6ce3dea5bb809d8a1228f6f23` 运行文档专项：`vp check` **437 个格式文件/286 个受检零警告错误**、`docs:check` **92 份**、`messages:check` **310 个文件**均通过。GitHub 核验仅新增一份决策评审文档、无未解决审查线程、`@adui-dev` 已指派，按明确授权 Squash 合并至 `main@e50d41e6bd546a25082fe889958839eb4199b1c9`。上述记录不代表 D1～D5 技术方案已批准，更不代表正式报警链路上线。

D5c0h 在既有共享 Core **仅追加三个回归用例**：`TagStore` 允许版本从 5 跳至 7，迟到的 6 不覆盖；底层报警候选允许 5→7 但拒绝服务端时间倒退；报警增量允许 5→7 但拒绝 `sourceVerified: false`。这些测试固定**当前严格递增、不要求连续**的业务序列契约，既不证明中间数据没有丢失，也不证明 `sourceVerified: true` 可以鉴别真实身份。没有改变 Core 生产代码、公共协议、网关、正式报警事件或发布安全 Gate。

本批三个目标测试文件原有 5、11、20 项，新增后定义合计 **39 项**；以下命令仍需维护者在 Windows 上针对最新 D5c0h HEAD 实际执行，**不能提前标为通过**：

```powershell
git fetch origin &&
git switch test/d5c0h-alarm-sequence-noncontinuous-regression &&
git pull --ff-only &&
git rev-parse HEAD &&
vp test run packages/core/test/tag-store.test.ts packages/core/test/alarm-tag-sequence.test.ts packages/core/test/alarm-tag-delta.test.ts &&
vp check &&
pnpm run docs:check &&
pnpm run messages:check
```

本批仅为共享 Core 现有语义的定向单测，不等同 FR-011 D1～D5 决策批准、可信工业入口、服务端时间赋值、可靠游标、缺口重放、报警确认/审计、完整 `ready` 或现场安全验收。

## 2026-11-23 · PR #173 Windows 验收完成与 D5c0i 会话级跳号回归候选

维护者 Windows 运行 D5c0h 的三份 Core 定向测试，`TagStore` **6/6**、底层报警序列 **12/12**、直接报警增量 **21/21**，合计 **39/39**。后续 `vp check` **437 个格式文件/286 个受检文件零警告错误**、`docs:check` **92 份**、`messages:check` **310 个文件**均通过。GitHub 检查 PR #173 的最后 HEAD 为 `beffe5089bf475340f5a04078c2ee53eaffda8c6`、五份差异、无未解决线程或冲突、Assignee `@adui-dev`，经明确授权 Squash 合并至 `main@6cee05def85e2d9026d43a633dca577ddbff2c96`。**维护者这批日志未打印本机 HEAD**，不能冒充在合并 SHA 或确定同一 HEAD 上直接实测，也不代表完整 `ready`。

D5c0i 在上述已有低层回归基础上，只为 `AlarmBaselineSessionController` 与 `AlarmSubscriptionAdapter` 各增加一项跨层回归：当前同代次 GOOD 且服务器时间不回退时允许 Tag 业务序列 **5→7**；随后未核验来源的增量要终止当前候选，清空基线、撤销令牌或释放订阅资源；显式重新启动新代次后，旧订阅的迟到增量、断连、调度回调不能污染新会话。**只验证现有状态机，不能据此证明来源认证、传输完整性、报警事件持久化或可靠历史重放。**

本批只修改这两份已有测试及验收进度文档，Core 生产代码、公开协议、工程 Schema、React/Vue、NestJS、Prisma、工业网关与发布安全 Gate 均不变。两份目标测试原有 11 与 33 项，新测试定义合计 **46 项**，但 D5c0i 的 Vitest、`vp check`、`docs:check`、`messages:check` 均**待 Windows 实测**：

```powershell
git fetch origin &&
git switch test/d5c0i-alarm-session-jump-lifecycle &&
git pull --ff-only &&
git rev-parse HEAD &&
vp test run packages/core/test/alarm-session-controller.test.ts packages/core/test/alarm-subscription-adapter.test.ts &&
vp check &&
pnpm run docs:check &&
pnpm run messages:check
```

D1～D5 仍需维护者逐项确认。此处 `sourceVerified` 只是 Core 已有布尔输入，不是网络机器身份凭据；不启用任何正式报警事件生成、确认权限或工业设备写入。

## 2026-11-23 · D5c0j FR-011 进程内只读报警候选 Lab（待 Windows 验收）

维护者在 Windows 对 D5c0i 两份 Core 测试实测 **46/46**（托管器 12/12、订阅适配器 34/34）、`vp check` **437 个格式文件/286 个受检零警告错误**、`docs:check` **92 份**及 `messages:check` **310 个文件**通过。GitHub 对 PR #174 核对最新 HEAD `82f2300102c7be5fc4d8b4e16555cae735266a74`、四份差异、`@adui-dev` 指派、无未解决线程与冲突后，按维护者授权 Squash 合并至 `main@0297a74bd67a87a985f195b0d7c40d6697b886e2`。用户原始终端日志未包含 `git rev-parse HEAD`，不能把该结果写成在 Squash SHA 上直接执行的记录。

D5c0j 新增独立的 `scripts/lab-alarm-inprocess.mjs` 和 `scripts/lab-alarm-inprocess.cases.mjs`，只在单个 Node 进程中复用现有 `TagStore` 与 `AlarmSubscriptionAdapter`：模拟 GOOD 初始快照（序列 5）、合法业务跳号至 7、迟到序列 6 被 TagStore 忽略、将**本地实验标志**切为未核验后通过 8 终止候选并清理订阅、之后 Store 继续收到 9 但旧回调无法恢复候选。报告明确标记 `machineIdentityAuthenticated: false`、`transportHistoryComplete: false`、`formalAlarmEvents: 0`。模拟标志为 true 也**不构成机器来源认证**；TagStore 仍可存储输入，不能作为可信工业报警入口或传输完整性证据。

本批未新增网络监听、真实定时器、设备 I/O、数据库访问、凭据、告警触发/确认、正式服务端入口或 Web UI；仅增加独立 Lab 脚本、五项 Node 测试和文档。Windows 在最新分支执行以下命令（不需启动数据库、Docker、Keycloak 或工业设备）：

```powershell
git fetch origin &&
git switch test/d5c0j-alarm-inprocess-lab &&
git pull --ff-only &&
git rev-parse HEAD &&
node --experimental-strip-types --test scripts/lab-alarm-inprocess.cases.mjs &&
node --experimental-strip-types scripts/lab-alarm-inprocess.mjs &&
vp check &&
pnpm run docs:check &&
pnpm run messages:check
```

**验收边界**：五项测试是当前分支定义数量，并非已通过。协作容器无法通过网络获取 GitHub 仓库，未执行这组项目 Node 测试、`vp check`、文档及中文门禁。未来 D1～D5 的认证、服务端时间权威、独立传输游标、缺口恢复和报警事务仍待维护者专项审批；该 Lab 不属于正式实现，也不改变默认 fail-closed 发布门禁。

## 2026-11-23 · PR #175 D5c0j Windows 首轮结果与 JSDoc 中文门禁修复

维护者在 Windows 提供 D5c0j 首轮实测：`node --experimental-strip-types --test scripts/lab-alarm-inprocess.cases.mjs` **5/5 通过**；独立执行 `scripts/lab-alarm-inprocess.mjs` 的报告为初始序列 5、接受 7、迟到 6 不覆盖、来源模拟撤销后候选终止、资源各清理一次、Store 继续到 9、来源身份与历史完整性均未证明、正式报警事件为 0；`vp check` **439 格式文件 / 288 受检零警告错误**，`docs:check` **92 份通过**。最后 `messages:check` 因 Lab 的四处单行 JSDoc `@type` 缺少中文说明失败，退出码 **1**，因此**本批整条质量链未通过**。原终端日志未提供本地 HEAD，不能将这组成功结果严格绑定到远程最新提交。

针对上述真实错误，D5c0j 在 `scripts/lab-alarm-inprocess.mjs` 的四个 `@type` 注释后增补中文说明，并在 `docs/AI_MISTAKES.md` 记录 **E-103**。无测试、逻辑、类型表达式或工业安全条件变化；已按照仓库中文检查器同样的行匹配规则静态确认原四处不再触发，但**修改后未在 Windows 复验，不可标记通过**。

请在 PR #175 最终 HEAD 上重新运行：

```powershell
git pull --ff-only &&
git rev-parse HEAD &&
node --experimental-strip-types --test scripts/lab-alarm-inprocess.cases.mjs &&
node --experimental-strip-types scripts/lab-alarm-inprocess.mjs &&
vp check &&
pnpm run docs:check &&
pnpm run messages:check
```

本批仍仅为 FR-011 S0 进程内模拟与候选验证，不涉及任何已认证工业网关、真实采样时间权威、传输连续游标、报警事件持久化、确认授权或现场验收。

## 2026-11-23 · PR #175 完成 Windows 验收、D5c0k S0 自动质量门禁候选

维护者 Windows 对 D5c0j 最终修复候选重新执行 `pnpm run messages:check` **312 个文件通过**、`vp check` **439 格式文件 / 288 受检零警告错误**、`pnpm run docs:check` **92 份通过**、Node 原生 S0 Lab **5/5 通过**，并独立运行 Lab 得到初始 5、跳号 7、迟到 6 不覆盖、候选失效清理、Store 仍推进到 9 且身份/历史完整性均未证明、正式报警事件 0 的诊断。GitHub 检查 PR #175 的最终 HEAD 为 `9f7fecfab4432f37e9be7ae882f5d481d5c8870f`，仅涉及 5 份已审文件、`@adui-dev` 已指派、没有未解决意见或冲突，按维护者授权 Squash 合并到 `main@54a3d4b9868474e94ecbed81f088cdd8c259710e`。本批原始 Windows 日志**未打印本地 HEAD**，不能声称这些检查直接运行在合并提交。E-103 的中文注释修复已通过 Windows `messages:check` 实际复验。

D5c0k 仅在根 `package.json` 新增 `test:alarm:lab` 和 `lab:alarm`，将原有 **5 项 S0 Node 测试**固定纳入 `ready` 的 `test:unit` 之后、SSE 客户端检查之前；不改 Lab 源码、Core 生产代码或任何安全决策。新增质量门禁为同步离线验证，不应自动执行现场设备、真实 OIDC、PostgreSQL、工业网关、正式报警或其他带副作用操作。

**D5c0k 待执行的 Windows 检查**（需在最新分支执行；不代表已通过）：

```powershell
git fetch origin &&
git switch test/d5c0k-alarm-lab-ready-gate &&
git pull --ff-only &&
git rev-parse HEAD &&
pnpm run test:alarm:lab &&
pnpm run lab:alarm &&
pnpm run messages:check &&
vp check &&
pnpm run docs:check &&
pnpm run ready
```

`ready` 将再次执行 `test:alarm:lab`，需要在完整日志中确认新步骤被执行、原有步骤没有被跳过且最终进程退出码为 0。此处新增自动门禁只是进程内模拟覆盖，不等于 FR-011 正式认证、可靠游标、历史重放、报警事件事务或生产上线验收；D1～D5 仍待维护者专项批准。

## 2026-11-23 · D5c0l 双框架工业 UI 候选与待执行验收

PR #176 在 Windows 已验证 S0 Lab **5/5**（包括 `ready` 中实际运行）、Vitest **863/863**、NestJS E2E **63/63**，以及 React/Vue Web 构建、`vp check` **439/288 零警告错误**、`docs:check` **92 份**、`messages:check` **312 个文件**通过。GitHub 在合并前复核 13 份文件、新增的两套设计 Skill 与 `skills-lock.json`、最终 HEAD `ef26992f43c4eae6da2100a19a8d23be5da97b69`、Assignee `@adui-dev` 及无冲突后，按授权 Squash 合并至 `main@a3bca59ba176eb6d367b12c9d0264405d589d397`。**上传日志尾部没有 `ready` 最终退出码，不能把完整 ready 视为已经验收。** 原终端日志也未打印本地 HEAD，不能绑定到新 Squash 提交直接运行。

D5c0l 修改共享 Runtime 和 Studio UI 层，以及 Vue/React 三类现有页面的少量语义标记：导航焦点跳转、模拟运行响应式工艺与 Tag 面板、发布状态与只读预览、Studio 工作区视觉统一。没有更改 TagStore、报警候选、Runtime 数据解析、工程 Schema、OIDC API、Prisma、PLC/DCS 或正式发布 Gate。

以下命令与人工验收**当前均尚未在 D5c0l 分支实际执行**，不能提前标记通过：

```powershell
git fetch origin &&
git switch feat/d5c0l-industrial-ui-shell &&
git pull --ff-only &&
git rev-parse HEAD &&
pnpm run messages:check &&
vp check &&
pnpm run docs:check &&
pnpm run ready
```

Windows 真实浏览器还需分别在 React/Vue **1440×900 与 1024×768** 验收导航、模拟监控、已发布运行和 Studio：画布比例与网格、左右侧栏独立滚动、Popover、Tag 空状态、键盘 Tab→跳过导航、禁用/错误状态与无横向溢出。已有 `pnpm run test:browser`、`pnpm run test:tags:browser`、`pnpm run test:interop` 可作为功能回归，必要的真实 OIDC 发布专项需要独立受控环境和授权。可访问性与视觉合格需要截图和人工审阅，不得以 `vp check`、Vitest 或本批 CSS 静态核对替代。

相关 UI 基线：`docs/UI_DESIGN_SYSTEM.md`。工业来源认证、服务端正式报警、传输游标和设备控制均不属于本批。

## 2026-11-23 · PR #177 Windows 首轮结果、E-104 Studio 侧栏回归修复候选

维护者 Windows 在本批分支运行 `pnpm run ready`：依赖/配置/环境、中文文案 **312**、`vp check` **440 格式/288 受检零警告错误**、React/Vue 类型检查、Vitest **863/863**、报警 Lab **5/5**、NestJS E2E **63/63**、文档 **93 份**、React/Vue Web 构建均有成功记录；最后显示 NestJS 构建中的 Prisma Client 生成，日志**没有显示完整 `ready` 的最终退出码或本地 HEAD**，不可将其伪写为已证明整体返回 0。

随后 `pnpm run test:browser` 在 React/Vue 两端的 **1440×900、1024×768** 各报告 **16/19**，失败项均为“左侧栏固定 252px”“右侧栏固定 320px”“画布占据剩余宽度”，并以退出码 **1** 停止。该命令与 `test:tags:browser`、`test:interop` 用 `&&` 连接，因此后两项**没有执行**，不能将它们登记为通过或失败。对应问题记录为 **E-104**。

GitHub 远端源码与 `scripts/test-studio-browser.mjs` 的验收条件一致：原 `packages/tailwind/src/studio.css` 的共享基础值是 **252px/320px**，D5c0l 新加覆盖分别改成 260px/324px 和小屏的 238px/292px。修复候选已经**删除这两组新加覆盖**，不修改测试、业务和编辑器行为。此次代码与文档提交只进行远程静态核对，**修复后 Windows 浏览器及质量门禁尚未重新运行**。

请在 **PR #177 最新 HEAD** 执行以下命令；第一步须显示当前 HEAD，以便与 GitHub 验收绑定：

```powershell
git fetch origin &&
git switch feat/d5c0l-industrial-ui-shell &&
git pull --ff-only &&
git rev-parse HEAD &&
pnpm run test:browser &&
pnpm run test:tags:browser &&
pnpm run test:interop &&
vp check &&
pnpm run docs:check
```

若上述通过，再按需要运行 `pnpm run ready` 并显式打印 `$LASTEXITCODE`。同时在双框架 1440×900、1024×768 复查画布不溢出、面板内滚动、键盘焦点与 TDesign 控件行为；没有新建等价自定义 UI 组件。当前 PR 继续 Draft，不允许在此待验收状态下合并。

## 2026-11-23 · D5c0m 运行监控首屏与已发布空态布局候选

PR #177 的维护者 Windows 验收在最终候选 HEAD `7611dc27ac8ca70c19d80f29d1b4fae4725faec1` 上运行了完整 `pnpm run ready` 并明确打印 **退出码 0**；其中 Vitest **863/863**、S0 报警 Lab **5/5**、NestJS E2E **63/63**、双框架构建、`vp check` **440/288** 和文档 **93 份**均有通过记录。浏览器专项先前也确认 React/Vue 两个分辨率各 **19/19**、Tag CRUD 和完整双向工程 JSON 往返成功。GitHub 在无未解决线程、Assignee `@adui-dev`、分支可合并的情况下按明确授权 Squash 合并至 `main@76a2e697eba6d8034bc095e498328e68e0482edf`。`ready` 日志打印的是合并前功能 HEAD，不能误写为在 Squash SHA 上直接执行。

维护者提供运行监控、已发布运行和 Studio 的实际截图：Studio 基本保持全宽工作区，运行监控的诊断区占据首屏上方且工艺图较晚出现，已发布页面无有效快照时空状态区域过矮且剩余留白偏多。本次 D5c0m **只调整 Vue/React 共享运行样式及运行页静态展示顺序**：监控页扩大可用宽度，宽屏工艺图置于左侧、链路诊断及 Tag 置于右侧；两端 DOM 也将工艺图置于诊断之前，窄屏自然单列。发布页保持相同受控状态机，只让已存在的静态预览空态获得可辨认的区域与合理最小高度。Studio 的固定 252px/320px 侧栏和 16:9 画布保持不变。

依赖审查：Zod **4.6.7** 已在根 Catalog，现有服务端使用 Zod/Standard Schema；Day.js 当前**未列入 Catalog**，Runtime 页面已复用 `formatRuntimeUpdateTime` 和 `formatRuntimeDataAge`。本批没有新写日期/校验工具，也不引入新包、修改锁文件、改动发布权限或工业数据链路。今后有明确复杂日期/校验需要时先复用已有库，新增依赖须遵循 Catalog 与 pnpm 锁文件真实生成流程。

本批尚未执行项目命令及浏览器视觉测试；**PR #177 的历史通过结果不能等同新分支 D5c0m 已通过**。Windows 在当前分支验收：

```powershell
git fetch origin &&
git switch feat/d5c0m-runtime-workspace-layout &&
git pull --ff-only &&
git rev-parse HEAD &&
pnpm run ready &&
pnpm run test:browser &&
pnpm run test:tags:browser &&
pnpm run test:interop
```

额外需在 React/Vue **1440×900 和 1024×768** 实际查看运行监控工艺图、右侧诊断滚动、Tag 空态、已发布页面的无权限/无快照占位，以及页面是否横向溢出；发布仅显示已验证快照，不能用模拟 Tag 代替。截图视觉评审仍为独立验收项，不应由 CSS 静态检查、Studio 浏览器 19/19 或 `ready` 代替。

## 2026-11-23 · PR #178 合并与 D5c0n 正式发布 UI 待验收记录

维护者 Windows 对 PR #178 最终 HEAD `3f0998a5728015ea22ff3ffc0a34678e2fc32427` 执行 `git rev-parse HEAD && pnpm run ready && pnpm run test:browser && pnpm run test:tags:browser && pnpm run test:interop`：Vitest 863/863、S0 Lab 5/5、NestJS E2E 63/63、Vite+ 440/288 零警告错误、文档 93 份、双框架构建、Studio 76/76、Tag CRUD 与工程 JSON 完整互通均显示通过；日志未再次单独打印 `$LASTEXITCODE`，但后续 `&&` 子命令均实际执行且成功。三张新截图覆盖监控、未启动的已发布页面和 Studio，但不能代替真实授权发布快照的 OIDC 浏览器专项。GitHub 最终核对无未解决线程、可合并、Assignee `@adui-dev`，在维护者明确授权下将 PR #178 Squash 合并至 `main@be5084ef9621f93fa8ede3cc539686d56c248db5`。这是合并前 HEAD 的实测，不代表在 Squash SHA 上重新运行。

D5c0n 基于该主线仅调整已发布只读页面的三个可见操作按钮和无快照说明：React/Vue 均直接使用既有 TDesign `Button`；保留测试依赖的原生工程输入和多页选择器，以避免破坏 OIDC/CDP `HTMLInputElement` 原生 setter、表单提交、按钮禁用及 `data-testid` 语义；由 `@adui/scada-runtime` 输出七种受控状态的中文空态提示，拒绝态和离线态不误用一般“无画面”说明。新增针对状态映射的 Runtime Vitest 测试定义，未更改任何服务端发布指针校验、发布刷新时序、设备写入边界或实时 Tag 质量。

**本批尚未运行 Windows Vite+、Vitest、Web Build 或浏览器测试**。Windows 最小验收：

```powershell
git fetch origin &&
git switch feat/d5c0n-published-runtime-controls-empty-state &&
git pull --ff-only &&
git rev-parse HEAD &&
vp test run packages/runtime/test/published-runtime-view.test.ts &&
vp check &&
pnpm run docs:check &&
pnpm run messages:check &&
pnpm run build:web &&
pnpm run test:browser &&
pnpm run test:tags:browser &&
pnpm run test:interop
```

另需真实浏览器核对双框架未启动、无授权、未发布、离线、服务端异常及已验证快照的文字与按钮状态，确认既有同源 GET 和零写入保护。完整 `ready` 作为最终合并前的全链门禁；不能将 PR #178 的 863/863 作为本批的测试记录。

## 2026-11-23 · PR #179 Windows 回归及 D5c0o @adui/theme 待验收

PR #179 Windows 日志显示完整 `ready` 的 Vitest **864/864**、Lab **5/5**、NestJS E2E **63/63**、双 Web 构建、文档 **93** 份等步骤成功；后续通过同一个 `&&` 命令链继续运行 `test:browser` 双框架两种分辨率各 **19/19**、`test:tags:browser`、`test:interop` 均成功。**日志未单独打印本地 HEAD 和最终退出码**，但后续子命令的成功足以确认它们被实际执行；不能将其描述为在 GitHub Squash SHA 上直接测试。GitHub 复核 PR #179 头 `3b1ebfbb89fd67ff52404a19352d735869e693e6`、Assignee `@adui-dev`、无未解决评论且无合并冲突；经明确授权 Squash 合并至 `main@33c594c61d6155b2bc782d6114ccae0e43d2e9d8`。

D5c0o 基于上述 main 新增 `@adui/theme` CSS-only 包及 Runtime `workspace:*` 引用，将老主题入口改为兼容导入；两个 Web 的 TDesign 深色根选择器、Tailwind 基础字体间距和对等 Studio 局部变量迁移同步完成。新增静态单测验证 Token 唯一性、原颜色别名、双端主题加载和 Studio 左右固定侧栏。当前只完成 GitHub 远端源码静态检查，**未运行 Windows 构建或本批新单元测试，真实锁文件也尚未生成**。

先在当前分支使用仓库 pnpm 12.18.0 更新锁文件（这次仅为新工作区包和本地 workspace 链接，不应出现新增网络包）：

```powershell
git fetch origin &&
git switch feat/d5c0o-shared-theme-tokens &&
git pull --ff-only &&
pnpm install --lockfile-only &&
pnpm install --frozen-lockfile &&
git diff -- pnpm-lock.yaml &&
git status --short
```

人工审查后将真实生成的 `pnpm-lock.yaml` 提交/推送到当前 PR；**不要手工构造、跳过提交或要求 `ready` 忽略锁文件错误**。之后执行 `pnpm run ready && pnpm run test:browser && pnpm run test:tags:browser && pnpm run test:interop`，并在 Windows React/Vue 的 1440×900、1024×768 对比旧新主题：检查背景、字号与行高、操作间距、TDesign Button/TagManager 禁用状态与键盘焦点、画布 16:9、固定侧栏、Tag STALE/GOOD 和已发布 `UNAVAILABLE` 展示。当前 PR 必须保持 Draft；所有测试结果须绑定最终 HEAD。

## 2026-11-23 · PR #180 Windows 通过；D5c0p 共享主题等值迁移待验收

维护者提供的 PR #180 Windows 日志确认：`ready` 的依赖清单 13、中文扫描 316、Vite+ 445 个格式文件及 289 个受检零告警、Vitest **868/868**（其中主题 4/4）、Lab 5/5、NestJS E2E 63/63、Docs 93、React/Vue/NestJS 构建完成；紧接的 React/Vue 两种分辨率 Studio 4 组各 19/19，Tag CRUD 与跨框架 JSON 往返通过。同一 `&&` 命令链各步骤均执行，但日志没有单独列出本地 SHA 和 `$LASTEXITCODE`，不能称为在最终 Squash SHA 上重新实测。经 GitHub 检查 PR #180 `e93eb74e16325c34e7daf29a793ba7fd17552059` 可合并、无未解决审查线程、Assignee `@adui-dev`，锁文件只增加 `packages/theme` importer 和 Runtime 工作区依赖；明确授权后合并至 `main@8ff4ca82b8f983a32bbd9f98bdf99087b41877c0`。

D5c0p 从此主线仅修改 `packages/runtime/src/runtime.css` 的 19 条声明和 `packages/tailwind/src/studio.css` 的 11 条声明，把已存在的等值像素、字号、字重、圆角或行高换成共享 `@adui/theme` CSS Variables，不涉及新增依赖、更新锁文件或任何业务逻辑。GitHub 源码逐行比对证实两份 CSS 行数不变，恰有 **19 + 11** 行不同，所有新 `var()` 展开后均与原始声明完全相等；这只是静态证据，不能代替真实编译、浏览器和桌面运行结果。

新增 `theme-tokens.test.ts` 的两项 CSS 引用回归断言：覆盖 Runtime 导航/空态、Studio 工程列表、既有 Token 数值和固定 252px/320px 侧栏。初版断言误取最后一个同名 CSS 规则，在基础规则之后存在窄屏媒体查询时误报；已调整为扫描所有匹配规则，记录为 E-105。本批尚未实际运行 `vp check` 或测试，不能称为通过。

Windows 最小检查：

```powershell
git fetch origin &&
git switch feat/d5c0p-theme-typography-spacing &&
git pull --ff-only &&
vp test run packages/runtime/test/theme-tokens.test.ts &&
vp check &&
pnpm run messages:check &&
pnpm run docs:check &&
pnpm run build:web &&
pnpm run test:browser &&
pnpm run test:tags:browser &&
pnpm run test:interop
```

随后执行完整 `pnpm run ready`，检查 `$LASTEXITCODE` 并核对最终 HEAD。手工比较 React/Vue 1440×900、1024×768 的导航、发布空态、状态诊断、工程列表、聚焦/禁用颜色及 16:9 固定侧栏；静态 Token 数值一致不意味着各浏览器的最终计算样式已实测一致。正式工业现场验证、OIDC 真实发布授权专项与生产设备写入均不在本批范围。

## 2026-11-23 · PR #181 Windows 质量链与 D5c0q 下一批验收计划

维护者上传的 PR #181 Windows 日志：`vp check` **445 格式文件/289 受检零告警**，`theme-tokens.test.ts` **6/6**，完整单测 **70/70 文件、870/870 用例**，报警 Lab **5/5**、SSE 客户端 **8/8**、故障代理 **4/4**、NestJS E2E **63/63**，文档 **93** 份、中文扫描 **316** 份、React/Vue 构建均完成。服务端构建输出至 Prisma Client 生成，无进一步输出；日志未单独打印 `ready` 最终退出码、本地 HEAD 或本次浏览器/Tag/互通测试，不能认定这些缺失环节已通过。GitHub 实际核验最终 HEAD `44cd8b562f5b0434172d1823531f7a780f00b919`，审查线程为空、Assignee `@adui-dev`，经维护者明确授权 Squash 合并为 `main@66c006de3fb915138ca79608afac5bb1b9c542a7`。

D5c0q 仅在共享 `studio.css` 对属性面板的现有字体、间距与圆角做**数值等价**的 Token 引用替换，另外让保存草稿、添加图元、页面标签中的本地 hover 强调只针对非禁用按钮；保留 `focus-visible`、TDesign 原生状态、DOM、252px/320px 侧栏及 SVG 几何。主题静态回归从 6 项扩充到目标 **8 项**，新增对等值刻度、禁用 hover 和官方 TDesign 状态变量的检查。此处只是 GitHub 候选代码与静态核对，**未运行 Windows Vite+、Vitest、浏览器或完整 ready**。

Windows 复验（在本项目根目录，先确保当前分支及工作区修改已妥善处理）：

```powershell
git fetch origin
git switch feat/d5c0q-theme-property-controls
git pull --ff-only
git rev-parse HEAD
vp test run packages/runtime/test/theme-tokens.test.ts
if ($LASTEXITCODE -ne 0) { throw "主题回归失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "代码检查失败" }
pnpm run ready
if ($LASTEXITCODE -ne 0) { throw "完整质量链失败" }
pnpm run test:browser
if ($LASTEXITCODE -ne 0) { throw "Studio 浏览器回归失败" }
pnpm run test:tags:browser
if ($LASTEXITCODE -ne 0) { throw "Tag 浏览器回归失败" }
pnpm run test:interop
if ($LASTEXITCODE -ne 0) { throw "跨框架工程互通失败" }
git status --short
```

人工比较 React/Vue 1440×900 和 1024×768：属性面板表单布局及文字密度、不可编辑图元的 TDesign Input/Button 禁用状态、可见键盘焦点、无选中图元空态、工具栏按钮 hover、缩放和侧栏固定宽度。测试不连接现场 PLC/DCS，也不授权任何设备写入。

## 2026-11-23 · PR #182 完整验收与 D5c0r 分级复验

PR #182 维护者 Windows 日志：`ready` 质量链的 `vp check` 445 文件格式/289 个受检零告警，Vitest **872/872**（主题 **8/8**）、NestJS E2E **63/63**、文档 **93** 份、双框架 Web 及 Server 构建完成，退出检查未触发。初次浏览器测试因本机 HTTPS CA 不受信任而失败；维护者恢复受信任证书后，React/Vue 1440×900、1024×768 四组各 **19/19**，合计 **76/76**，两端 Tag 管理与 JSON 互通均通过。未关闭 TLS 校验；日志没有单独输出本地 HEAD。GitHub 最终 HEAD `54ebf3236c39d2ab66f1ea68b055714a4d8e1ddb`，获明确授权后 Squash 合并为 `main@62265b14f11d20580c0dd58123977fef8304ccdb`。

**增量验收去重规则**：

- `pnpm run ready` **已包含** `vp check`、完整单测（包括主题专项）、前后端类型检查、离线安全/配置测试、NestJS E2E、`docs:check` 和构建。若同一 HEAD 的 `ready` 已成功，不应重复执行这些被覆盖的命令。
- `pnpm run test:browser`、`pnpm run test:tags:browser`、`pnpm run test:interop` **不属于** `ready`，需按改动实际影响选择。仅影响 Studio CSS 布局时要跑 `test:browser`；涉及 Tag CRUD 或工程导入导出语义时才额外跑对应专项。
- 小型 CSS Token 变更采用定向主题测试、`vp check`、`docs:check` 和双端真实浏览器几何回归，不要求每次提交重复完整 `ready`；核心业务、依赖、权限/审计、数据库、安全边界或关键发布路径变更，需升级为完整质量链及相关集成专项。所有执行结果均绑定当前 HEAD，旧 PR 结果不能冒充新代码已实测。
- HTTPS 测试需要受信任的 CA（可用 `NODE_EXTRA_CA_CERTS`）；禁止 `NODE_TLS_REJECT_UNAUTHORIZED=0` 和忽略证书错误。

D5c0r 本批仅对版本历史弹层进行 12 条 CSS **等值** Token 迁移，并新增 1 项主题静态测试，预计专项 **9 项**。GitHub 已静态检查声明及新断言，但本分支 Windows 测试**尚未执行**。建议在最终 HEAD 运行：

```powershell
git fetch origin
git switch feat/d5c0r-theme-version-history
git pull --ff-only
git rev-parse HEAD
vp check
if ($LASTEXITCODE -ne 0) { throw "代码检查失败" }
vp test run packages/runtime/test/theme-tokens.test.ts
if ($LASTEXITCODE -ne 0) { throw "主题专项失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run test:browser
if ($LASTEXITCODE -ne 0) { throw "双框架 Studio 浏览器回归失败" }
git status --short
```

人工检查版本弹层的打开/关闭、滚动边界、焦点可见性以及 1440×900、1024×768 下的布局，确保 252px/320px 侧栏和 16:9 SVG 画布不受影响。无工程写入或现场设备操作。

## 2026-11-23 · D5c0s TDesign 组件复用审计和后续真实浏览器验收门禁

维护者对 PR #183 的实测：`vp check` 445 格式/289 受检零告警、主题 9/9、文档 93 份、React/Vue 双分辨率 Studio 76/76；无失败退出检查，工作区 `git status --short` 为空。Windows 未单独输出本地 SHA；PR 最终 HEAD `3c7cc6800ba095ca6134356ab927317672282a92`，明确获准后 Squash 合并至 `main@e252ecce8630e38e12a51bdef088ebb8b905c846`。

组件能力核对见 [TDesign 组件复用审计](TDESIGN_COMPONENT_AUDIT.md)。当前每框架 10 处自定义 `details`（Studio 9 + 工程管理 1），后续改为 Dropdown/Popup/Collapse 等时，既有 `test-studio-browser.mjs`、Tag/互通及 OIDC/发布预检测试中有直接通过 `details.open`、`summary` 和 CSS 类名定位的真实页面操作，**必须随真实 UI 更新测试路径，不能删除业务、安全、几何断言**。

后续首批页面管理 Dropdown 验收需同时覆盖 React/Vue：真实点击菜单打开、选项禁用状态（页数 100、首页/末页、仅一页）、命令后的页面和 JSON 语义、菜单选择后关闭、Esc/外部点击、键盘焦点与 1440×900/1024×768 下无裁切。固定侧栏 252px/320px、16:9 画布、Tag 绑定/保存和工业只读安全边界始终不变。先用 Catalog 固定版本的官方 TDesign 类型/文档核实 API，构建/浏览器实际执行才可宣告通过。本批只有文档修改，未运行 Windows 新分支测试。

## 2026-11-23 · PR #184 文档验收；D5c0t TDesign 页面菜单双端候选

PR #184 维护者 Windows `docs:check`：**94 份 Markdown 通过**，不能据此推断 UI 或业务测试。GitHub 最终头 `1f41a45783b0f827060a805003bb5d0e7161efe4`，经授权 Squash 合并为 `main@343120d9019e28d59a254977c3bc6e70c5f7c4b1`。

D5c0t 仅替换页面管理 `details/summary + 绝对定位菜单` 为 React/Vue 官方 TDesign Dropdown（对应 Catalog 版本 `1.18.6` / `1.20.11`），未动其他弹层或页面 CRUD 实现。浏览器脚本的原 19 个断言全部保留并新增 8 个：TDesign 触发按钮、六项命令、禁用边界、创建页面、执行后关闭、禁用命令不修改工程、点击外部收起、键盘焦点。双端四视口**预期 27/27 × 4 = 108**；只是验收目标，**尚未运行**。

本小批建议 Windows 根目录依次检查最新 PR HEAD、Web 类型、Vite+、文档与实际浏览器，不机械重复上批 `ready`/Tag/互通：

```powershell
git fetch origin
git switch feat/d5c0t-tdesign-page-dropdown
git pull --ff-only
git rev-parse HEAD
pnpm run typecheck:web
if ($LASTEXITCODE -ne 0) { throw "前端类型检查失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run test:browser
if ($LASTEXITCODE -ne 0) { throw "Studio 双框架浏览器测试失败" }
git status --short
```

真实浏览器验收同时人工检查页面菜单 Esc、键盘导航、选项滚动与 1024×768 下贴边定位。本批自动浏览器只验证触发器可聚焦，未声称已完全覆盖键盘导航。菜单关闭行为通过官方组件执行；工程文件、Tag、报警、OIDC、发布和设备写入边界不在本次代码变化中。

## 2026-11-23 · PR #185 质量验收；D5c0u 文件草稿 Popup 定向回归

PR #185：Windows 实测 `pnpm run typecheck:web` 成功、`vp check` **446 个格式文件/289 受检零告警**、`docs:check` **94 份**，React/Vue 1440×900 和 1024×768 四组 Studio 测试分别 **27/27**，总 **108/108**。失败退出检查未触发。GitHub 最终 HEAD `9963000ac0cdd42dd281df928809922582b25c86`、Squash 合并 `main@63cce4d6a0824ae766a4b9f436e65665ad568030`；本机日志未单独提供 HEAD，不能宣称在合并 SHA 上运行。

D5c0u 只迁移「文件与草稿」Popup 容器，TDesign React/Vue 固定版本 API 已核对；JSON 导入仍使用原生文件输入及自有校验，未发生网络上传。`test-studio-browser.mjs` 只更新文件菜单的真实点击入口，并增加 3 项 Popup 断言，原 27 项 Studio 断言全部保留，目标每视口 **30 项 × 4 = 120**。这批牵涉 JSON 互通、自动保存、历史加载竞争，故除了 `test:browser` 还必须独立运行 `test:interop`、`test:versions:safety`、`test:legacy:browser` 和 `test:multitab`（必要时 `test:versions`）。不机械重复无关 NestJS/网关全量 `ready`；若出现代码/安全边界变化再扩大验证。**上述均为待验收目标，不是已执行结果。**

Windows 根目录定向验收（先确认本机可信 HTTPS 证书和测试服务）:

```powershell
git fetch origin
git switch feat/d5c0u-tdesign-file-popup
git pull --ff-only
git rev-parse HEAD
pnpm run typecheck:web
if ($LASTEXITCODE -ne 0) { throw "双框架类型检查失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "代码检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run test:browser
if ($LASTEXITCODE -ne 0) { throw "Studio 双框架 Popup 回归失败" }
pnpm run test:interop
if ($LASTEXITCODE -ne 0) { throw "双框架 JSON 互通失败" }
pnpm run test:versions:safety
if ($LASTEXITCODE -ne 0) { throw "历史版本并发安全失败" }
pnpm run test:legacy:browser
if ($LASTEXITCODE -ne 0) { throw "历史草稿迁移失败" }
pnpm run test:multitab
if ($LASTEXITCODE -ne 0) { throw "多标签页 CAS 保护失败" }
git status --short
```

人工复核：文件菜单首次开启/反复开合/点击外部/Esc/键盘焦点；导入文件选择和取消、合法/非法/超过 2 MiB JSON，导出 Blob 下载，草稿恢复/清除的确认取消分支，以及 1440×900/1024×768 菜单不被裁切。不得通过关闭 TLS 校验或删除原有工程、权限、CAS 断言让脚本过关。

## 2026-11-23 · D5c0u PR #186 Windows 多标签页阻塞与安全诊断候选

维护者在 Windows 对 PR #186 执行顺序验收：`typecheck:web`、`vp check`（446 格式文件/289 受检零告警）、`docs:check`（94）、`test:browser` React/Vue 四视口 **30/30 × 4 = 120/120**、`test:interop` 完整双框架往返、`test:versions:safety` React/Vue、`test:legacy:browser` React/Vue 迁移与快照校验，均通过。`test:multitab` React 四个阶段通过后，在**首次 Vue 两标签页导航进入 Studio** 时失败：导航按钮已激活但 `.studio-workspace` 未按时出现，`ELIFECYCLE` 退出码 1；**Vue 多标签页未执行，PR 不具备合并条件**。该日志未单独打印本地 HEAD，不能严格绑定 GitHub SHA。

已在现有 Draft 分支仅增强 `scripts/test-studio-browser.mjs` 中异步工作台导航失败的分类诊断：观察模块请求、脚本异常、资源失败和未处理 Promise 拒绝；仍坚持原 15s/5s 工作台/SVG 等待和原多标签页 BroadcastChannel、IndexedDB CAS、墓碑及故障恢复断言，不自动重试、不跳过 Vue、不拉长超时，不输出异常正文或资源 URL。由于原始日志不足以证明具体原因，此修改只是**诊断候选，尚未解决根因，也未重新通过 Windows 验收**。

最新分支建议最小复验（先核对本地 HEAD；不需要重复运行前七项已完成的业务专项）：

```powershell
git fetch origin
git switch feat/d5c0u-tdesign-file-popup
git pull --ff-only
git rev-parse HEAD
node --check scripts/test-studio-browser.mjs
if ($LASTEXITCODE -ne 0) { throw "浏览器脚本语法检查失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run test:multitab
if ($LASTEXITCODE -ne 0) { throw "多标签页安全测试仍失败，请保留新增诊断类别" }
```

若首次 Vue 加载再次失败，提供日志中的**固定布尔诊断项**即可，不必提供原始异常、Cookie、Token 或工程数据。如多标签页通过，后续仍须评估此前是否为不稳定异步加载，必要时多次仅复验该专项；不能在根因未明时声称 E-106 已关闭。

## 2026-11-23 · E-106 第二次失败后补充 CDP 同源模块 HTTP 诊断

Windows 最新日志确认：`node --check`、`vp check`（446 文件格式正确/289 受检零告警）和 `docs:check`（94 份）均通过，但 `test:multitab` 再次在 React 四阶段完成后、首次 Vue 双标签进入 Studio 时失败。页面分类为工作台=false、SVG=false、模块请求=true、模块加载异常=true、脚本异常=false、未处理异步拒绝=true、脚本或样式资源失败=false，命令退出码 **1**。这是对动态 import 失败的证据，**不是 HTTP 504 的证据**。

当前 Draft 仅进一步修改测试脚本：在原本 `Promise.all` 的 Vue 首次双标签导航期间启用 CDP `Network.enable`，观察本地同源的脚本/预构建依赖请求；失败时追加 `首标签`/`次标签` 的 `Studio模块HTTP`、`失败请求`（按请求类别、HTTP 状态或固定网络错误类别），随后仍按原失败退出。关闭观察者并清理请求 Map，不输出资源 URL、正文、私钥、Cookie、Token 或原始网络异常；React/Vue 业务、15s/5s 等待、HTTPS 校验、Studio 几何及全部 CAS 多标签安全断言未变。

如果输出为 `Vite预构建依赖:HTTP504`，再核对 Vue Vite 服务端优化器日志、依赖缓存版本及是否存在动态路由依赖发现；是否使用官方 `optimizeDeps.include` 应结合具体失败模块确定，不能一概调整。若为 4xx/其他 5xx、证书、连接拒绝或网络失败，则分别诊断对应来源；未观察到响应不代表 HTTP 200。

本批仅需在最新 HEAD 运行 `node --check scripts/test-studio-browser.mjs`、`vp check`、`pnpm run docs:check` 和 `pnpm run test:multitab`。前七项业务专项在之前候选中已通过，不机械重复 `ready`。**根因与新提交的测试结果都待 Windows 验证，PR #186 仍为 Draft，不能合并。**

## 2026-11-23 · E-106 第三次网络诊断与 Vue Studio 依赖预构建候选

维护者 Windows 第三次 `test:multitab` 退出 1；React 四组双标签 CAS 安全场景通过后，Vue 首次并发进入 Studio 失败。CDP 网络诊断：首标签 `Studio模块HTTP=200`、`失败请求=Vite预构建依赖:其他网络错误`；次标签 `Studio模块HTTP=200`、`失败请求=其他同源资源:导航中断`。`node --check`、`vp check`（446/289 零告警）和 `docs:check`（94）通过。网络层尚未暴露准确 Chromium 错误码，**不存在已证实的 HTTP 504 或具体依赖文件名**。

本批只在 Vue Vite 配置添加开发期 `optimizeDeps.include: ['tdesign-vue-next', 'tdesign-icons-vue-next']`，因为 Vue `App.vue` 动态加载 Studio 且两个包主要在 Studio 中首次引入。Vite 官方指南说明新依赖被发现时可能触发重新预构建和页面重载；此配置用于**预先发现依赖**，不是关闭优化器、安全验证或动态加载。`test-studio-browser.mjs` 补充受限 Chromium `net::ERR_*` 错误码；不输出资源地址、网络正文、会话标识、原始异常。该修复是待验证假设，React/Vue 业务、Schema、IndexedDB CAS、15s/5s 导航门禁与真实并发完全未变。参考：https://vite.dev/guide/dep-pre-bundling.html。

Windows 验收必须先让原 Vue 开发终端停止并使用新配置重启，建议在该终端执行 `vp dev --force`（先运行 `vp dev --help` 确认当前 Vite+ 1.5.0 接受 `--force`；不能直接改写其他进程）。React 开发服务保持原运行状态。仅当确认 HTTPS 15174 服务启动且可信 CA 正常后，在新的 PowerShell 中运行：

```powershell
git fetch origin
git switch feat/d5c0u-tdesign-file-popup
git pull --ff-only
git rev-parse HEAD
node --check scripts/test-studio-browser.mjs
if ($LASTEXITCODE -ne 0) { throw "浏览器脚本语法检查失败" }
pnpm run typecheck:web
if ($LASTEXITCODE -ne 0) { throw "双框架类型检查失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "代码检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run test:multitab
if ($LASTEXITCODE -ne 0) { throw "多标签页安全测试失败，请保留 Chromium 错误码" }
git status --short
```

若多标签页通过，应在同一新 HEAD 和干净开发进程下再运行一次该专项验证稳定性，随后复验 `pnpm run test:browser`（当前候选的 Vite 配置影响 Vue 开发构建）。无需重复原已通过的 interop、legacy、versions 或全量 `ready`，除非又有业务/依赖变化。**PR #186 保持 Draft，Vue 多标签 CAS 和修复效果未取得真实通过证据前不合并。**

## 2026-11-23 · E-106 已捕获 Chromium ERR_CACHE_WRITE_FAILURE，改为定向 HTTP 缓存隔离

维护者第四次 Windows 日志：`node --check` 成功，`typecheck:web` React/Vue/API Client/草稿存储通过，`vp check` **446 格式/289 受检零告警**，`docs:check` **94 份**，普通 `test:browser` React/Vue 1440×900、1024×768 **120/120** 通过。独立 `test:multitab` React 四阶段成功，Vue 第一次双标签导航失败、退出码 1；CDP 首标签 `Studio模块HTTP=200`、`Vite预构建依赖:Chromium错误码=net::ERR_CACHE_WRITE_FAILURE`；次标签 `Studio模块HTTP=200` 且无可见失败。HTTP 200 证明 Studio 模块源请求已返回，**实际失败在 Chromium 本地 HTTP 缓存写入**，不是可确认的 504 或数据库 CAS 错误。日志中本地 Git HEAD 没有单独输出。

**当前修复候选**：回滚未能消除错误的 Vue `optimizeDeps.include`，恢复 Vite 配置与 `main` 一致；在 `--multitab` 的 Vue 首次导航前仅对两个 CDP 标签页调用 `Network.setCacheDisabled` 并等待命令成功。Chrome DevTools Protocol 对该参数的定义是“忽略每个请求的 HTTP 缓存”，不是禁止 IndexedDB、CacheStorage、BroadcastChannel 或数据库事务。**无需更改 Vue 页面、TDesign 依赖、业务功能、草稿 CAS、工控安全边界或原有 15s/5s 超时。**

验证只需在 PR #186 最新 HEAD 执行：

```powershell
git fetch origin
git switch feat/d5c0u-tdesign-file-popup
git pull --ff-only
git rev-parse HEAD
node --check scripts/test-studio-browser.mjs
if ($LASTEXITCODE -ne 0) { throw "脚本语法检查失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 代码检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run test:multitab
if ($LASTEXITCODE -ne 0) { throw "多标签页安全测试失败" }
git status --short
```

前七项类型/业务/浏览器专项已在前轮运行，且这次没有新应用代码或数据模型变更，不机械重复完整 `ready`、Tag、互通、版本安全与普通 Studio 120 项。若本次 `test:multitab` 通过，为排除测试不稳定可再独立复验一次；**新候选仍未 Windows 实测，不能报告修复完成**。

若 Chromium 仍出现 `ERR_CACHE_WRITE_FAILURE`，再检查测试进程临时 Chromium 用户目录的剩余空间/权限/安全软件策略，不要删除用户正常 Chrome Profile；保留安全分类日志即可，不收集原始请求 URL、会话令牌、Cookies 或工程数据。

## 2026-11-23 · PR #186 合并验收；D5c0v 本地版本历史 Popup 定向测试

维护者 Windows 最终复测 `node --check`、`vp check`（446 个格式文件/289 个受检零警告或类型错误）、`docs:check`（94）通过；`test:multitab` React 与 Vue 各四个安全场景全部通过，退出检查未触发。之前同 PR 的普通 Studio **120/120**、双框架 JSON 互通、版本安全和旧草稿迁移及 `typecheck:web` 已执行通过。GitHub PR #186 经明确授权从最终 HEAD `c67bc33d1520b10a0a046e51d52213a8115bff0c` Squash 合并到 `main@1faca1a386c83314e24f245b7ea394c80f1c7cb0`；测试日志未单独显示本地 SHA，不能称为在合并 SHA 上直接运行。`ERR_CACHE_WRITE_FAILURE` 的本轮测试阻塞通过隔离 Chromium HTTP 缓存绕过，系统环境诱因仍待定位。

D5c0v 将 React/Vue「本地版本历史」由原生 `details` 改为 TDesign Popup，打开触发原有历史刷新，维护原始 SHA-256、IndexedDB CAS、历史差异、取消/确认载入、旧草稿迁移及导入竞争校验。新版浏览器脚本使用真实 Popup 按钮操作，保留全部版本/安全断言；普通 Studio 四组额外增加 3 项，目标 **33/33 × 4 = 132/132**，尚未实跑。

本批涉及本地版本操作及历史库失败，应在同一最终 HEAD 上执行以下定向验收，而不是机械重跑整套 `ready`：

```powershell
git fetch origin
git switch feat/d5c0v-tdesign-local-history-popup
git pull --ff-only
git rev-parse HEAD
pnpm run typecheck:web
if ($LASTEXITCODE -ne 0) { throw "双框架类型检查失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run test:browser
if ($LASTEXITCODE -ne 0) { throw "双框架 Studio 浏览器回归失败" }
pnpm run test:versions
if ($LASTEXITCODE -ne 0) { throw "本地历史版本操作失败" }
pnpm run test:versions:safety
if ($LASTEXITCODE -ne 0) { throw "历史版本并发安全失败" }
pnpm run test:legacy:browser
if ($LASTEXITCODE -ne 0) { throw "旧工程历史快照迁移失败" }
pnpm run test:release:preflight:browser
if ($LASTEXITCODE -ne 0) { throw "独立发布预检入口回归失败" }
git status --short
```

人工查看 React/Vue 1440×900、1024×768 下的版本历史弹层开合、外部点击、Esc/键盘焦点、长列表滚动、查看差异、取消及确认载入，以及发布预检和服务端版本入口仍可访问。保留本地草稿 CAS、业务错误拒绝与 SVG 画布约束；当前代码仅经 GitHub 静态差异检查，**不能声称测试已通过**。

## 2026-11-23 · PR #187 Windows 历史迁移超时与 Popup 关闭同步候选

维护者在本次 Windows 定向验收中执行：`typecheck:web` 通过；`vp check` **446 格式/289 受检零警告**；`docs:check` **94 份**；普通 Studio React/Vue 四视口 **132/132**；`test:versions` 两端通过；`test:versions:safety` 两端及不同 Origin 隔离通过。接着 `pnpm run test:legacy:browser` 在 React localStorage 0.2.0 和 IndexedDB 0.2.0 草稿迁移分别通过后，由 `studioVersionRowsInPage` 抛出「历史版本列表加载超时」，命令退出码 **1**。旧 Project Snapshot 与 Vue 三条旧数据迁移路径尚未完成；因为检查链中断，`test:release:preflight:browser` 尚未执行。本轮日志未单独输出本地 HEAD，不能断言通过结果对应 GitHub 的最终分支 SHA。

**当前最小候选**：仅修改 `scripts/test-studio-browser.mjs`，使文件草稿菜单的真实 TDesign Popup 关闭后等待面板不可见；本地历史库初始化后明确点击关闭并等待隐藏，再向既有 IndexedDB 版本库注入旧快照；版本列表等待超时区分面板未挂载、不可见或忙碌。仍使用真实按钮触发，不调用旧 `details.open`；保留 12 秒列表加载门禁、原始 SHA-256、只读归一化、历史恢复以及 React/Vue 全部安全断言。**异步关闭与后续打开竞争目前是代码层面的怀疑，不是经实测确认的唯一根因。** 未修改正式业务组件、IndexedDB Schema、CAS、权限或工业通信。

**待维护者在最新 HEAD Windows 复验**：`node --check scripts/test-studio-browser.mjs`、`vp check`、`pnpm run docs:check`、`pnpm run test:legacy:browser`；如通过，再运行 `pnpm run test:versions`、`pnpm run test:versions:safety` 和 `pnpm run test:release:preflight:browser`。失败时保留新状态分类，不通过放宽时间、删除断言或覆盖真实迁移数据掩盖问题。PR #187 继续 Draft，未经完整验收及明确授权不得合并。

## 2026-11-23 · PR #187 E-107 修复 finally 抛错导致 Vite+ 告警

维护者对上一版 PR #187 执行 `vp check --fix` 的真实日志：`eslint(no-unsafe-finally)` 报告 `scripts/test-studio-browser.mjs:1743` 在 `finally` 中抛出「TDesign 文件草稿弹层关闭超时」可能覆盖原始异常，**0 错误、1 告警**，格式化完成。因存在告警，本轮不能标记为质量门禁通过，且尚未提供修复后浏览器验收结果。

本次已将 `studioDraftFileActionInPage` 的 5 秒 Popup 关闭等待移至 `finally` 外；`finally` 只恢复测试临时替换的 `window.confirm` 并触发关闭。成功通知改用局部变量保留，正常操作后再检查关闭结果，原有 12 秒业务等待、失败异常传播和关闭超时均保留；未更改正式组件、历史版本仓储及安全断言。详见 E-107。

**最新候选待 Windows 实测**：同步 PR #187 HEAD 后执行 `node --check scripts/test-studio-browser.mjs`、`vp check`、`pnpm run docs:check` 和 `pnpm run test:legacy:browser`。只有完整通过后再运行 `pnpm run test:versions`、`pnpm run test:versions:safety`、`pnpm run test:release:preflight:browser`；不得以 `vp check --fix` 的「Formatting completed」代替零告警结论。PR 保持 Draft，未经明确授权不得合并。

## 2026-11-23 · PR #187 最终验收通过；D5c0w 全量 TDesign UI 迁移待验收

维护者在 PR #187 最终 Windows 验收链上运行 `node --check` 成功、`vp check` **446 个格式文件/289 个受检文件零警告/错误**、`docs:check` **94 份**，旧本地数据迁移 React/Vue 各 localStorage、IndexedDB 草稿、历史 Project Snapshot 共 **六条**、`test:versions`、`test:versions:safety`（包含双 Origin 隔离）与 `test:release:preflight:browser` 均通过。合并前一轮普通 Studio **132/132** 通过；用户明确批准，PR #187 Squash 合并为 `main@6c2200fe3d0419bb31f4226eec524e944d0c524e`。本地 HEAD 不在日志中，不将其捏造成对应合并提交直接跑过测试。

### D5c0w · 需对同一最新 HEAD 完成的整批测试

本批改动跨 React/Vue 全部通用组件、真实 Dialog、Upload 和 OIDC 浏览器辅助脚本。**下列测试为要求，不是已经执行成功的结果**。必须先通过前置质量检查，再运行同一最终分支的业务安全和视觉回归。测试中出现的安全确认不可通过恢复 `window.confirm`、降低断言、绕过 OIDC、放宽 CAS 或延长等待上限来掩盖。

```powershell
git fetch origin
git switch feat/d5c0w-tdesign-unified-ui
git pull --ff-only
git rev-parse HEAD

$checks = @(
  "pnpm run typecheck:web",
  "vp check",
  "pnpm run messages:check",
  "pnpm run docs:check",
  "pnpm run test:unit",
  "pnpm run test:browser",
  "pnpm run test:tags:browser",
  "pnpm run test:interop",
  "pnpm run test:versions",
  "pnpm run test:versions:safety",
  "pnpm run test:legacy:browser",
  "pnpm run test:release:preflight:browser",
  "pnpm run test:multitab"
)
foreach ($check in $checks) {
  Write-Host "执行：$check"
  Invoke-Expression $check
  if ($LASTEXITCODE -ne 0) { throw "验收失败：$check" }
}
```

另须在**先前已授权且仍隔离的本机 OIDC HTTPS Lab**，按仓库现有专项入口运行涉及服务端工程管理、确认后版本漂移、延迟拒绝、只读发布预检、真实双标签权限的相关测试；本 PR 未授权新建/删除数据库、修改 ACL、发起设备写入或部署生产。不能把 Node 模拟测试等同真实 IdP/HTTPS/CAS 验证。需要人工核对 React/Vue 的两个视口（1440×900、1024×768）中 Popup 与 Dialog 的 Esc/焦点、取消不写入、长列表滚动和贴边位置，以及 252px/320px 侧栏与 16:9 SVG 画布不回归。

已执行证据仅限 GitHub 源码静态复核、固定版本官方组件 Props 检查及部分 Node 脚本函数语法解析；以上 Windows/真实业务测试均未在本分支执行。只有最终 HEAD 的完整通过输出才能进入合并评审；新 PR 默认 Draft、指派 `@adui-dev`，未经维护者授权不合并。

## 2026-11-23 · PR #188 首次 Windows Vite+ 类型错误（E-109，待修复后验收）

维护者实际运行 `vp check --fix`：在 React Studio 图层拖拽三处报 **TS2345（3 错误）**，已发布运行页及 Studio 的 Select 回调共 **4 条 `no-base-to-string` 告警**；291 个受检文件，格式化阶段完成，但该命令 **未通过质量门禁**。输出未提供本地 HEAD SHA，也没有本轮 Web 类型检查或浏览器结果。

PR #188 已提交最小修复候选：图层拖拽事件签名由 `ReactDragEvent<HTMLButtonElement>` 放宽为符合 TDesign `Button` 回调的 `ReactDragEvent<HTMLElement>`；四处 Select `onChange` 仅对 `typeof value === "string"` 的 ID 更新状态，拒绝对选项对象等使用 `String(value)`。保留既有图层顺序、Tag 绑定、工程页面选择和已发布页面切换逻辑。

**待复验（不代表通过）**：`pnpm run typecheck:web`、`vp check`（不带 `--fix`）、`pnpm run docs:check`；通过后继续 `pnpm run test:browser`、`pnpm run test:tags:browser`、`pnpm run test:interop`、`pnpm run test:versions:safety` 以及 PR #188 原有完整验收列表。需真实检查 React 图层拖拽排序、Tag 绑定/图层目标 Select 和已发布工程多页面切换；不得从类型通过推断交互已验证。PR 保持 Draft，未获完整 Windows 验收与合并授权。

## 2026-11-23 · PR #188 Vue Select 类型检查 7 错误与 E-110 修复候选

维护者 Windows 在 D5c0w PR #188 执行 `pnpm run typecheck:web`，React `tsc --build` 后进入 Vue `vue-tsc --build`，Vue 返回 **TS2322 × 6**（TDesign Select `@change` 值域不兼容，包含 `bigint`）及 **TS2339 × 1**（模板 `TAG_DATA_TYPE_LABELS[option.dataType]` 被检查为不存在的 Record `.value`），合计 **7 个错误**；`pnpm run typecheck:web` 失败并使 PowerShell 验收链停止。**本轮后续 `vp check`、`messages:check`、`docs:check`、`test:unit`、普通浏览器、Tag、互通、版本、安全、旧迁移、发布预检与多标签页均没有运行**，不得借用前一轮不同 HEAD 的结果。

本次已将 `apps/web-vue/src/runtime/PublishedRuntimePage.vue`、`apps/web-vue/src/studio/StudioPage.vue`、`apps/web-vue/src/studio/TagManager.vue` 共六个 `@change` 回调形参改为 `unknown` 并保持具体 ID/枚举的运行时收窄；Studio 标签下拉的内联 `:options` 移为脚本 `computed`。未改已发布页权限、Tag 持久化、图层拖拽或确认载入时 CAS。GitHub 静态检查已确认六处旧签名均已消失、模板仅绑定 `tagBindingOptions`；这是源码候选而非编译或浏览器通过的证据。详见 E-110。

**待在 PR 最新 HEAD Windows 复验**：先执行 `pnpm run typecheck:web`、不带 `--fix` 的 `vp check`、`pnpm run messages:check`、`pnpm run docs:check`；只有全部通过才继续 `pnpm run test:unit`、`pnpm run test:browser`、`pnpm run test:tags:browser`、`pnpm run test:interop`、`pnpm run test:versions`、`pnpm run test:versions:safety`、`pnpm run test:legacy:browser`、`pnpm run test:release:preflight:browser`、`pnpm run test:multitab`。需验证 Vue 已发布页面切换、跨页复制、Tag 绑定、图层目标与插入位置、Tag 数据类型的实际选项选择，保留类型与历史缺失占位保护。PR #188 保持 Draft，不合并。

## 2026-11-23 · PR #188 授权合并与 D5c0x Studio 控件视觉回归待验收

维护者提供 Windows 四项检查通过：`pnpm run typecheck:web`（React/Vue/草稿及 API Client）、`vp check`（448 个格式文件，291 个受检文件零告警/错误）、`messages:check`（318 文件）、`docs:check`（94 Markdown）。维护者同时明确「同意合并，继续」，PR #188 经 GitHub Squash Merge 至 `main@30d1133e711361640e9b86bd89664a19aee6c085`。**本轮未提供单元测试、普通/Tag/互通/历史版本/多标签浏览器专项的成功输出，也未提供本地 HEAD；不能把上述四项静态检查当作全量安全回归通过。**

新分支 `feat/d5c0x-studio-controls-polish` 针对截图红框做视觉收敛：两端 Tag 操作统一为 TDesign Text Button/28px 双列，图层行改 Text Button、搜索尺寸对齐；清理旧样式的按钮自动高度、原生输入边框及全局亮青焦点环；弱化侧栏和 Tag 边界。保持当前已有的左 252px/右 320px、SVG 16:9、Tag ID、CAS、删除保护等现有门禁。

**专项新增**：`scripts/test-studio-browser.mjs` 的 `--tags` 流程在真实 React/Vue Tag 面板展开后读取两组按钮实际 `getBoundingClientRect()` 和网格列数，要求各 2 个按钮、双列、可见、每组同高同宽；保留后续 Tag 新增/编辑/绑定删除保护/删除的原始业务断言。

**待维护者 Windows 实测（尚未通过）**：同一最新 HEAD 执行 `pnpm run typecheck:web`、`vp check`、`pnpm run messages:check`、`pnpm run docs:check`、`pnpm run test:browser`、`pnpm run test:tags:browser`；再运行 `pnpm run test:interop`、`pnpm run test:versions:safety` 与 `pnpm run test:multitab` 确保跨端/存储安全无意外回归。在 1440×900、1024×768 双版本检查图层选中/键盘焦点、Tag 条目编辑删除、表单提交/重置、长 ID 折行和两侧栏宽度。未获得最终验收结果前新 PR 保持 Draft、指派 `@adui-dev`，不合并。

## 2026-11-23 · PR #189 Tag 删除 Dialog 未挂载与 React 19 官方适配修复候选

维护者本轮 Windows 依次运行以下检查，**仅这些已获得成功证据**：`pnpm run typecheck:web` 成功；`vp check` **448 个格式文件/291 个受检文件零告警错误**；`messages:check` 318 文件；`docs:check` 94 Markdown；`test:browser` React/Vue 在 1440×900、1024×768 **四组各 33/33**。随后 `test:tags:browser` 失败：`clickTagRowActionInPage` 等待 TDesign Tag 删除确认 Dialog 超时。PowerShell 在失败时退出，因此 `test:interop`、`test:versions:safety`、`test:multitab` **未运行**。

已审查固定 `tdesign-react@1.18.6` 的官方 React 19 支持机制，发现生产入口缺少 `tdesign-react/es/_util/react-19-adapter` 副作用导入。其 `react-render.ts` 在 React 19 且未加载适配器时无法进行插件动态渲染，这可以解释 `DialogPlugin.confirm` 没有实际挂载，而非由视觉上按钮变小造成。已在 `apps/web-react/src/main.tsx` 按官方文档添加适配器；原 `test:tags:browser` 继续真实点击确认并新增取消不写入断言，Tag 绑定保护没有删除。详见 AI 错误复盘 E-112。

**修复候选尚未运行 Windows 验收**。待同一最新 HEAD 复验：`pnpm run typecheck:web`、`vp check`、`pnpm run messages:check`、`pnpm run docs:check`、`pnpm run test:browser`、`pnpm run test:tags:browser`；通过后继续 `pnpm run test:interop`、`pnpm run test:versions:safety`、`pnpm run test:multitab`。关注 React/Vue Tag 删除确认/取消、已绑定 Tag 拒绝、工程 JSON 往返，及 React 19 各插件式 Dialog（草稿覆盖和历史版本载入）的可见性与安全语义。新 PR 仍保持 Draft，未经维护者明确同意不合并。

## 2026-11-23 · PR #189 React 首次 Tag 导航失败及隔离网络候选（E-113）

维护者新一轮在 Windows 执行 `typecheck:web`、`vp check` **448/291 零错误警告**、`messages:check` **318 文件**与 `docs:check` **94 份**全部通过；`test:tags:browser` 在第一个 React 页面导航阶段失败，报 `React 页面导航失败：https://127.0.0.1:15173/?scada_interop_check=tag-management`，退出码非零。由于失败即中断，本轮尚未运行 `test:versions`、`test:versions:safety`、`test:interop`、`test:multitab` 和 `test:browser`。前一次通过的四视口 `test:browser` 结果不代表当前提交通过。不能把这次导航失败误记为仍发生在删除 Dialog 上。

已提交候选：`--tags` 在临时 Chromium 测试会话中使用 CDP 禁用**HTTP 缓存**，这是 E-106 已有浏览器缓存故障的受控隔离手段；同时为真实导航失败补充地址匹配、加载状态、白名单 Chromium 错误码和同源模块请求失败分类。保留既有导航次数及间隔、真实按钮点击、取消不写入、已绑定 Tag 删除拒绝、IndexedDB 与 HTTPS 约束。**本次故障尚无 Chromium 错误码，不能断言缓存是根因；新的 Windows 运行结果仍待提交。**

复验建议（在 PR 最新 HEAD 且隔离本机开发服务已启动的前提下）：

```powershell
git fetch origin
git switch feat/d5c0x-studio-controls-polish
git pull --ff-only
git rev-parse HEAD
node --check scripts/test-studio-browser.mjs
vp check
pnpm run test:tags:browser
```

只有 `test:tags:browser` 通过后，再运行 `pnpm run test:versions`、`pnpm run test:versions:safety`、`pnpm run test:interop`、`pnpm run test:multitab`、`pnpm run test:browser`。如果仍导航失败，请保留新输出的「地址匹配 / 文档状态 / Chromium导航错误 / 同源网络诊断」，不修改协议或跳过安全断言。PR 保持 Draft，未经维护者明确授权不合并。

## 2026-11-23 · PR #189 React Tag 确认删除断言与旧 Dialog 竞态（E-114）

维护者 Windows 在先前 E-113 导航诊断候选后，`node --check` 成功、`vp check` 448/291 零错误告警；真实 `test:tags:browser` 已执行到 React 最后「删除 Tag 后工程仍包含该定义」断言失败（退出码 1），不再是首次导航失败。新增/编辑、取消删除与已绑定 Tag 删除保护已跨过对应断言；**未证明最终删除成功或 Vue 端通过**。

代码检查发现：`clickTagRowActionInPage` 在多次 Dialog 之间选择全局首个 `.t-dialog` 确认/取消按钮；TDesign 1.18.6 Dialog 异步销毁存在退出动画，旧弹窗可能残留。候选修复仅记录点击前旧 Dialog，限定新建弹窗按钮，再等待实际「项目 Tag 已删除，可撤销」业务提示后导出 JSON；不放松取消/绑定拒绝/最终定义消失的安全断言，也不变更 UI、Core 和工业只读边界。**当前尚无本机 Chromium DOM 证据断定旧按钮就是实际根因。**

候选改动仅完成 GitHub 源码静态复核及独立 Node 22 选择器烟雾验证 **2/2**，**Windows 最新 HEAD 尚未验收**。请在本机开发服务启动后依次执行：

```powershell
git fetch origin
git switch feat/d5c0x-studio-controls-polish
git pull --ff-only
git rev-parse HEAD
node --check scripts/test-studio-browser.mjs
pnpm run typecheck:web
vp check
pnpm run messages:check
pnpm run docs:check
pnpm run test:tags:browser
```

只有 Tag 浏览器专项在 React/Vue 两端完全通过后，继续 `pnpm run test:versions`、`pnpm run test:versions:safety`、`pnpm run test:interop`、`pnpm run test:multitab`、`pnpm run test:browser`。若再次失败，保留实际错误和本轮业务提示结果，不擅自判定 Core 错误或降低测试约束。PR #189 保持 Draft、指派 `@adui-dev`，未经维护者明确授权不合并。

## 2026-11-23 · D5c0y PR #189 合并后本地历史/多标签页回归阻塞（E-115 / E-116）

维护者 Windows 对 PR #189 合并后的源码回归：`test:versions` 与 `test:versions:safety` 均在本地版本 #1 确认载入后未出现预期提示而失败；`test:multitab` 已通过 React BroadcastChannel 通知与停写保护、无广播 IndexedDB 旧修订拒绝，随后文件草稿 Popup 关闭超时；`test:interop` 完整 React/Vue JSON 往返及非法导入保护通过；`test:browser` React/Vue × 1440×900、1024×768 均 33/33 通过。日志未打印当前本地 HEAD，因此只将上述结果归于维护者反馈的回归轮次。

按固定 `tdesign-react@1.18.6`、`tdesign-vue-next@1.20.11` 源码复核：历史版本与草稿辅助函数使用全局 Dialog 首按钮，可能点击仍在退出动画的旧节点；草稿 Popup 的收尾通过再次点击触发器切换开关，可能在已关闭但动画未结束时重新打开。**属于与源码吻合的候选原因，尚无真实浏览器 DOM 快照最终确认。**

D5c0y 仅修改 `scripts/test-studio-browser.mjs`：两类确认均快照旧 Dialog，只能点击本次新 Dialog；文件草稿 Popup 改为文档外部 `mousedown` 幂等关闭，正常流程继续严格检查面板消失。不改等待时长、真实业务按钮、CAS、删除/恢复、IndexedDB 版本水位、旧版迁移、Schema、OIDC 或工业只读边界。

在最新 Draft PR HEAD、隔离浏览器环境和本地开发服务已正常启动时，依次运行：

```powershell
git fetch origin
git switch fix/d5c0y-studio-popup-browser-regression
git pull --ff-only
git rev-parse HEAD
node --check scripts/test-studio-browser.mjs
if ($LASTEXITCODE -ne 0) { throw "浏览器脚本语法检查失败" }
vp check
if ($LASTEXITCODE -ne 0) { throw "Vite+ 检查失败" }
pnpm run messages:check
if ($LASTEXITCODE -ne 0) { throw "文案检查失败" }
pnpm run docs:check
if ($LASTEXITCODE -ne 0) { throw "文档检查失败" }
pnpm run test:versions
if ($LASTEXITCODE -ne 0) { throw "历史版本测试失败" }
pnpm run test:versions:safety
if ($LASTEXITCODE -ne 0) { throw "历史版本安全测试失败" }
pnpm run test:multitab
if ($LASTEXITCODE -ne 0) { throw "多标签页测试失败" }
pnpm run test:legacy:browser
if ($LASTEXITCODE -ne 0) { throw "旧草稿迁移测试失败" }
pnpm run test:browser
if ($LASTEXITCODE -ne 0) { throw "普通 Studio 测试失败" }
```

其中 `test:interop` 与 `test:tags:browser` 已在 PR #189 前后运行过，最新 HEAD 如有后续相关变更仍需重跑；本次候选尚未在维护者 Windows 运行。只有真实 React/Vue 全阶段退出码 0 才能关闭 E-115 / E-116。PR 默认 Draft，须验收后由 `@adui-dev` 明确授权合并。

## 2026-11-23 · PR #190 已验收合并；D5c0z Tag 窄屏与键盘回归候选

维护者本轮 Windows 执行 `node --check`、`vp check`（448 格式/291 受检零错误警告）、`messages:check`（318 文件）、`docs:check`（94 文档），`test:versions`、`test:versions:safety` React/Vue 均通过；`test:multitab` React/Vue 广播停写、无广播 CAS、墓碑重建、模拟故障恢复各四阶段全部通过；`test:legacy:browser` 两端各三条迁移路径通过；普通 Studio 双端 × 两分辨率共 **132/132** 通过。此前 `test:interop` 和 `test:tags:browser` 已在相应主线候选通过。上述日志没有附上本地 HEAD，本轮不据此声称完整 `ready` 或工业安全实测完成。PR #190 经授权 Squash 合并为 `main@493a793614dbbe21c7d97a3c6400442de9d88bff`，Assignee `@adui-dev` 已核对，E-115/E-116 对应阻塞解除。

下一候选 D5c0z 仅扩充已有 `test:tags:browser`：将隔离浏览器改为 1024×768，临时向渲染层注入最大长度 128 的无断点 Tag ID 检查真实 CSS 折行、行容器及按钮不溢出，`finally` 还原原值且不产生输入事件；使用 CDP `Input.dispatchKeyEvent` 发送真实 Tab，检查 TDesign 「编辑→删除」顺序、`:focus-visible` 与按钮仍在视口内，再恢复 1440×900 并运行原有新增、编辑、取消、绑定拒绝、正常删除及 JSON 往返断言。React/Vue 产品源码、工程模型、存储、权限及工业网关都不修改。**新浏览器用例和最新 PR HEAD 尚未在 Windows 运行，不能提前宣称通过。**

## 2026-11-23 · PR #191 Windows 验收与 D5c1 统一 UI/UX 门禁

PR #191 实际 HEAD `031f496d68782bbd0beacea87cca171d588dbe9b`：维护者 Windows `node --check`、`vp check`（448 文件格式、291 受检零警告错误）、`messages:check`（318 文件）、`docs:check`（94 Markdown）通过；`test:tags:browser` React/Vue 长 ID 窄屏换行、Tab 焦点、Tag CRUD 与 JSON 往返均通过；普通 `test:browser` 双端四视口 132/132 通过；`test:interop` 完整 React→Vue→React→Vue 与双端非法 JSON 保护通过。经维护者明确授权，PR #191 Squash 合并至 `main@66c14fd067dea7c20cf69a085ab004a83d307081`，并完成 GitHub 主线 SHA 核对。以上**不**代表新 D5c1 UI 已经验收。

D5c1 新增 `pnpm run test:ui:browser`，在隔离 Chrome/Edge 依次检验 React/Vue × 1440×900/1024×768 × 三页面，共 12 场景：真正的按钮导航/当前页语义、84px 左导航、非现场控制说明、整页无横向溢出、阅读顺序、发布未读取时绝不出现快照、Studio 深浅面板与可读对比度。该入口只读页面 DOM，不修改登录会话、工程、IndexedDB、Tag 或服务端快照。

**唯一最终验收命令**（所有 UI 与测试调整完成后再执行，不拆成多轮）：

```powershell
git fetch origin
git switch feat/d5c1-full-ui-ux-rebuild
git pull --ff-only
git rev-parse HEAD
node --check scripts/test-studio-browser.mjs
if ($LASTEXITCODE -ne 0) { throw "浏览器脚本语法检查失败" }
pnpm run ready
if ($LASTEXITCODE -ne 0) { throw "完整就绪链路失败" }
$env:SCADA_UI_SCREENSHOTS = "1"
pnpm run test:ui:browser
if ($LASTEXITCODE -ne 0) { throw "三页面 UI/UX 验收失败" }
pnpm run test:browser
if ($LASTEXITCODE -ne 0) { throw "Studio 四视口验收失败" }
pnpm run test:tags:browser
if ($LASTEXITCODE -ne 0) { throw "Tag 管理回归失败" }
pnpm run test:interop
if ($LASTEXITCODE -ne 0) { throw "双框架互通验收失败" }
pnpm run test:versions
if ($LASTEXITCODE -ne 0) { throw "本地版本历史验收失败" }
pnpm run test:versions:safety
if ($LASTEXITCODE -ne 0) { throw "本地版本安全验收失败" }
pnpm run test:multitab
if ($LASTEXITCODE -ne 0) { throw "多标签页安全验收失败" }
pnpm run test:legacy:browser
if ($LASTEXITCODE -ne 0) { throw "旧工程迁移验收失败" }
```

由于协作容器无法访问仓库完整工作区和已有 React/Vue 依赖安装，以上全量质量链及 Windows Chromium **截至本记录均未执行**。不把新主题的静态断言、CSS 差异检查或以往旧设计截图当作真实构建通过；如有编译或可访问性失败，应留在本 PR 内一次修正，不能降低业务、质量或授权断言来掩盖。

## 2026-11-24 · PR #192 FUXA 参考下的 Tag 独立编辑器（待最终统一验收）

用户提供实际截图，证明旧 320px 属性栏将 Tag 目录、说明、操作按钮和五字段表单堆在同一纵向滚动区域，存在明显的阅读与操作层级问题；并指定 FUXA 为竞品参考。根据其公开的 Editor、Connections 和布局文档，仅借鉴任务隔离方式，不复制其源代码，也不引入真实设备连接。

React/Vue 已同步重写 TagManager 为轻量搜索目录与独立 TDesign Dialog 编辑器，表单按双列布局、字段旁错误与底部主次操作组织，编辑时保持稳定 Tag ID 禁用。共享 Studio CSS 移除旧常驻表单与宽行级按钮样式，沿用原共享 Core 的新增/更新/绑定删除保护/JSON/CAS。浏览器 --tags 专项同步检查列表搜索、对话框宽度与双列、字段旁错误、ID 锁定、窄屏、真实 Tab 和已有全部业务断言。

这只是远端提交与固定版本 TDesign API 的静态核对；新变更尚未实际运行 Windows vp check、ready 或 Chrome 视觉回归。遵从用户要求，不分批请求验收，继续在唯一 PR #192 内完成设计与测试调整，最终一次集中验证。

## 2026-11-24 · PR #192 新增 Figma 画板思路与 1920×1080 默认页面

维护者明确补充：竞品可同时参考 Figma，不应只研究 SCADA；新 Studio 画板默认 **1920×1080**。按共享 Core 方案实现 `STUDIO_DEFAULT_PAGE_SIZE` 和 `waterTreatmentStudioDocument`：把原本 880×460 的演示布局等比例放大且居中，仅改变 React/Vue 新进 Studio 的默认页面，**不重写**原 880×460 只读水处理演示、不改变已有工程尺寸或 `createPage` 继承当前页面尺寸的业务规则。浏览器窗口仍通过 SVG viewBox 按需适应，不设置固定 DOM 1920px。

增加 `packages/core/test/studio-default-document.test.ts` 三组预防性断言、`test:ui:browser` 对双端 × 1440×900/1024×768 的默认画板实际宽高断言，并在双端界面显示 `px` 单位。合入与此前 FUXA 任务型 Tag 面板修复同一个 PR #192，仍保持 Draft。**本次仅远端代码/静态结构核对，尚未获得 Windows `ready`、真实浏览器与截图的最终验收**；没有另开 PR、没有要求阶段性验收。

## 2026-11-24 · PR #192 Figma UI3 参考后的统一验收扩展（尚未执行）

本轮在 FUXA/Tag 改版的基础上，对照维护者提供的 Figma 首页和编辑器截图，调整了四个工作模式：新增**真实入口**的首页，左导航宽度非编辑 184px、编辑 52px；Studio 页面列表移至左 236px 图层区，右 288px 属性面板；中性灰画布、白色画板、底部图元工具组与 48px 适应留白。新增 Core/Runtime 的轻量 SVG 外观可选参数，确保仅 Studio 浅色预览而真实运行默认仍深色。两个框架使用相同的共享核心画板/渲染契约。

本批测试源代码已同步：`test:ui:browser` 新增首页并更新导航宽度，场景矩阵从 12 增至 **16**；普通 Studio 浏览器检查真实左页面条、底部工具岛与 SVG 白色画板以及 236/288 面板；Core `studio-viewport-rect.test.ts` 覆盖只读缩放留白；SVG Core/Runtime 单测验证 light/dark 严格隔离；SSE/TCP 浏览器测试改为从新首页实际导航到运行监控，并继续要求有效真实数据及连接回收。

**全部尚未在实际 Windows 环境运行；请在 #192 其余 UI 收敛完成后一次性执行原统一验收链并审阅 `SCADA_UI_SCREENSHOTS=1` 产生的 16 张截图。** 不应将静态检查写成实际通过，也不得为使浏览器测试变绿而删除工业安全或数据保真断言。

### D5c1 · Figma 工具模式与不遮挡画布补充验收（PR #192 Draft）

- Core 适应留白的像素变量与世界坐标变量分离；原视区单测仍需执行。
- 双端 Studio 普通浏览器四视口新增：顶部视图栏及底部工具栏不覆盖 SVG、默认选择模式、抓手禁止图元指针编辑、恢复选择可交互、缩放入口归位底部工具栏。
- 抓手放大后平移、图元上拖动不改变几何、添加后恢复选择以及界面截图由最终实机复验确认。当前未运行全量 Windows 门禁或 Chromium，不得标记通过。

### D5c1 · 维护者重新设计授权后的布局验收变更

旧固定宽度及 Studio 纵向全局轨道验收被替换为：顶部横向工作空间切换、可调整左右面板宽度、画布占据剩余空间、折叠后准确扩展、缩放位于视图栏、真实工程入口及安全说明。保留既有工程数据、Tag、草稿、权限、运行时及图元业务回归，不因视觉变化放宽安全断言。待最终实机验证。

### D5c1 · 操作工作区与精密画布候选验证

新增定位旋转图元及最大倍率限制单测；真实浏览器验证选择手柄适应与放大后的 CSS 像素尺寸、主选图元定位、实际缩放显示及画布 V/H 工具模式切换。运行和发布工作区改为顶部导航与独立画面/诊断面板，继续执行原 SSE、断连恢复、只读预览与权限检查。未执行的实机验证不得记为通过。

共享视区数学候选 Blob `2f387e1bc7e50b26b83c9cc7a5c58c75d79e1d11` 在协作容器中重建并核对 Git Blob 哈希一致，Node.js 22.16.0 TypeScript strip-types 独立测试 10/10 通过（含边界、旋转定位、四角度与两视区手柄数学）；非仓库 Vitest、非双框架构建。新增真实浏览器分隔条方向键及宽度恢复断言；完整 pnpm/Vite+ 工程与真实浏览器尚未运行。

### D5c1 · React Tag 表单 JSX 格式化阻塞 E-120

维护者在 HEAD `eadc44fdc8b76e41fe16e37068dc9fcb4679c65b` 实测 `vp check --fix` 因 TagManager.tsx 条件表达式缺少闭合花括号中止。最小修复将第 297 行 `)` 改为 `)}`；原始局部 TSX 片段经 TypeScript 5.8.3 解析 5 条错误，修正后 0 条，未运行完整文件、仓库格式化、类型检查及 Chromium。保留原业务和安全断言；PR #192 继续 Draft，完整验收待复验。

### D5c1 · 浏览器脚本 Lint 警告 E-121

维护者报告 E-120 修复后 `vp check --fix` 格式化完成，292 个受检文件零错误、3 条警告。候选修复仅修改 `scripts/test-studio-browser.mjs` 中未使用参数、百分比后缀判断、原生 setter 调用，沿用 E-070 的 `Reflect.set` 方案。实际修改后的局部函数独立 JavaScript 模拟通过，未执行完整 Vite+ 与 Chromium，PR #192 保持 Draft。

### D5c1 · Pixso 参考视觉调整

维护者已提供上一候选的 Windows 格式、Lint、前端类型和文档检查通过日志；本次新候选改为共享真实工作台目录、搜索、SVG 缩略图、工程卡片网格与 Studio 工具图标，并新增工作台搜索、空态、恢复和实际 SVG 图片加载断言。此前的检查不能证明新提交通过。当前协作环境实测 GitHub 域名无法解析，未能拉取完整工作树；未执行新候选的 Vite+、完整 ready、Chromium 或截图审阅，仍需 Windows 统一验收。

### D5c1 · 工程工作台与总览候选验证范围

在 GitHub HEAD `96dafd4b6463d286569748ad1b4f5557c18656aa` 核对了新增工程、真实草稿接口、双端图元库及静态总览。新增两个浏览器辅助函数经 V8 语法解析通过；完整 3026 行浏览器脚本主体在仅移除静态 import、替换 import.meta.url 后也经 V8 语法解析通过，未执行脚本。新测试候选覆盖空白工程 Schema、指标卡质量占位、真实浏览器新建/添加图元/保存/重新打开；尚未执行这些仓库测试。当前环境实际尝试 GitHub Git 拉取因域名解析失败；完整 pnpm/Vite+、双端 Chromium 及截图未验证。维护者无需进行分批验收，最终按统一质量门禁执行。

### D5c1 · V7 明暗双主题

维护者提供 Windows vp check（448 格式文件、293 受检文件零警告错误）、typecheck:web 和 docs:check（94 份）通过日志，未给本地 SHA，不绑定为本轮新提交通过。真实截图显示紫色按钮正文对比度不足；源码确认 TDesign anti 前景被映射为深色正文。候选恢复 V7 科技蓝、独立实色按钮白字及状态按钮色，新增深色语义覆盖、双端主题切换、偏好持久化、原版透明标识及中性弱按钮。

本轮实测：品牌包 mark-primary.svg 的 Git Blob 为 3d55e6c9e9f7ac5f54804b33585a5e860fee470d，mark-dark.svg 为 4938c0a49a0d9b26100035fc13d386be6ace52d7，远程双端文件均逐一匹配。37 个深色覆盖变量均有基础定义，Runtime/Studio 使用的 adui 变量均已定义。按 WCAG 相对亮度计算，浅色/深色正文对比度分别为 12.14/12.91，主按钮均为 5.13，选中项为 5.80/5.61，三种状态文本均不低于 4.84。浏览器脚本主体经 V8 语法解析，未执行脚本。新增双框架 × 双分辨率 × 双主题 × 四工作区共 32 场景和刷新恢复断言，仍需 Windows 实际执行。

### D5c1 · 图标、深色提示与适应画板

本轮根据真实截图修改现有 PR #192。源码确认 Catalog 固定版本为 tdesign-icons-react 0.6.11、tdesign-icons-vue-next 0.4.11；官方图标仓库存在所选 SVG 名称，固定版本包的 TypeScript 导出仍需本机类型检查确认。双端应用首页无手写 SVG 图标，Studio 保留实际工业 SVG。适应画板共享边距改为 8 CSS px，并新增共享视区单测和真实 DOM 图标、限制轴间距及提示栏对比度断言。当前环境 npm 域名解析失败，未执行 Vite+、Vitest 或 Chromium；最终 Windows 验收待执行。

### D5c1 · 工作区底部网格连续性

维护者截图澄清：问题为网格没有覆盖工具带周围，而非画板尺寸。已提交双端工具带网格、共享相位计算及原 48px 适应边距恢复。新增核心相位断言及 DOM 覆盖范围、缩放对齐、显隐同步断言，保留原不遮挡、画板尺寸及编辑交互验证。未实际执行 Windows Vitest、Vite+、Chromium 或截图检查，不能认定实机通过。

### D5c1 · 工作区视觉连续性

维护者截图指出底部双渲染层与左上标题区域视觉割裂。本轮删除独立工具带、双端 CSS 补画逻辑及仅供其使用的 Core 相位函数，改为单一 SVG 网格和浮动工具栏。新增实际 DOM 边界、唯一网格、标题基线、默认画板无遮挡及缩放/网格开关断言；保留既有工程尺寸及图元、面板交互检查。远程提交已写入原 PR #192；完整 Vite+、真实浏览器与截图尚未执行，不能以源码核对替代。

### D5c1 · 图标文案对齐与主题开关

维护者截图显示工具按钮内图标、文案未垂直居中，并要求主题使用 Switch。已核对 Catalog 固定版本 React/Vue Next Switch 的 value、label、change 及根元素源码，候选统一内容层和开关受控状态，浏览器断言改为 aria-checked、实际 checked class、刷新恢复，并检查导航和底部按钮图标/文案与按钮中线误差不超过 1 CSS px。完整类型检查、Vite+ 与真实 Chromium 尚未执行。

### D5c1 · TDesign 官网式主题过渡

已查阅 Tencent/tdesign 的 packages/site-components/src/components/td-theme-tabs/index.ts 与 style.less：官网使用双图标、滑动选中块及 document.startViewTransition，不另加圆形扩散。本候选保留真实 TDesign Switch 并共享原生过渡与减少动效降级路径。补充源码断言及浏览器双图标、真实开关状态、过渡完成后的主题和刷新检查；实际浏览器、类型及格式检查待执行。

### D5c1 · 官网斜切主题动画与深色画板

维护者上传暗色画板仍白色截图及官网主题录屏。附件在当前环境仅为一帧 PNG，无法逐帧复验；进一步查阅官网 td-theme-tabs 及 animation.less，确认真实动效为 8 度斜切遮罩、1 秒双向扫屏，并非默认交叉淡入淡出。已提交共享 CSS，新增 studio-dark 预览及双端主题传递，替换旧白色画板断言，补充内嵌 SVG 背景、金属设备、指标卡、数据质量及原运行渲染兼容性测试。尚未执行 Vite+、Vitest、Chromium 或实际录屏对比。

### D5c1 · 图层搜索清空入口

维护者标出独立清除搜索按钮。核对现有双端 Input 及固定版本官方清空实现后，改用 clearable，删除独立按钮及未使用 CloseIcon，定位按钮独占一行；补充双端源码契约断言。尚未执行 Vite+、类型检查或真实浏览器清空回归。

### D5c1 · 工程重命名与视图按钮

新增工程可选名称、撤销重做、JSON/快照摘要和草稿目录展示，保留无名称文档的原结构及工程身份。补充 Core 名称校验、编辑历史、快照摘要及真实浏览器重命名保存重开、按钮等高断言。源码已提交候选，未执行完整 Vite+、Vitest、Chromium，待实机复验。旧版严格 Schema 读取器不接受新增字段，命名文档须与本次更新的 Core/服务端配套使用。

### D5c1 · 双端图标统一

基于两套固定版本官方图标源码核对通用图标名称。替换字符式缩放、展开、拖拽与微调，视图设置及定位采用 TDesign 图标；三个工业设备图标采用共享本地矢量资源。浏览器候选继续验证底部六项操作的实际图标、图标与文字对齐、共享工业资源尺寸、视图按钮等高及可访问名称，并补充微调与拖拽图标断言。完整 Vite+、类型检查、真实 Chromium 与视觉验收尚未执行。

### D5c1 · 顶部菜单裁剪回归

维护者报告顶部五个菜单点击无效果。源码确认工具栏使用 overflow-x:auto 与 overflow-y:hidden，而五个 Popup 挂载在其内部；改为 flex-wrap:wrap 与 overflow:visible。浏览器候选增加五个弹层实际命中检查，避免仅以 getClientRects 判定可见；保留原业务回归和外部关闭断言。工程管理自身授权拒绝时继续清空授权缓存和 CAS，仅保留已清空的目录组件以展示错误。完整 Windows Vite+ 与真实双端浏览器仍待验证。

### D5c1 · 双框架 Router 候选

已核对 React Router 7.18.5 / Vue Router 4.6.5 固定版本官方包 peer 声明。候选新增四个真实工作区路由、工程 ID 路径、本地工程解析、路由离开与刷新保护及共享路由单测，浏览器断言同步检查实际 Hash 地址、取消离开、前进后退和刷新草稿。当前 npm 无法连接且缺少 pnpm 12.18.0，锁文件未生成，冻结安装、Vite+、类型检查、构建、真实 Chromium 与 Tauri 均待验收。禁止把候选源码提交描述为已通过。

### D5c1 · 单层浮层视觉回归

维护者截图显示 Popup 内重复背景、圆角、描边和阴影，导入 JSON 还存在额外带边框包裹层。候选移除重复外观，文件五项改为统一文本按钮，复杂面板使用轻量分隔线。已核对两套固定版本官方 Button 的 theme / variant / size 与 Popup 的 content 容器；保留真实文件选择、禁用及危险确认。浏览器新增计算样式断言（透明内容、无内边框、无内阴影、等高文本按钮），原五项实际命中与关闭断言保留。完整 Vite+、类型和真实 Chromium 尚未执行。

### D5c1 · 首轮集中验收与 E-123 / E-124 修复

维护者在 Windows HEAD `6c756a48cd0a268e545f3282438e8f0cc5cfba12` 完成 pnpm 12.18.0 安装、冻结安装、两份浏览器脚本语法及 13 清单 / 54 Catalog 检查。本地 pnpm-lock.yaml 有修改、尚未同步到远端。完整 ready 因旧 Studio CSS 路径 ENOENT 中止；UI 浏览器通过 React 1440×900 浅色工作台，随后运行监控导航对比度不足而中止。候选修复共享样式检查、统一选中色并增加计算样式诊断，保持 4.5:1 门槛。完整配置、Vite+、类型、构建及真实浏览器复验待执行，不继承先前 HEAD 的验证结果。

### D5c1 · E-125 文件菜单尺寸复验候选

维护者在 Windows HEAD `3729db9a4966bfc07216a5d2f3ed65516b85fe84` 普通 Studio 四视口均为 77/78（308/312），唯一失败为文件草稿五项文本菜单联合断言。已核对官方 Button 类名，候选将共享菜单样式集中为 28px 边框盒等高、左对齐且无尺寸过渡，Upload 触发容器满宽；新增分项计算样式诊断，保留单层浮层与五项按钮及原功能断言。真实浏览器待复验，不将源码检查作为通过证据。

### D5c1 · E-125 对齐计算值误判修正

维护者在 Windows HEAD `66ed77bf29063b4364560546f9ea36d3a1db78dd` 验证 Vite+ 456/298 零警告错误、文档 95 份通过，普通 Studio 四视口仍为 308/312。逐项诊断确认全部 20 个按钮的单层、数量、文本变体和 28px 尺寸均符合预期，唯一失败属性为计算值 flow-start，而原断言仅允许 flex-start。候选只修改测试：兼容起始对齐的计算值并使用 DOM Range 测量真实文本左侧位置，保留精确 28px、按钮数及单层断言。待最新 HEAD 的真实四视口复验；未修改正式 UI、依赖或锁文件。

### D5c1 · E-125 关闭与 E-126 Tag 弹窗候选

维护者 Windows HEAD `c31c86ef1bf25e51987251fe277bade1de38c027`：脚本语法、Vite+ 456/298 零警告错误、95 Markdown、普通 Studio 四视口 312/312 均通过，E-125 关闭。随后 React Tag 专项弹窗宽度不足而中止。核对固定版本官方 Dialog 宽度转换和缩放入场动画后，候选仅修改测量时机，等待实际稳定边界并保留 600px、双列、五字段及全部业务门槛，失败输出计算尺寸及动画诊断。真实 Tag React/Vue 复验尚未执行，不能宣布 E-126 关闭。

### D5c1 · E-126 React 通过与 E-127 Vue Tag 初始挂载候选

维护者 Windows HEAD `bd9e699d95890a5a06ec0d10d4ccc5e09e476ab6`：脚本语法、Vite+ 456/298 零警告错误、95 Markdown、React Tag 专项通过；Vue 首次紧凑目录断言仅 noSidebarForm 失败，后续八项未运行。候选依据固定版 TDesign Vue Next 1.20.11 Dialog 源码显式指定 attach=body、lazy，保留 destroyOnClose；测试仍要求无侧栏表单，成功保存后等表单实际销毁，再次编辑时复核独立弹窗与稳定宽度。最新候选尚未实测，不改变 Tag 数据、依赖或安全门槛。普通 Studio 312/312 是此前 HEAD 的已完成验收证据，不重复运行未受影响的普通场景。

### D5c1 · 七项功能回归通过与 E-128 SSE 协议阻塞

维护者在 Windows HEAD `a5ff6a855e79d8b6d8a4306545c138ec752f96b8` 实测脚本语法、Vite+ 456/298 零警告错误、95 份 Markdown、双端 Tag 全流程、双框架 JSON 互通、历史版本及安全、多标签页各四阶段、历史迁移各三路径、发布预检双端全部通过。E-126/E-127 原验收阻塞已解除。 普通 SSE 首页预检仍使用 HTTP，但实际 Vite+ 为 HTTPS；候选复用已有安全回环地址解析、严格 TLS 预检、真实 Hash 路由检查，并补充本机双段 TLS SSE 故障代理，明文 Docker 路径不变。原下行阻断、Tag 过期、重连及资源回收门槛不变；HTTPS 代理仅用于隔离浏览器模拟验收，不作 OIDC 或工业生产测试。最新代理单测、Vite+、文档及两项 SSE 浏览器尚未实测。

### D5c1 · 最终分层验收完成（PR #192）

维护者 Windows 最终日志：两份 SSE 脚本语法检查、Vite+（456 格式文件、298 受检零警告错误）、95 Markdown、协议配置 6/6、代理单测 5/5 均通过；React/Vue HTTPS 15173/15174 的普通 SSE 心跳、Tag 过期、静默重连、资源清理及真实下行阻断、STALE、主动重连、连接回收均通过，九项功能专项累计完成。最终日志未单独打印本地 SHA；GitHub 核对候选 HEAD ae249f55d372fc3babb2aec8011fdca45c62f99e 相对 85f30ff7 仅有条件语句格式化，无语义改动。维护者明确同意合并。 此前分层日志已记录 900/900 单测、63/63 HTTP E2E、32/32 UI 场景及 312/312 Studio 断言；七项专项在 a5ff6a85 完成。以上为多次提交的累计验收，不宣称最终 HEAD 单次完整 ready 已重新执行。E-123 至 E-128 的对应回归阻塞已解除。此记录仅补充文档，不改源码；不代表生产安全认证、真实设备协议或生产发布验收。

### D5c2 · FR-012 历史趋势共享 Core 候选

新增 8 项定向用例定义，覆盖 Tag 隔离、左闭右开区间、四种质量、原值/源时间保留、重复及跳号序列、同毫秒顺序、无数据/超点数、查询参数、非规范 UTC 时间及非法标量/质量。Windows 待运行 `vp test run packages/core/test/tag-history.test.ts packages/core/test/tag-store.test.ts`、`vp check`、`pnpm run messages:check`、`pnpm run docs:check`。仅验证本地纯数据契约，不宣称已实现数据库归档、历史完整性、可信来源或趋势 UI。

### D5c2 · Windows 定向验收完成（PR #193）

维护者 Windows 实测 D5c2 定向验收通过：Vite+ 458 个格式文件、300 个受检文件零警告错误，历史查询 8/8、TagStore 6/6，合计 14/14；中文文案 327 文件、Markdown 95 份均通过。最终日志未打印本地 HEAD；GitHub 候选 b51b8e9e6ce40a8a886c261d011ff186cf1c9c4e 相对初始候选 7f6bbe1d 仅测试排版变化。维护者明确同意合并。仅证明定向本地契约及既有 TagStore 回归，不代表全量 ready、持久化历史或现场工业验收。

### D5c3 · FR-012 有界历史缓冲区候选

新增 11 项定向测试定义，覆盖非法容量、跨 Tag 总容量、整批拒绝、质量保留及派生质量拒绝、全部记录校验、引用隔离、显式清理、迟到保护、空记录与实例隔离、稀疏数组拒绝和源时间长度上限。原历史查询 8 项与 TagStore 6 项继续回归；目标三份测试共 25 项。Windows 待执行 `vp test run packages/core/test/tag-history-buffer.test.ts packages/core/test/tag-history.test.ts packages/core/test/tag-store.test.ts`、`vp check`、`pnpm run messages:check`、`pnpm run docs:check`。不宣称完整 ready 或工业历史归档验收。

### D5c3 · E-129 稀疏数组构造 Lint 警告

维护者 Windows `vp check --fix` 报 301 文件零错误、1 项 no-new-array 警告。候选仅调整稀疏数组测试构造，使用字面量后扩展 length，并断言真实空位存在；保留整批拒绝与已有记录不变断言，不修改正式历史缓冲区实现。仍需 Windows `vp check` 零警告、三份定向测试 25 项、中文文案与文档检查。

### D5c3 · Windows 定向验收完成（PR #194）

维护者 Windows 实测：Vite+ 459 文件格式正确、301 个受检文件零警告和错误；历史缓冲区 11/11、历史查询 8/8、TagStore 6/6，共 25/25；中文文案 328 文件及 Markdown 95 份全部通过。日志未独立打印本地 SHA；GitHub 最终候选 54b116e64a96acad12d0af75bbe9c23898c9b4f7 相对 069c63b9 仅三份 TypeScript 文件格式化，无业务或测试语义变化。维护者明确授权合并。 E-129 关闭。本轮证明本地缓冲与查询契约回归，不代表持久化归档、生产采集或最终全量 ready。

### D5c4 · FR-012 历史采样策略候选

新增 13 项定向用例定义，覆盖首次、周期边界、变化累积和双向阈值、周期重计、四种质量、数值可用性、非数值及非 GOOD、不启用阈值、两类写入失败基线保护、跳过后的时间顺序、输入校验、策略复制及实例隔离。既有 25 项历史缓冲、历史查询及 TagStore 继续回归，目标四份测试共 38 项。Windows 待执行 `vp test run packages/core/test/tag-history-sampler.test.ts packages/core/test/tag-history-buffer.test.ts packages/core/test/tag-history.test.ts packages/core/test/tag-store.test.ts`、`vp check`、`pnpm run messages:check`、`pnpm run docs:check`；完整 ready 独立待执行。本批不代表生产历史、来源认证或数据库归档验收。

协作容器 Node.js 22.16.0 使用独立 node:test 驱动运行 13 个对应采样场景，13/13 通过、0 失败、0 跳过；受测 tag-history.ts 与 tag-store.ts 的 Git Blob SHA 分别为 372572d59850f021e5b732ade763bef9b9566c2b 和 78e22557523275fecb9e6172cc6b02230c60c58b，均与远端候选一致。GitHub 域名在容器无法解析，未直接克隆完整仓库；独立 Node 测试不等同正式 Vitest、Vite+、全量 ready 或真实工业归档验收。

### D5c4 · Windows 定向验收完成（PR #195）

维护者 Windows 实测 D5c4：Vite+ 460 文件格式正确、302 个受检文件零警告和错误；采样策略 13/13、历史缓冲区 11/11、历史查询 8/8、TagStore 6/6，共 38/38；中文文案 329 文件、Markdown 95 份全部通过。日志未独立打印本地 SHA；GitHub 最终候选 27786fc8ec54fd7fc43ca19863158840520c6f1c 相对 62f59651 仅测试格式化。维护者明确授权合并。定向测试不代表完整 ready、生产采集、持久化归档或现场工业安全验收。

### D5c5 · FR-012 本地归档批次候选

新增 8 项定向测试定义，覆盖空批次及上限、跨 Tag 入缓冲顺序与质量保留、不可变性、同批次重试、追加及迟到记录保护、跨实例/伪造/重复确认拒绝、待确认清理保护、确认释放容量后采样器重试。原四份 38 项测试继续回归，目标五份测试共 46 项。Windows 待执行 `vp test run packages/core/test/tag-history-archive.test.ts packages/core/test/tag-history-sampler.test.ts packages/core/test/tag-history-buffer.test.ts packages/core/test/tag-history.test.ts packages/core/test/tag-store.test.ts`、`vp check`、`pnpm run messages:check`、`pnpm run docs:check`。完整 ready 待运行，不宣称真实归档、数据库事务或持久化幂等验收。

协作容器 Node.js 22.16.0 独立 node:test 验证：新增归档对应 8 项及既有采样对应 13 项，共 21/21 通过、0 失败、0 跳过。受测 tag-history.ts、tag-store.ts 的 Git Blob SHA 分别为 28a2cc4e90135ebdf658ed9ff67ed701dd77632b、78e22557523275fecb9e6172cc6b02230c60c58b，与远端完全一致。首次仅 strip-types 参数不能处理已存在的 TypeScript 参数属性，未执行用例；切换 Node 支持的 experimental-transform-types 后实际通过。容器 GitHub 域名解析失败、无 Vite+，独立原生断言测试不等同仓库 Vitest 或完整 ready。

### D5c5 · E-130 不可变性测试 Lint 候选修复

维护者 Windows Vite+ 461 文件格式正确、303 个受检文件零错误、1 项 require-to-throw-message 警告。仅改归档不可变性测试为 Reflect.set 返回 false 的显式拒绝断言，保留三层冻结及原值不变验证；Node.js 22.16.0 独立冻结对象实验通过，未执行正式 Vitest 或 Vite+。五份定向测试 46 项、零警告、中文文案和文档仍待复验。

### D5c5 · Windows 定向验收完成（PR #196）

维护者 Windows 实测 D5c5：Vite+ 461 文件格式正确、303 个受检文件零警告和错误；归档 8/8、采样 13/13、历史缓冲区 11/11、历史查询 8/8、TagStore 6/6，共 46/46；中文文案 330 文件及 Markdown 95 份全部通过。日志未独立打印本地 SHA，当前远端候选为 73a06349e114a73465dd6551723820eb02cd589b。维护者明确授权合并。定向测试不代表完整 ready、生产采集、真实数据库持久化或现场工业安全验收。 E-130 关闭。

### D5c6 · FR-012 历史持久化端口候选

新增 9 项正式测试定义，覆盖空缓冲/上限、成功确认及序号、模拟提交后回执丢失、七类错配回执、同步异常、并发提交、单写入者、复合键范围及外部批次改变。既有五份 46 项继续回归，目标六份共 55 项。协作容器 Node.js 22.16.0 独立 node:test 共 30/30（新增持久化 9 项、既有归档 8 项、采样 13 项）通过，0 失败。新增测试采用原 Vitest 用例逻辑及 Node 断言适配（仅替换测试入口及相对导入）；既有归档、采样为此前独立对应场景。源码本地 Git Blob：tag-history-persistence.ts 9a9d52cfbaec98c7ca82cee942a762df953b0d54、tag-history.ts 28a2cc4e90135ebdf658ed9ff67ed701dd77632b、tag-store.ts 78e22557523275fecb9e6172cc6b02230c60c58b；新增仓库测试还原导入后的 Blob f5e514878ad8306431c4d107149bfc3665e07dce。未运行正式 Vitest、Vite+ 或完整 ready；模拟端口不代表真实数据库事务、幂等约束或崩溃恢复。

Windows 待执行 `vp check`、`vp test run packages/core/test/tag-history-persistence.test.ts packages/core/test/tag-history-archive.test.ts packages/core/test/tag-history-sampler.test.ts packages/core/test/tag-history-buffer.test.ts packages/core/test/tag-history.test.ts packages/core/test/tag-store.test.ts`、`pnpm run messages:check`、`pnpm run docs:check`；完整 ready 待执行。

### D5c7 首个 MVP 集成分支验收矩阵（待执行）

D5c6 的维护者实际定向结果：vp check 463 格式/305 受检零警告错误，六文件 55/55，messages:check 332 文件，docs:check 95 份。合并提交 4aabaa8a49e944daa3fe3c4232edc3f22cc7dd0c。

D5c7 候选新增规范编码 4 项、真实 PostgreSQL 归档 5 项、共享模拟 Runtime 3 项。真实数据库测试仅允许显式 SCADA_TEST_DATABASE_URL 指向本机 adui_scada_test，新增迁移须先验证 Prisma Schema、生成 Client，再经明确隔离环境授权部署；不执行 reset，不使用普通开发库/生产库。完整门禁包含 ready、UI/Studio、Tag CRUD、工程互通、草稿安全、版本及多标签、历史迁移、发布预检、SSE 与故障恢复。新增双端导入模拟验收：由 Studio 导出同一工程，另一框架导入运行；选择多页面，验证类型匹配、unknown BAD、不访问服务器、趋势单 Tag 和 CSV 真实质量；错误 JSON 保持当前会话，切换/返回/离开清理定时器，正式发布路由不变。模拟导出不代表数据库历史查询。未执行的门禁一律标为待执行，不要求维护者逐小批复验。

#### D5c7 独立契约检查记录

协作环境通过 GitHub 读取当前源码，针对实际历史缓冲、规范编码与本地模拟模块仅擦除 TypeScript 类型后进行独立 JavaScript 执行，工程解析使用已校验形状的替身，时钟与定时器采用可控替身。8/8 场景通过：原始值及质量往返、负零保留、批次与派生字段边界、损坏记录拒绝、模拟快照类型、单订阅及 120 秒窗口、切换隔离与停止回收、趋势断点及 CSV 文本保护。来源 Blob：tag-store.ts 78e22557523275fecb9e6172cc6b02230c60c58b、tag-history.ts 28a2cc4e90135ebdf658ed9ff67ed701dd77632b、tag-history-record-codec.ts 5f6eefe3c3ef2c28a726b1b3ef4a606e4f132110、local-project-simulation.ts 6d8ff8b7d342f4152d4a0d06986ba93a6942050c。

另外对 schema.prisma b4d60d7122f13a0e8f3da9fc3fa54c79c9372816 与 migration.sql 8eafcbee4bb2c7c7101b7f1e68d8834ccd7db9d6 独立静态检查 8/8：单事务、两表及 15 个物理字段中文注释、关联说明、复合外键名称、查询索引和反向关系。现有全新库迁移验证脚本动态枚举迁移目录，无须固定数量调整。

以上不是正式 Vitest、Prisma validate、Vite+、类型检查、真实数据库或浏览器验收。协作容器 Node.js 22.16.0 低于仓库最低 22.18.0，未安装 pnpm/Vite+，无法解析 GitHub 与 npm Registry 域名；PR #198 初始提交未返回 CI 运行记录。保留 Draft，继续将完整质量链及实际浏览器作为统一验收前置条件，不请求维护者执行中间定向验收。

#### D5c7 · E-131 React 运行页语法阻塞修复

维护者 Windows 首次执行 PR #198 的 vp check --fix 在 RuntimePage.tsx:123:4 遇到 Unexpected token，格式化失败，后续质量门禁未执行。远端旧 Blob d2a50e98e4d0277990dacbbc87e6025deba83811 经完整文件回读确认残留旧 Effect 和重复 svg 声明。仅删除残留；修复提交 15f98671dfe5f8a01c35f463b0b1cdeb040faef2 的 Blob 5ce8ad1f52d20b72a3d0c7ce5f7d8ca845e148fb 与容器完整文件 git hash-object 一致。Node.js 22.16.0 / TypeScript 5.8.3 的 TSX createSourceFile 解析诊断由 3 条降至 0 条；未执行项目真实 TypeScript 6、Vite+、Lint、Vitest、数据库和浏览器。维护者先在最新分支执行 vp check --fix、vp check 与 pnpm run typecheck:web，再继续统一验收。

#### D5c7 · E-131/E-132 实测及 E-133 修复

维护者 Windows 按 db:validate → db:generate → build:core → vp check --fix → vp check 执行，Prisma 7.10.1 Schema 校验/Client 生成、Core 编译完成；469 文件格式正确、311 受检文件零警告错误。原 TSX 语法阻塞与因旧生成产物造成的 25 项类型错误消失。独立 Web 检查在 React tsc --build 报 4 项 TS1294，后续检查尚未运行；日志无 HEAD，不将结果严格绑定到某提交。

修复共享 Core 两个历史类的四个参数属性，改为显式只读字段赋值；远端提交 b0c1d7f7fc4eccbe91d9c46431f34a3bd599290e、1098b214e4d89fa98719ce017aca99765510dc37。协作端使用 Node.js 22.16.0/TypeScript 5.8.3，对实际构造函数摘录（最小依赖类型声明）执行启用 erasableSyntaxOnly 的严格编译实验，修复前四项 TS1294、退出码 2，修复后零项、退出码 0；Node 原生类型擦除构造验证通过。该实验不代替完整 TypeScript 6 项目检查。

本次复验顺序：db:validate、db:generate、build:core、vp check --fix、vp check、typecheck:web、typecheck:server、messages:check、docs:check。前序门禁通过后再运行原有历史专项、ready 与隔离数据库及双端浏览器验收。禁止根据本次局部检查执行自动合并或生产数据库操作。

#### MVP · 依赖升级独立分支验收门禁（待执行）

维护者此前 Windows 日志显示旧依赖下 Prisma 校验及生成、Core 构建、Vite+ 469 格式文件及 311 受检零警告错误、独立 Web/Server 类型检查、79 文件 956/956 单测、6 文件 63/63 HTTP E2E、React/Vue 构建通过；该记录不能覆盖新依赖。

升级候选按维护者 Registry 输出更新 Catalog，普通外部 npm 依赖采用 ^，TypeScript 固定 6.x 范围。Vite/Vitest 保留与已安装 Vite+ 精确配套的版本，依赖检查脚本将核对其实际 package.json 声明。Prisma 8 RC 需要单独迁移，不改变现有 Schema、迁移、事务或安全门禁。按维护者最新要求保留 Node.js 24.18.0、Node 类型 ^24.19.2，三个 Dockerfile 使用 Node 24.18.0 基础镜像。维护者已报告全局 vp upgrade 从 1.5.0 成功更新为 1.8.0，项目内依赖安装、pnpm 12.23.0、Tauri Rust 依赖及新版 Docker 镜像仍待实际验证。

实际验收顺序：Node.js 24.18.0 与 pnpm 12.23.0 → pnpm install --no-frozen-lockfile → pnpm install --frozen-lockfile → pnpm run deps:check → Prisma Schema 校验/Client 生成 → Core 构建 → vp check --fix / vp check → 独立 Web/Server 类型检查及完整 ready。桌面端在原 Cargo.toml 所在目录执行 cargo update、cargo check --locked，并复验两端 MSI 构建。提交真实生成的两份锁文件前不得合并。Docker 镜像仅配置升级，禁止启动已有数据库卷；备份恢复演练、PostgreSQL 主版本迁移、Redis 数据兼容、Keycloak 登录与隔离库测试另行验证。协作端没有实际执行 Registry 解析、Cargo、Docker 或正式测试。

#### MVP · 依赖升级 Windows 实测与合并范围

维护者 Windows 在 f99b2a483037041346e6269c0728bdeb2b64254a 拉取后使用 Node.js 24.18.0、pnpm 12.23.0、Vite+ 1.8.0 实际完成依赖安装与冻结锁文件复验，依赖目录 13 清单 / 54 Catalog 项通过，Vite+ 469 格式文件 / 311 受检零警告错误，独立 Web 与 Server 类型检查通过，Vitest 5.1.1 单元 79 文件 956/956、HTTP E2E 6 文件 63/63、文档 95 份及 React/Vue 构建通过。日志末尾显示 NestJS 构建的 Prisma Client 生成完成，未独立打印 ready 最终退出码。维护者随后提交 9f1ff67f1230c1d27051fa564d685be4463dd96e，锁文件、供应链精确例外清单与 Vue 格式调整已在 GitHub 核对。React 有一个超过 500 kB 的分包警告，不影响该次构建成功。

Rust Cargo.lock 未更新，仍锁定 tauri 2.12.5 与 tauri-build 2.7.4；恢复原 Cargo.toml 的 2.x 声明，避免合入已知不匹配的冻结锁文件。桌面 Rust 升级另行执行真实 Cargo 解析与构建。维护者明确授权 PR #199 合入 MVP 集成分支，而非 main；该授权不等价于真实 PostgreSQL、Redis、Keycloak、浏览器、桌面或生产环境升级验收。未启动新 Docker 镜像、未迁移或清空数据库。Prisma 8 将在独立候选分支渐进迁移。

#### MVP · Prisma 8 第一阶段验证记录（2026-11-24）

基线为 PR #199 合并提交 9424b167a78f8ab3b4a85683ce03249ed8786d80。已读取 Prisma 官方 PostgreSQL 渐进迁移指南，新增双版本配置与独立契约生成入口。协作容器 Node.js 22.16.0 运行新兼容 CLI 解析测试 `node --test prisma7-cli.cases.mjs`，4/4 通过、退出码 0；实际测试为临时模拟安装包目录中的清单及入口解析，不执行 Prisma CLI、不连接数据库。源码 Git Blob c5428de111a2463fc242120ff8d705a7fe997cec、测试 Blob 7beb2e40b76c883871cebf3ef1a209a63b7810a2 与远端一致。

正式验收顺序：在 Node.js 24.18.0 与 pnpm 12.23.0 环境通过真实 Registry 安装并生成锁文件，冻结安装，核对 prisma 和 prisma7 CLI 主版本；执行 db:validate、db:generate、db:prisma8:emit、test:docker:db、空库迁移脚本的离线保护用例与完整 ready。需要提交真实生成的 pnpm-lock.yaml 和 Prisma 8 契约文件，检查生成物不包含连接凭据。尚未实际执行新版 CLI、生成契约、数据库迁移、正式 Vite+ 及项目回归，不标记通过。真实 PostgreSQL 测试须明确绑定隔离库，禁止操作现有业务库；迁移所有权仍属 Prisma 7。

#### MVP · Prisma 8 阶段二验证（候选）

PR #200 获明确授权后合并至 MVP 集成分支 e75a763821d6215c6b66a1e01a43051d7c7275b3。前一批 Windows 实际结果仅适用于合并前工具链与业务基线，不自动覆盖本批。协作容器 Node.js 22.16.0 对新 URL 校验源码进行独立断言验证，源码 Blob 42ecba9ee018495c466457e739e1717f351c7b34 与远端一致；接受 4 种合法地址、拒绝 17 种异常地址，21/21 断言通过，退出码 0。该运行未使用正式 Vite+/Vitest、未安装 Prisma 8 依赖、未连接数据库。Windows 待执行冻结安装、两版生成、Core 构建、定向 URL 单测、独立类型检查与完整 ready 并打印最终退出码。真实 PostgreSQL 独立专项需显式提供已存在且已迁移的本机隔离库，遵守 HARNESS；本阶段不运行任何迁移。EMPTY 仅证明不存在工程查询，不证明已有样本及单项错配过滤。

### 2026-11-24 · Prisma 8 只读运行时及历史查询候选

PR #201 的维护者 Windows 日志记录 HEAD `3fe7985a0f5553ee73fb91efff21f7a9330c8a3e`，冻结安装、Prisma 7/8 生成、独立类型检查、974/974 单测、63/63 HTTP E2E、全部构建与 `ready` 退出码 0；真实隔离库专项未提供执行记录。Skills `synced none` 提示仍存在；React 主分包 591.62 kB 提示非构建失败。

下一批新增历史查询候选的五项单测及两项真实数据库专项定义，尚未执行正式 Vitest、Vite+ 或数据库验收。协作环境仅对从远端取得且 Git blob SHA 核对一致的历史读取器、历史对照探针、客户端工厂和数据库专项文件执行 TypeScript 5.8.3 语法解析，四文件零语法诊断；不等价于 TypeScript 6 类型检查或实际运行。真实对照仅针对选中样本所在的 1 ms 时间窗口；空库只验证缺失作用域，不证明已有数据读取一致性。需在本机已准备好的 `adui_scada_test` 隔离库验证，不为制造样本而写入或迁移数据库。

### 2026-11-25 · PR #202 Skills 目录及客户端类型修复候选

维护者 Windows 日志确认 HEAD `81ac5185e6d8f990a65b0a5d0a2b365ed93ff688` 的冻结安装、三项 Skills 同步至服务端四目录、Prisma 7 校验/生成、Prisma 8 契约生成和 Core 构建完成。随后的 Vite+ 报 317 个错误、68 个警告（498 个受检文件），命令链退出码 1；979 项预期单测、63 项 E2E、完整 ready 与真实 PostgreSQL 专项均未获得本批执行结果。

修复候选统一根目录 Skills 同步与列表及契约生成，保留版本检查、现有质量规则和原契约输出路径；共享配置检查拒绝旧的重复副本。另使用固定 ORM PostgreSQL 8.0.0-rc.25 官方公开客户端类型消除 TS2883 候选根因。协作容器 Node.js 22.16.0 执行模拟 CLI 三项测试（3/3，退出码 0），覆盖三个命令的根 cwd、固定配置、子进程退出码、禁止数据库写入与不可信入口；两个脚本的 Git Blob 分别为 e026a2cbedd397eb8c59a415b258d36cc2832cd2 和 eed6146573cd73aeb0360b6c3a7c9c98b345fec6。未执行真实 Prisma CLI、Vite+、正式类型检查或真实数据库。需先迁出本地重复副本（若仍存在），再运行根脚本、核对 Skills 列表和契约哈希、执行完整 ready 及已授权隔离库只读专项。

### 2026-11-25 · PR #202 Prisma 8 CLI 参数顺序复验

维护者 Windows 在 HEAD `5be430a6dec9d071fc1827ee8b47a4f7f6671977` 实际通过 pnpm 冻结安装和原入口测试 3/3；真实 Skills 同步报 `CLI.UNKNOWN_COMMAND`（`--config`），退出码 2。后续列表、配置检查、完整 ready 及数据库专项未执行。E-134/E-135 尚未关闭。

本次按固定 CLI 上游测试修正参数顺序为命令在前、配置选项在后。协作环境 Node.js 22.16.0 加强模拟后复现原入口测试 2/3（退出码 1），修复后 3/3（退出码 0），两脚本语法检查通过；远端候选文件 Blob 与局部实测一致。npm Registry DNS EAI_AGAIN，真实 CLI 未能在协作环境运行。Windows 应先运行 `pnpm run db:prisma8:skills:list` 验证配置解析及根目录，再运行同步、列表、配置检查和原有完整验收。

### 2026-11-25 · Prisma 8 根目录 Skills 真实同步通过及本地残留

维护者 Windows HEAD `a141b5a58eba622fb89a6f09f1a23fc2640b79a0` 的 Node.js 24.18.0 环境实际通过 CLI 入口测试 3/3、真实 Skills 列表、同步和再次列表。项目目录为仓库根，check enabled；prisma-8（8.0.0-rc.25）和 prisma-platform-core-concepts（8.0.0-rc.35）均指向 .agents/skills 且 synced。原 CLI.UNKNOWN_COMMAND 阻塞解除。同步自动移除孤立 Composer Skill；Git 显示其单一跟踪文件被删除。config:check 正确拒绝 apps/server/.agents/skills/prisma-8 本机残留，整条命令链退出 1。

远端完整 Git 树核对：四个服务端 Agent 目录均没有跟踪文件；Composer Skill 不在 skills-lock.json 中，当前实际同步列表未包含该技能。候选分支仅删除根目录这一孤立跟踪文件并更新文档，保留全部脚本、依赖和质量保护。需维护者备份迁出本机旧副本，再验证列表、重复同步、配置检查、契约生成及完整 ready；未执行数据库迁移或真实只读专项。

### 2026-11-25 · PR #202 根目录治理及类型检查通过，文案门禁修复

维护者 Windows HEAD `e281d595efec99724798b837a1dc646435e8bdff` 实际备份迁出 12 个旧 Prisma 技能目录；CLI 3/3、真实根目录同步和列表、config:check 退出码 0，Git 当时干净。两项包内技能均 synced，check enabled。Prisma 7 校验及 Client 7.10.1 生成、Prisma 8 Contract 生成和 Core Node 构建通过；Contract 输出仍在 apps/server/src/generated/prisma8，storageHash 为 054113c40b1e6f3b7609641e09868e45c0e969d8035e6e1376d10ac3e5148424，未见 Skills 过期提示。vp check --fix 与 vp check 均通过，482 个格式文件、324 个受检文件零警告、Lint 或类型错误。原 TS2883 不再出现。

ready 在依赖目录检查（13 清单、57 Catalog）、共享配置检查（10 TSConfig）、环境与 LF 检查通过后，因模拟 CLI JSON 日志触发 messages:check 退出码 1。正式 979 项预期单测、63 项 HTTP E2E、独立类型检查、文档检查、最终构建及真实数据库专项未执行。维护者后续提交 ff92a98167ce01507d43ec45ca80e876d8a4887c，纳入 132 个根 Skills 文件及已格式化的四份自有源码，保留该提交。

本次仅修改模拟 CLI 的 JSON 输出方式及文档。协作端 Node.js 22.16.0 以真实检查器和两个远端一致的入口脚本构造最小目录，复现文案检查退出 1，修改后局部检查 8 文件、入口测试 3/3、语法检查均通过（退出码 0）；不是完整仓库检查。修复后脚本 Blob 为 10aed9bfe70cf8905d82cb23c98daf55d9704bcb。仍须 Windows 全仓 messages:check、两版生成、独立类型检查、完整 ready 及隔离库只读专项复验。

### 2026-11-25 · PR #202 完整 ready 与真实隔离库迁移/只读验收

维护者 Windows HEAD `06a38de6680308a1ed49644450b43e5256f69922` 全仓中文文案 351 文件、CLI 独立测试 3/3、共享配置 10 TSConfig、依赖 13 清单及 57 Catalog、统一环境与 LF、Prisma 7 Schema/Client 7.10.1、Prisma 8 Contract、Core 构建均通过；vp check 为 482 个格式文件、324 个受检文件零警告及错误；React/Vue/服务端独立类型检查、81 文件 979/979 单测（历史候选 5/5、URL 安全 18/18）、6 文件 63/63 HTTP E2E、95 份 Markdown 和 React/Vue/NestJS 构建通过，完整 ready 退出码 0，工作区干净。React 主分包 591.62 kB 超过 500 kB 警告是独立非阻塞优化项，不扩大本批范围。E-134 至 E-138 已完成相应 Windows 工程质量复验。

真实只读专项首次因 URL 门禁拒绝未进入数据库，改为屏蔽输入原始密码、URL 编码并构造隔离地址后，已有工程查询真实 MATCHED；历史阶段仍失败。只读预检确认本机 15432/adui_scada_test、readonly on、迁移表存在，但历史两表及索引不存在，20261124100000_tag_history_archive 未应用。维护者显式确认 DEPLOY adui_scada_test，Prisma 7 migrate status 仅有第八项待应用，deploy 成功，复查 8 项迁移且 schema up to date。随后 Prisma 8 真实只读专项 1 文件 2/2，退出码 0；已有工程 MATCHED，历史为 EMPTY，仅证明缺失作用域查询，不是非空数据验收。未执行 Prisma 8 签名或数据库接管。

### 2026-11-25 · Prisma 7 / 8 / PostgreSQL 历史非空对照候选

维护者明确授权在同一隔离库使用随机专用工程和合成历史数据、结束后清理且暂不合并。新增独立测试覆盖五批十点、四种质量、负零、数值、文本、布尔和 null；十一组严格查询对照（主窗口、首/次毫秒、左右边界、两个真实隔离工程、不同 Tag 及三个缺失作用域），另核对 maxPoints 恰好五条、原生超量哨兵、两版超量与 1001 上限拒绝。原只读专项、业务仓储、Schema、依赖及锁文件不变。写入客户端只接受显式隔离连接、实际数据库与 Schema 预检；只读池独立。夹具清理严格限定三个联合主键，外键顺序及事务内零残留；创建/清理结果未知时不得自动扩大清理或重试，失败诊断脱敏。

协作容器 Node.js 22.16.0、TypeScript 5.8.3 对新增测试语法解析及转换零诊断，LF 通过；与仓库原检查器 Blob 00127f6ba4d622de026246be6fc0eca011099d5d 一致的局部中文文案检查 7 文件通过。独立内存模拟执行候选测试的正常路径、错误数据库、非法 URL、创建结果不明、写入失败、排序错误、隔离错误及清理失败八条路径均通过；模拟不是 Prisma 或 PostgreSQL 实测。候选测试 Blob 为 f1e180cacb5467b3f65da48efac684f49b1d38f1。当前容器无固定依赖、pnpm、PostgreSQL 实例且 npm Registry 无法解析，未执行正式 Vite+、TypeScript 6、Vitest、完整 ready 或真实新专项；必须由 Windows 复验后方可认定非空 MATCHED。

### 2026-11-25 · PR #202 非空历史对照真实验收及合并

维护者 Windows 在 b12727f7f457afa473f320139c4f683dae09ef44 拉取后执行两版生成、Core Node 构建、vp check --fix/vp check（483 格式文件、325 受检零警告错误）、352 自有文案文件、服务端独立类型、95 Markdown，退出码 0。真实只读专项 2/2（工程 MATCHED，历史 EMPTY）；独立非空三方对照 1/1，测试执行 665 ms，整个专项 1.92 秒，专用夹具清理通过，退出码 0。完整 ready：81 文件 979/979 单测、6 文件 63/63 HTTP E2E、CLI 3/3、双框架/服务端类型和构建通过，退出码 0。React 591.62 kB 主分包警告仍为非阻塞优化项。维护者提交 b87eb651bb2a1665c3628bb504bfc838640efa14 的格式差异已逐行核对，仅 7 行新增、9 行删除，最后本地执行 SHA 未单独打印，不能绑定该远端 SHA 为直接实测证据。维护者明确授权后 PR #202 Squash 合并至 feat/mvp-first-integration@f649105aafb635a8519f1fb6eed47809e756435c，主 MVP PR #198 继续 Draft。

### 2026-11-25 · Prisma 8 历史写入事务候选

新增独立候选仓储、五项 Vitest 单测源文件和真实隔离库写入专项一项；正式 Prisma 7 仓储、只读探针及三方对照、依赖与锁文件、Schema 和迁移保持不变。写入使用 Prisma 8 固定版本 rc.25 官方公开事务类型，已核对该版本的 raw.sql/affectedCount、SQL builder insert、事务 ReadCommitted/timeout、原生 SQLSTATE 归一化及默认标记警告源码与测试。真实专项覆盖首次与重复提交、两版互相重放、跨版本同内容竞争、新版不同内容竞争、负零与内容/顺序冲突、只读拒绝、复合外键、真实唯一约束回滚、回滚后同键正常提交、真实租户/工程隔离、清理与释放；尚未运行。

协作容器 Node.js 22.16.0 / TypeScript 5.8.3 对三个新增 TS 文件语法解析和转换零诊断、LF 通过；复用原中文文案检查器（Blob 00127f6ba4d622de026246be6fc0eca011099d5d）局部检查 9 文件通过。使用模拟 Core 编码器及测试接口执行五项候选校验源用例 5/5；用模拟 Prisma 事务接口执行首次/重放、错误库、只读、异常计数、部分写入、明细异常、缺失批次、缺失记录、未知提交结果及无效输入的 11 条控制路径 11/11。以上为局部和模拟验证，未运行正式 Vitest、TypeScript 6、Vite+、完整 ready 或 PostgreSQL。npm Registry DNS EAI_AGAIN，容器无固定依赖、pnpm 或 PostgreSQL。新增文件远端 Blob 须与局部验证版本一致；Windows 需先生成两版客户端、构建 Core 并通过格式/类型/文案/文档，正式定向五项单测、真实写入专项及原只读/历史三方对照、完整 ready，才能进入合并验收。

### 2026-11-25 · Prisma 8 工程版本持久化候选验收

PR #203 的维护者 Windows 实际验收记录：984/984 单测、63/63 HTTP E2E、四项真实数据库专项、完整 ready 退出码 0，最终工作区干净；最终测试对应 SHA 未单独打印。已按授权合并为 2b0030232a32745f944373cdeb68cc559e208ffd。

新批次新增五项请求边界单测定义及一项真实 PostgreSQL 综合专项定义，覆盖双版本创建/追加、三项 ACL、初始未发布状态、CAS、SHA-256、成功审计、唯一约束故障回滚、跨租户与只读拒绝、精确清理。已通过 GitHub 接口回读源码并核对写入一致；协作容器 Node.js 22.16.0、TypeScript 5.8.3，无 pnpm，GitHub 域名解析失败，未执行固定版本 TypeScript 6、Vite+、Vitest、ready 或 PostgreSQL。必须由维护者 Windows 实测后才能认定新候选通过；不得自动重试或执行迁移、签名。

### 2026-11-25 · Prisma 8 工程版本写入结案及查询候选验证范围

PR #204 维护者 Windows 实测最终 HEAD `07983561cf1bc87a84e9ba3f5519423ee01750c0`：989/989 单测（83 文件）、63/63 HTTP E2E、5/5 真实 Prisma 8 数据库测试、489 个格式化文件、331 个受检文件零错误警告、358 个中文文案检查文件、95 份 Markdown、完整 ready 退出码 0，最终工作区干净。按明确授权 Squash 合并至 `e7718de45e77f40bb46acfe44989d5924c4f75b9`。

本批定义六项工程查询单测、一项真实 PostgreSQL 综合专项。综合专项使用两个随机租户、三个随机身份及四个复合工程键，生成十二个连续修订并验证两位数数值排序、稳定游标、五项双版本查询、权限隔离、摘要篡改拒绝、旧 head 预检拒绝、撤权与零残留；正常查询前后对照专用记录。查询候选不执行 DML，夹具准备、故障注入及清理由专用测试执行。

已通过 GitHub 接口写入与回读，检查根脚本 JSON 可解析，并修正文本化修订号排序风险。协作容器实查 Node.js 22.16.0、TypeScript 5.8.3，pnpm 不在 PATH，GitHub 域名解析无结果；无法直接拉取并执行项目固定工具链。本批没有实际运行 TypeScript 6、Vite+、Vitest、ready 或 PostgreSQL。Windows 必须实际执行新增六项单测、五个数据库专项入口和完整 ready；预期 995 项单测、63 项 HTTP E2E、6 项 Prisma 8 数据库测试，不得作为已通过记录。

### 2026-11-25 · Prisma 8 查询结案及发布候选验证范围

维护者在 PR #205 最终 HEAD `37f5d89761bf51c8fa5b48e153e0f3e7b91f6ebe` 实测 492 格式文件、334 受检文件零警告错误、361 中文文案、95 Markdown、6/6 定向查询、995/995 全量单测、63/63 HTTP E2E、6/6 Prisma 8 真实数据库用例、完整 ready 退出码 0，工作区干净；按授权合并至 `d7d768100771a615708de11602a8a1ba40b851fe`。React 仍有既有大于 500 kB 分块提示，不影响此次构建成功，不属于本后端迁移修复范围。

新批定义五项发布请求及默认门禁单测和一项真实数据库综合专项；覆盖未发布与已发布指针对照、默认门禁零写入、隔离测试门禁下双版本幂等、跨版本并发 CAS、编辑与发布水位分离、真实指针 CAS 失败后的事务回滚、撤权与会话失效以及夹具零残留。未运行项目固定工具链或真实数据库；实际通过须以 Windows 日志为准。此处事务回滚表示 PostgreSQL 原子性，不是历史发布回滚执行能力。

按维护者本轮明确要求，常规批次不重复执行完整 ready；本批需 Vite+、服务端类型检查、中文文案与文档检查、关联发布/安全门禁定向单测及新增真实发布数据库专项。阶段集成与 MVP 验收继续保留完整 ready；涉及共享契约、依赖、Schema 或跨模块变化时增加对应回归。

### 2026-11-25 · Prisma 8 发布候选结案与身份会话专项

维护者 Windows 在 PR #206 最终 HEAD `ecdb4abec813b2f93fec48970214f5d9c97edaf1` 实测 38/38 定向单测（新版发布 5、旧版发布 19、安全门禁 14）、1/1 真实 PostgreSQL 发布专项（1229 ms）、495 格式文件、337 受检文件零错误警告、服务端类型检查、364 中文文案、95 Markdown，工作区干净。按明确授权 Squash 合并至 `be332e87977b60ee6fae13de33d8d0c9f0fd0f39`。按增量验收约定未重复执行完整 ready。

本批定义四项输入单测及一项真实 PostgreSQL 综合专项：两个随机租户、同名主体、随机 Issuer 下精确外部身份绑定，双版本会话互认、摘要与时效、旧 Bearer 不升级、跨会话 CSRF 拒绝、跨租户及并发撤销、过期、未来签发、主体停用、专用夹具精确清理。固定阶段脱敏失败，不自动重试。GitHub 源码写入回读一致性和脚本 JSON 检查属于静态协作检查；本批未实际执行 Vite+、项目 TypeScript、Vitest 或 PostgreSQL，待维护者执行增量验收后方能认定通过。OIDC 登录事务、生产认证 Provider 和真实 IdP 端到端不在本批范围。

### 2026-11-25 · Prisma 8 身份会话结案与 OIDC 登录事务验证范围

维护者 Windows PR #207 最终 HEAD `7ac87c77a2e8a6ae3577bc631f1ecd7c885f79f4` 实测 498 格式文件、340 受检文件零错误警告、服务端类型检查、367 中文文案、95 Markdown、39/39 定向单测（候选 4、身份 13、Guard 10、回调 12）、真实 PostgreSQL 专项 1/1（738 ms），工作区干净。按明确授权 Squash 合入 `46d3142ae6afa156baf4de0771127ad553a51b6f`。本批未重复完整 ready。

新批定义五项输入及脱敏测试、一项真实 PostgreSQL 综合专项；真实专项先核对现有 OIDC 迁移登记与表、索引，使用两个随机专用 Issuer 和合成 Discovery 元数据。验证 Prisma 7/8 互相创建及消费、独立 PKCE challenge 复核、摘要与五分钟时效、跨浏览器及 Issuer 拒绝、跨版本并发恰好一次成功、过期与未来创建、跨 State 密文/Nonce/路径篡改的拒绝及不可恢复消费、138 条本 Issuer 过期记录按 128+10 回收、其他 Issuer 及未过期记录保护、已确认主键精确清理。测试不启动后台清理定时器，不连接真实 IdP，不读取任何真实凭据。

协作端已通过 GitHub 源码写入回读与根脚本 JSON 检查；本地 Node 22.16.0 环境无 pnpm 且 GitHub 域名解析失败，未执行仓库固定 TypeScript/Vite+/Vitest 或 PostgreSQL。新候选的增量质量、相关单测及真实数据库专项仍待维护者 Windows 执行，不以旧 PR 成功代替本批实测。

### 2026-11-25 · Prisma 8 OIDC 登录事务结案与工程 ACL 专项

PR #208 维护者 Windows 实测 501 格式文件、343 受检文件零错误警告、服务端类型检查、370 中文文案、95 Markdown、30/30 单测（候选 5、现有登录事务 13、回调 12）、真实 PostgreSQL OIDC 专项 1/1（1178 ms），日志末尾 HEAD 为 `30a58668771a8c687ba2fad9435e093efecec34e` 且 Git 工作区无输出；远端最终 HEAD `f032c8ec0eb7778e420f666562b020b594baede5` 多一次三文件排版提交，已核对未发现业务逻辑变化。按明确授权 Squash 合入 `920c95d1669bc4a0e8e9f5cb8617caae60d67318`。本批不重复完整 ready。

新批定义七项 ACL Guard 单测和一项真实 PostgreSQL 综合专项。测试核对实际隔离库及 release:read 迁移登记、授权索引、工程/身份/会话/发布结构，构造两个随机租户、四个身份和三个工程；比较两版 Guard 六项独立权限、同名工程、同名主体、跨租户/跨工程拒绝、缺失权限及未知动作、固定审计码，正常查询前后对照全部专用工程记录。在专用工程排他行锁内仅撤销指定版本追加和发布读取权限，验证两版 Guard 再次拒绝、两版仓储拒绝已通过 Guard 的过时请求、编辑及发布状态和其他权限不变，最后按确认创建的复合键精确清理。测试不执行发布、回滚、真实 IdP 或设备操作。

协作容器实查 Node.js 22.16.0、TypeScript 5.8.3，pnpm、vp 不在 PATH，GitHub 域名解析无结果；通过 GitHub 接口写入回读、LF、根脚本 JSON 和差异范围核对，不等于运行项目类型检查、Vite+、Vitest 或真实 PostgreSQL。新候选须经维护者 Windows 增量验收，未替换正式 Prisma 7 Guard 或迁移管理。

### 2026-11-25 · Prisma 8 ACL 结案与迁移接管预检

维护者 Windows PR #209 日志 HEAD `1289802eca1d442cc13b8a63cd88dcb90cd922c7`：504 格式文件、346 受检文件零错误警告、服务端类型检查、373 中文文案、95 Markdown、43/43 定向单测（候选 7、身份 13、会话 Guard 10、纯权限策略 13）、真实数据库 ACL 专项 1/1（1013 ms），工作区无输出。远端后续三文件排版 HEAD `7b9d0e0cbedf392259d18ffddefefa39248abf57` 已复核，明确授权后 Squash 合入 `8bc5458deb13541c90f7b8b2e298ca2b94a296c5`。未重复完整 ready。

本批静态读取固定八项历史 SQL 和生成 Contract，确认十二业务表、八十五列、十二主键、十三外键、三十六 CHECK、二十非主键索引，存在末次发布事件复合外键和 CHECK 表达差异。定义九项离线测试和人工只读隔离库预检；验证历史校验和、实际只读边界/标记、字段、已验证约束、主外键完整形状、六项 ACL 实际定义、索引和中文注释。目录指纹含实际定义与注释，其他 CHECK 及默认表达式完整语义、索引细节待独立参考库比对。预检通过仍为 REVIEW_REQUIRED，禁止签名。

协作端实查 Node 22.16.0、TypeScript 5.8.3，缺少 pnpm/vp，GitHub 域名解析失败。GitHub 文件回读、JSON、仓库静态盘点不等同于 Windows Node 离线测试、Vite+ 或 PostgreSQL 实测；本批待执行增量质量、CLI 限制回归、九项离线测试及真实只读预检。

### 2026-11-25 · PR #210 迁移预检参数化测试告警修复

维护者 Windows 日志显示 507 个格式文件、348 个受检文件零错误及一条 typescript(no-misused-spread) 警告，375 个中文文案文件和 96 份 Markdown 通过；未提供九项离线测试、真实 PostgreSQL 预检和本地 HEAD 的完整记录。E-140 仅将五组异常参数改为具名对象，原有九项测试定义及全部断言不变；修复提交 `5cee243361a1ebfac7560b019b5e59a05db0fe0e` 回读一致。Node.js 22.16.0 独立参数等价性 5/5 及独立示例语法检查通过，TypeScript 5.8.3 声明生成确认类型分离；不等于运行仓库实际九项测试或 Vite+。待维护者 Windows 执行 CLI 3/3、预检 9/9、Vite+ 零警告错误、中文文案、文档与真实只读预检并记录目录指纹。PR 保持 Draft，接管状态仍需审查，禁止签名。

### 2026-11-25 · PR #210 结案及独立参考库目录对照候选

维护者 Windows HEAD `06990a536c931884f4d593e51a336cb7f9843329`：CLI 3/3、离线预检 9/9、507 个格式文件、348 个受检文件零警告错误、中文文案 375 文件、96 份 Markdown、增量退出码 0。实际只读预检退出码 0：八迁移、十二业务表、八十五列、三十六 CHECK、十三外键、二十非主键索引；UTC、Prisma 8 标记不存在，契约存储哈希 `054113c40b1e6f3b7609641e09868e45c0e969d8035e6e1376d10ac3e5148424`，目录指纹 `73079d85974ddc9cbabf59741f2a4a94dd7bfff3d70a23bab27a7283456e8c52`，REVIEW_REQUIRED，签名许可否。日志末尾两份脚本有格式化变更；最终远端 `adc3d55f1b4adb59d55a15213c9315641a4e1bc9` 差异核对为排版，按授权 Squash 合入 `24391af99df003f19dbcec5a46d891874df03be7`。E-140 关闭，未运行完整 ready。

新批在原九项定义上增加六项离线测试：互相隔离的 URL 白名单、逐项一致、默认表达式/CHECK/注释/索引定义偏差、实际参考库名及标记/登记、查询上下文差异、失败即停止。真实对照使用独立已重放历史的本机 `adui_scada_fresh_prisma8_ref` 与原验收库；两个快照各自通过同一基线预检后逐项比较现有受检目录行并检查指纹。双方必须具有相同 PostgreSQL 完整版本号、编码、collation/ctype、UTC、DateStyle、search_path 及 standard_conforming_strings。禁止在对照期间并发 DDL；目录查询覆盖范围不包含所有 PostgreSQL 对象、主键索引底层属性、所有权限/RLS/触发器及部署行为，不以匹配结果授予签名。

协作容器 Node.js 22.16.0、TypeScript 5.8.3：与远端 Blob 一致的目标保护文件通过独立严格 tsc，新增 CLI 源码及重建的快照/对照函数摘录通过 Node 语法检查；用模拟查询、历史和目录验证器执行独立九项检查 9/9，CLI 缺少连接和额外参数均退出 1。目标保护及 CLI 本地 Git Blob 分别为 `3a84f36578e21973f9f1c4fe6a60e391e80fd32b`、`de06652b80bb12c6596144c50adb3e492562d852`，与远端一致。此处不等于正式十五项离线测试、固定版本 Vite+、完整 ready 或真实 PostgreSQL 已通过；协作端缺少 pnpm/vp，GitHub 域名无法解析。参考库尚未确认建立或重放，待维护者明确授权和提供独立重放证据。不得自动建库、部署、签名或重置。

### 2026-11-25 · PR #211 结案与独立参考库历史重放候选

维护者 Windows 初始 HEAD `32afc5e33bc6832179ee7708b5288469a8c6786d`：Prisma 8 Contract emit 成功，CLI 3/3、迁移预检与对照离线 15/15、Vite+ 508 个格式文件与 349 个受检文件零警告错误、服务端独立类型检查、376 个中文文案文件、96 份 Markdown，增量退出码 0。原隔离验收库真实只读预检回归退出码 0，标记不存在、UTC、目录指纹 `73079d85974ddc9cbabf59741f2a4a94dd7bfff3d70a23bab27a7283456e8c52`，与 PR #210 一致。最终 HEAD `a50077a417959520ab6dd5790116b17f1cbc75a9`，工作区干净；远端两份脚本格式化差异已按归一化空白、尾逗号及字符串常量、SQL 模板核对。维护者明确授权后 Squash 合入 `ce8c1fefe1a3a8bcd56fb42f30274cdd6109d97d`。真实独立参考库对照尚未执行；本次合并不代表迁移管理接管通过，未重复完整 ready。

新批定义独立参考库重放门禁：仅已由维护者手工建立的本机 127.0.0.1:15432/adui_scada_fresh_prisma8_ref，显式确认参数、独立 Prisma 7 配置、锁定 7.10.1、已验收指纹和契约、实际只读空库/其他会话检查、固定 deploy/status 子进程。两次部署均需双库目录与已验收指纹一致，并比较八项迁移登记的 ID、名称、校验和、开始/完成/回滚时间及步数；失败即停止，无自动重试、恢复、清理或签名。空库元数据检查不是所有 PostgreSQL 对象的完整枚举，也不是跨 Prisma CLI 的原子排他锁，必须由维护者确认全新建立且无并发 DDL/连接。

协作容器 Node.js 22.16.0 已使用与远端 Git Blob 一致的重放脚本 `8121c6edc1d38fa1db82bc66d84571461dbc498f`、九项测试 `1c44c68bd14033fde4b96686b9e3994ab60d3a6c`、专用配置 `9fa6eaf7cde1d10ec829a98c61f50e92f8a5cca7`，及实际原 URL 门禁和 Prisma 7 CLI 解析器。Node 语法检查通过，新增九项测试 9/9；该局部重建目录中的未调用原预检集成导出使用拒绝执行替身（异常类原样保留），不等同完整仓库回归。专用配置使用 defineConfig 恒等替身完成八个输入保护路径 8/8，缺少 CLI 显式连接退出 1；用原中文文案检查逻辑限定三份新增文件检查通过。未执行真实 Prisma CLI 配置加载、pnpm、Vite+、固定 TypeScript 6、真实 PostgreSQL 或完整 ready，待 Windows 验收。未创建、迁移或重置任何数据库。

### 2026-11-25 · PR #212 结案与原生 Contract 候选评审

维护者 Windows 初始 HEAD `ec5a5b3056fae4e0fbb262b5eebdd615f61a88d3` 实际通过 CLI 3/3、预检/对照 15/15、重放门禁 9/9、Vite+ 511 个格式文件及 352 个受检文件零警告错误、服务端类型检查、379 个中文文案文件、96 份 Markdown，增量退出码 0。真实独立参考库八项迁移首次/二次 deploy/status、双库目录对照及迁移登记稳定性验证通过，双方指纹 `73079d85974ddc9cbabf59741f2a4a94dd7bfff3d70a23bab27a7283456e8c52`，MATCHED_REVIEW_REQUIRED、签名许可否，专项退出码 0。远端最终 HEAD `25bc208392f296e7bfc343008b8b6e4259f4f3ad` 额外两份脚本的完整 diff 为格式、尾逗号及 await 括号调整；用户日志未提供最后本地 HEAD 与状态。维护者明确授权后 Squash 合入 `e4afdd4040dca4ebcdfb3a1abfcdb6ff2b86a473`。保留参考库，不再次重放。

新批以物理结构优先建立原生 PSL 模板，静态核对十二模型、八十五物理字段、十三外键、十二主键、二十非主键索引，明确恢复历史六字段外键，不增设冗余唯一约束。运行时采集使用已有双库只读事务与已审查目录指纹，提取普通 pg_get_constraintdef 的 CHECK 外包装内精确谓词并以 map 原名插入 36 项；独立离线生成并审查物理 IR、根、领域字段/映射、关系及生成器。故意不在本候选定义事件反向 currentReleaseState 单值导航，正式过渡 Contract 仍保留原关系；是否支持固定版本替代写法和实际运行时类型兼容待验证。输出位于根忽略目录 .artifacts/prisma8-native，拒绝覆盖旧结果，禁止签名、迁移、Provider 切换或改写正式生成物。

协作容器 Node.js 22.16.0：新增评审模块与测试文件的本地 Git Blob 与远端一致，首次 7/8（E-141），修复后语法检查和实际离线测试 8/8；真实 CLI 包装器及 Mock CLI 测试 Blob `5589af7aa288f1939d75f026008bb176f89987ef`、`76c6b7d80c3f0e896ba824f48bf13553314fcea4` 与远端一致，语法检查、四项进程回归 4/4；新增编排脚本 Blob `4f27db066967d26f80bfe94b41fe217502ce4586` 与远端一致，Node 语法检查通过。以上为真实 Node 运行的离线模拟，不是 Prisma 8 原生 PSL 编译、生成类型应用编译、真实双库采集或完整仓库验收。协作容器缺 pnpm/vp 且 GitHub/npm 域名解析不可用；预检新增第十六项与其余原测试、Windows 固定工具链及真实候选生成待维护者运行。未进行数据库写入。

### 2026-11-25 · PR #213 原生候选真实生成验收与排序警告修复

维护者 Windows HEAD `6fbc054ad0627520c44cc7765a696f68723735d7` 实测正式 Contract emit、CLI 4/4、迁移预检及对照 16/16、重放门禁 9/9、原生评审 8/8，合计 37/37；515 个格式文件、356 个受检文件零错误但 E-142 排序告警一条，服务端类型检查通过，383 中文文案文件与 96 Markdown 通过，增量退出码 0。最终日志 HEAD 同上且 status 未输出修改。随后远端 HEAD `2bedb38ab479a9b650f0f1bbccb4afb673fb7f93` 相对实测 HEAD 的五份脚本差异已核对为格式、尾逗号和引号风格调整，未发现语义变化。

真实原生候选生成成功、受检物理 IR 核验通过，CHECK 36/36，存储哈希 `6eec3e7459bdfa2646dc156bd6eaf22ffe60b0a0eac309622262b9742a0c68cc`，executionHash `a4d7e4794290fb3681a486309f2b191b6a804c75c010f175cdf453bcfc66df79`、profileHash `3916f444a8a17ad749191acf9e08dad97d1a327b88c2f1d45d12f240296aa8b2` 与正式一致，正式生成物不变，评审退出码 0。结果 STORAGE_REVIEW_REQUIRED_RUNTIME_BLOCKED，差异仅报告 ScadaProjectReleaseEvent.currentReleaseState 和 ScadaProjectReleaseState.lastReleaseEvent，签名许可否。Prisma 输出 PN_EXACT_NAME_BODY_COMPARISON 的 36 个已采用 CHECK 提示（预期，仍需后续官方验证），另提示候选 d.ts 无法找到 @prisma/orm-postgres、独立配置的 Skills synced none。该包实际在服务端清单而非根清单，候选位于根忽略目录，类型依赖可见性及独立配置 Skills 作用域需要后续核验；本次不新增根依赖、不关闭 Skills 检查、不迁移产物路径，服务端现有类型检查通过不等于候选 d.ts 应用类型检查通过。

E-142 最小修复提交 `06f427fc44f8e9ff8abb6a8d8a2aacf34c41adce` 及新增回归 `17cf375756e5cc6c05c6a437296d860362e52d38`，局部 Node.js 22.16.0 提取函数四项测试 4/4、语法检查通过，提取片段本地/远端字节数及校验值一致（1624 字节、FNV-1a f02ba9ae）。正式 Windows 新九项测试及 Vite+ 零警告仍待复验。只改变表名排序的显式类型及等价比较器和新增测试，无 PSL、历史 SQL 或数据库变更；保留此前真实候选产物，无须重复重放或重建候选。PR #213 保持 Draft，未获得本次合并授权。

### 2026-11-25 · PR #213 E-142 复验及 E-143 中文注释修复

维护者 Windows HEAD `8252e1fc058b8f517f46efa5d93b7c71a4393633`：原生候选 9/9，Vite+ 515 个格式文件、356 个受检文件零警告/Lint/类型错误，E-142 关闭。中文检查在脚本第 62 行报告一处 JSDoc 缺少中文，增量退出码 1；后续 docs:check 未执行，日志最后工作区干净。E-143 仅补充同一行中文说明，修复提交 `a19457229be7c590850f329f8c0af36f3ef64a9e`，远端 Blob `f187b89caa8e952bbaa08bdd8db7d0b6ef6cc9a0` 回读确认仅一行注释变化。

协作容器 Node.js 22.16.0：原中文检查器 Blob `00127f6ba4d622de026246be6fc0eca011099d5d` 与远端一致，在独立七文件最小夹具实测修复前退出码 1（单处 JSDoc 失败），修复后退出码 0、Node 语法检查通过；按原扫描器单行判定逻辑核对完整远端目标源码，前一处后零处。未执行修复后全仓 Vite+、九项测试、messages:check 或 docs:check，需 Windows 增量复验。仅注释修复，不改变物理 IR 或运行时关系阻塞，不重复真实生成、数据库重放或完整 ready，保持 Draft 和签名禁止。

### 2026-11-25 · PR #213 关闭与原生候选离线运行时兼容评审

维护者 Windows 原生候选 9/9、Vite+ 515/356 零警告错误、messages:check 383 文件、docs:check 96 份、增量退出码 0；E-143 关闭，PR #213 按授权 Squash 合入 `4bada62a85fd099eb7a24857f66e2b411eb6a2bf`，本机 HEAD 已确认。

新批复用已保留的 .artifacts/prisma8-native 真实候选，不运行 emit 或数据库命令。远端静态检查十二个名称含 prisma8 的非测试服务端生产模块未发现两个关系名的直接引用；发布仓储显式读取 lastReleaseEventId 对应事件并验证完整性。新增六项离线测试，协作容器 Node.js 22.16.0 / TypeScript 5.8.3 使用最小独立编译夹具实测 6/6，验证两种关系差异白名单、哈希标识拒绝、虚拟声明和 JSON 实际装载、类型不匹配拒绝、磁盘原件不变及禁止写入。新脚本 Blob `f0c8dcb15b1012513b6fe70a9d72818bb200d46e` 和测试 Blob `2b828b98e8a97c225b9d518df05e9a94c2334a75` 与本地实测一致。CLI 新增原生配置 Skills 只读列表及模拟回归；真实固定版本 Skills 列表、真实候选与正式契约双轮服务端类型检查、全仓 vp check、messages:check、docs:check 尚待维护者 Windows 实测。局部编译器测试不代表实际仓库或固定 RC 类型兼容。仍保持 STORAGE_REVIEW_REQUIRED_RUNTIME_BLOCKED，禁止签名、迁移、重放、DDL 和正式 Provider 切换。

### 2026-11-25 · PR #214 关闭与原生候选实际查询评审

维护者 Windows 在 `c3a03056f7375d9dd4d42969720cb8e6ae6de625` 实测 CLI 5/5、物理评审 9/9、运行时评审 6/6；正式与原生候选服务端离线类型检查均通过；Prisma 两项根 Skills 已同步（ORM Postgres 8.0.0-rc.25、CLI 8.0.0-rc.35）。Vite+ 517 个格式文件、358 个受检文件零警告错误，中文文案 385、Markdown 96，增量退出码 0。最终 HEAD `8310c986a1619a47b9b121d6e3db172b8d8f30cb` 仅两份脚本排版变化，按授权 Squash 合入 `63cdc5d9ff5fca03267a3a52d15cdb9189f3447f`。

本批新增发布关系查询只读探针与七项离线回归。协作容器 Node.js 22.16.0 实测 `node --test scripts/prisma8-native-query.cases.mjs` 7/7、`node --check` 新探针及核心脚本通过；三个远端 Git blob 与本地测试文件一致。离线回归覆盖 bigint、六字段逐项漂移、空关联、事件类型、显式读取差异及错误租户/工程拒绝。真实候选及隔离 PostgreSQL 仅位于维护者本机，真实查询、项目 Node 24、Vite+、中文文案和文档检查待验收。没有执行数据库写入、签名、迁移、重放、生成物覆盖或 Provider 切换。

### 2026-11-25 · 原生候选官方 Schema-only 验证入口

固定 Prisma 8 Skill 的 db verify 为独立诊断；--schema-only 跳过当前尚不存在的 Prisma 8 marker，只检查候选 Contract 对应的数据库结构。新增根目录白名单入口 pnpm run db:prisma8:native:schema:verify，仅使用独立原生配置和受限的本机 adui_scada_test，不接受通用 CLI 参数或 --db URL 命令行参数。包装器先复用现有只读目标 URL 守卫，再通过连接参数强制 default_transaction_read_only=on、5 秒 statement timeout、2 秒 lock timeout 和 search_path=public；密码不进入子进程参数。非验证命令删除测试库环境变量，保持离线 emit 与 Skills 列表离线。未使用 --strict，允许数据库保留不属于 Prisma 8 Contract 的 Prisma 7 历史元数据。CLI 模拟回归扩展为 8 项，覆盖命令顺序、目标白名单、只读会话参数、离线命令隔离及写入命令拒绝。当前仅新增入口与模拟测试，真实 Prisma 8 固定 RC 官方 verifier、Windows Vite+、文案和文档检查尚待维护者执行；未运行 verifier、签名、迁移、基线规划或任何数据库写入。

### 2026-11-25 · PR #216 结案与基线静态覆盖审查

维护者 Windows 实测 CLI 8/8、520 个格式文件及 361 个受检文件零警告/Lint/类型错误、中文文案 388 文件、Markdown 96 份、增量退出码 0。官方 verifier 实测读取 .artifacts/prisma8-native/contract.json，schema only (tolerant)，隔离库 URL 脱敏且显示只读会话参数，Database schema satisfies contract，退出码 0。远端最终 HEAD `adec9fa04873263ac35eef06b22974c24c460667` 与先前提交的差异为三份文件格式化，维护者日志未给出本机 HEAD；按授权合入 `647fd455d901d4786b2fb2c7b4d179290804d3f7`。这不等同严格目录等价或实际基线重放。

协作端直接读取合并提交中八份 migration.sql，按当前历史字面量 COMMENT ON 形状静态提取（非通用 SQL 解析器），确认 121 条注释语句覆盖 119 个不同对象：表 12/12、列 87 条对应 85 字段、索引 22 个，均含中文。permission 字段注释出现三次，最后一次来自 release_read_permission 迁移。两个带注释主键索引分别为 scada_tag_history_batches_pkey 和 scada_tag_history_records_pkey。现有目录查询明确排除 indisprimary，因此已有 20 个非主键索引目录及指纹不覆盖这两项；主键列检查不是底层索引检查。未来独立补充只读核验及负向回归定义见 ADR-0072；真实目录补充查询、离线基线生成、迁移包检查、新空库重放、全量 Windows 质量门禁均尚未执行。协作容器 Node 22.16.0，缺 pnpm/vp，GitHub 域名解析失败，无法在本地完整检出并执行 docs:check。本批仅文档审查，不新增运行时或脚本。

### 2026-11-25 · PR #217 合入与主键索引、精确中文注释补充核验

维护者 Windows `pnpm run docs:check && vp check` 实测 96 份 Markdown、520 个格式文件和 361 个受检文件零警告错误；增量退出码 0、git status --short 无输出，日志未单列本机 HEAD。PR #217 已按授权 Squash 合入 `c228eff92d12f9b643128d6020ef0af239efc43f`。

协作容器 Node.js 22.16.0：新独立补充判定核心和七项合成目录测试实际 7/7 通过，入口语法检查通过；核心 Blob `d36ab0e8e00217ae6a2ef973e528af359d2a88f1`、测试 Blob `d8b83185554eda152f715aa79e0c393042dd4dd4`、真实入口 Blob `28576419e50327d4c983f352613c6d0319d70fed` 均与本地验证文件一致。再次从合并提交真实八项 SQL 静态核对得到 121 条注释、119 个最终对象、permission 三次覆盖及两个主键索引准确文案。原预检增加三项测试定义，共十九项；七项补充测试及十九项预检测试纳入 ready，真实双库补充核验保持独立执行。未运行 Windows 全仓 Vite+、messages:check、docs:check、十九项预检回归或真实 PostgreSQL 双库专项；容器无 pnpm/vp 且 GitHub 域名解析失败。无真实补充指纹，不能宣布实际目录补充通过。保留旧指纹、原候选及两库，禁止签名、迁移、重放、DDL、生产接管。

### 2026-11-25 · PR #218 真实双库验收与独立离线基线候选门禁

维护者 Windows 验收前 HEAD `7e9362ef4bf6b62b2b1314946d62d21c4c80ed75`，预检 19/19、补充核验 7/7，Vite+ 523 个格式文件及 364 个受检文件零警告错误，中文文案 391、Markdown 96，增量退出码 0。真实两库补充核验原目录指纹 `73079d85974ddc9cbabf59741f2a4a94dd7bfff3d70a23bab27a7283456e8c52` 保持，主键索引 12、最终中文注释 119、补充指纹 `b7ce46a8e3a203dce7a63fc94bbf1a11d0244521b6efc697e64b1b1a34fd02ad`，MATCHED_REVIEW_REQUIRED、签名许可否、退出码 0。远端最终 HEAD `48b71dfd6b4ead3df51b5ea28bffbfca6bdc0e85` 相对此验收起点仅六份文件格式化；经明确授权 Squash 合入 `e98168711a1a52c0bba76adc6fe1ffcda3cd8076`。

协作容器 Node.js 22.16.0 对新增独立门禁执行 `node --test scripts/prisma8-native-baseline.cases.mjs` 的本地等内容文件，九项全部通过，退出码 0；核心及真实入口的 `node --check` 通过。测试使用临时隔离目录及模拟 CLI，实际启动 Node 子进程，不安装或执行真实 Prisma CLI，不连接数据库。核心 Blob `2ef2f72852c54f468d662b029845e8875d966dd2`、测试 Blob `2adadabfe8de7895bfc4d2bb0f3616f346370c77`、配置 Blob `e32064442ff4d63969f9c730cf1f7b95ef87297b`、入口 Blob `cabb8bfc75925533988ed8a303520ce20a9746f7` 已核对与本地文件一致。覆盖固定确认、环境变量白名单、拒绝已有目录和链接、版本/入口路径、真实模拟进程输出、保留原件及失败诊断、非新增操作、占位符、额外对象、空起点/目标/路径/快照异常。协作容器无 pnpm/vp，GitHub 域名解析失败，未执行完整仓库 Windows Vite+、中文文案、文档门禁、真实固定 RC 规划及独立配置类型检查；模拟结果不能替代固定 RC 的实际 JSON/路径/操作类形状。未取得实际迁移包、计划预览或迁移哈希，不能声称基线 DDL 或 119 项注释已经生成或验证。历史与两库保留，禁止签名、部署或 Provider 切换。

### 2026-11-25 · PR #219 实际 RC 离线规划与 E-144 修复候选

维护者真实 Windows：原离线 9/9、原生 9/9、运行时 6/6、Vite+ 527 格式/368 受检零警告错误、中文 395、Markdown 96、增量退出码 0，工作区干净。原真实规划包装器退出 1；按源码控制流官方子进程退出 0，原件复核和 plan.json 解析已完成。远端 612c63be1b7b0e149e98e15281aa1ae4cad0cc0a 相对初始 HEAD 711fb449 仅三份文件格式调整。

维护者上传原始 ZIP（SHA-256 55c1cc0c899095cdcdee3be8bd4e197592706e08b593dda302fa382bbd5b2af2）。实际为 kind=result、commandId=migration.plan、envelope.ok=true、exitCode=0、diagnostics=[]，envelope.result.ok=true/noOp=false、from=null、to=既有原生存储哈希；无 pendingPlaceholders 字段，源码无 placeholder 调用。46 项 additive，包含 1 schema、12 建表、20 非主键索引和 13 外键操作；预览文本统计 12 主键及 36 CHECK，六字段末次事件外键存在，未见 COMMENT ON。完整 JSON 深度相等，三项声明哈希一致。原始迁移标识 f2878cca953d47c94a4eca5b500165a1e623d49ef5a8a6c3e730ddf818bd24bd，原生 JSON 文件 SHA-256 850ef15fcfc0455491ba73f66419f42a394f963b1a99a02870bad5cae964cffa，计划文件 SHA-256 048606f3358a11647bc5abdac19bc516a2145a9e44ad33acf9cc9b54836ee360。上述标识仅记录实物，不代表迁移哈希独立重算、全部 DDL 语义或部署验收。

协作容器 Node.js 22.16.0 在原本地源码施加同逻辑修复（远端保留维护者格式）执行核心、入口语法检查及十二项回归，12/12 通过；独立解包原 ZIP，直接运行修正核心 inspectBaselinePackage，返回 BASELINE_ARTIFACT_REVIEW_REQUIRED、46、签名/部署许可否；计划与 ops 摘要及预览与执行语句逐项一致，声明三个哈希匹配，十个文件复验前后 SHA-256 均一致。未运行完整项目入口或真实 Prisma 子进程、Windows pnpm/vp/全仓中文及文档检查；必须在最新 HEAD 复验 12+9+6 项及 db:prisma8:native:baseline:review。未上传生成物到 Git，不执行 SQL、签名、重放、数据库变更或 Provider 切换。119 个注释仍缺失，非空发布样本及完整 DDL/依赖评审仍阻塞。

### 2026-11-25 · PR #219 结案与固定原生基线 DDL/注释文本审查

维护者 Windows 实测 12/12 基线、9/9 原生、6/6 运行时、Vite+ 527 格式/368 受检零警告错误、中文文案 395、文档 96、真实已有候选复验 46 项，目标、原文及迁移标识与原包一致，退出码 0。日志未单独打印本机 HEAD；远端最终 `fbe2fc2e370ab3cca807311fbb134a40022f5e0e` 相对 `21fcc5472fc0a91a283d924186ba8161fb50fbc8` 仅两份文件排版。经维护者授权 PR #219 Squash 合入 `55688fe7e261bdade6f7f72cb80329d31b1d478b`，E-144 关闭。

协作容器 Node.js 22.16.0 新增 DDL/注释文本回归 8/8，核心语法检查通过。新模块 Git Blob 9e7198de6a190431398e0cdc07e1ad2fb1872d03、测试 Blob fd59ce2feb90cdbd01ff83e42d6676cc6143c904 与实际本地执行源码一致；复用本地此前已验证的注释提取模块等逻辑源码。直接读取维护者上传原 ZIP（SHA-256 55c1cc0c899095cdcdee3be8bd4e197592706e08b593dda302fa382bbd5b2af2）解包的独立副本，十文件 SHA-256 全部匹配，46 项 execute SQL 与根据原生 IR 独立构造的全文逐项匹配，统计 12 表、85 列、12 主键、36 CHECK、20 非主键索引、13 外键；仅篡改临时副本 stderr 一文件后拒绝、恢复后十文件再次匹配，原 ZIP SHA-256 不变。原包无 COMMENT ON。

协作端另从当前合并提交实际读取八份历史 SQL，按顺序提取 121 条 COMMENT ON，permission 三次覆盖，最终 119 项（12 表、85 列、22 索引）。使用 UTF-8 SHA-256（已用空串和 abc 标准向量校验的独立实现）计算八份原文及按对象键字典序、public 限定、LF 结尾的 119 条最终注释审查文本；文本 14907 字节，SHA-256 为 06a47418f3477c263cb19c7a3550a6be3810a4ffd9c22afada7ecd28f6322fb7。用实际原生 IR 的合成注释字典在 Node 核对 119 项对象覆盖；尚未在完整仓库用真实历史 SQL 运行新集成入口，不将独立提取和局部实测冒充完整 Windows 专项。新测试纳入 ready，真实固定包专项不纳入 ready。协作环境无 pnpm/vp 且无法完整检出，Windows 最新 HEAD 的 8/8、12/12、Vite+、中文、文档、DDL/注释集成入口仍待实测。

固定原包字节指纹检查不是官方 migrationHash 算法重算；全文对照不是 PostgreSQL 解析、数据库目录证明、预/后置检查语义或依赖解析证明。未执行迁移源码、自发射、SQL、写库、签名、部署或 Provider 切换。

### 2026-11-26 · PR #220 合入与中文注释独立自发射候选

维护者已提交格式调整 d82078733318d722a1fe5607784966e3c7854fde 并明确授权，PR #220 Squash 合入 66dd3bb6aff59ed158f9373d5e63041bda65d40c。此前 Windows DDL 8/8、基线 12/12、Vite+ 370 个受检文件零警告错误、Markdown 96 份通过，真实原包及 119 项文本审查退出码 0；未将历史验收记录冒充合并 SHA 的重新执行。

协作容器 Node.js 22.16.0 执行新增纯逻辑测试 8/8、核心与测试及自发射包装器 node --check 通过。核心 Blob 7a1ced4c5d6d0515dd20bb7632ea5d02222dbbe5、测试 Blob a4c5290e19b08715cd02d43d3d233e3917a97bae、包装器 Blob 772782980788f43fff02c71e381532e02c8a701f 均与本地测试或语法检查文件一致。另从维护者上次 Windows 注释审查日志提取 119 条真实 COMMENT ON 文本，SHA-256 06a47418f3477c263cb19c7a3550a6be3810a4ffd9c22afada7ecd28f6322fb7，实际转换得到 85 字段、22 索引、12 表操作。测试覆盖 SQL 字面量、对象限定、拒绝非法输入、脚手架锚点、干跑输出、原 DDL 全字段与注释操作、元数据及重复标识。测试夹具不是官方实际迁移源码或实库结果。固定依赖未安装，协作容器无法直接检出仓库，未运行真实 self-emit、migration check、集成入口、Windows Vite+、全仓文案及文档门禁；真实候选产物与新 migrationHash 均未获得。保留原包及历史，不连接数据库、签名、部署或切换 Provider。

### 2026-11-26 · PR #221 Windows 首次增量验收通过，真实脚手架门禁失败（E-146）

维护者 Windows HEAD 87cade6f47db3bcd13a53f05f183ce108b89289a，8+8+12=28 项测试通过，Vite+ 533 格式/374 受检零警告错误，中文 401 文件、Markdown 96，增量退出码 0。真实入口十文件、46 项 DDL、119 项注释及原有指纹匹配；脚手架固定文本匹配拒绝，退出码 1，未启动 self-emit。远端维护者已提交格式调整 2ed5199726d95b8a8cc21e57a0186930b9f324dc。原包与历史保留。

本次在该格式化版本上修复 E-146，改用已存在的 TypeScript 语法树，只在原导入与数组最后节点插入文本，原操作表达式逐字对照，保持固定文件指纹、原操作、目标及官方自发射门禁。协作容器 Node 22.16.0、TypeScript 5.8.3 对同逻辑本地代码实际执行 10/10 及语法检查；新增排版变体与错误结构回归。未取回原 ZIP migration.ts，具体失败断言未知；未运行固定 RC、仓库 TypeScript 6、Vite+ 全仓及真实集成入口。需 Windows 复验，不得根据合成测试宣称 165 项实际生成。

### 2026-11-26 · PR #221 Windows 真实自发射验收关闭，独立候选部署前离线复验

维护者在 f4f134dd0a7772f57963d9ba8f8e85d01ac1874e 实测注释 10/10、DDL 8/8、基线 12/12，Vite+ 533 格式/374 受检零警告错误、中文 401、Markdown 96，增量退出码 0。真实候选成功完成干跑、自发射、165 项完整比较及官方 migration check，原包十文件、历史迁移和正式契约不变；新迁移标识 e6b95ed88834dce3f6448445a5ba12a00ba34c8e5c68f4335751659b15a77f17，COMMENTS_EMITTED_REVIEW_REQUIRED，退出码 0。远端最终格式提交 47d2d5fe137e1cc58076f0b9243584edf49bb454 核对仅两个脚本排版；维护者授权后 PR #221 Squash 合入 6dd53088aac7b48a7a76f37c594e6d176c65c1b0，E-145/E-146 关闭。

本批增加既有独立候选只读复验：固定真实新迁移标识与已验收配置 SHA-256，严格十四文件和目录清单，拒绝链接、硬链接、越界及额外对象；从原包重新构造源码和 119 项操作、检查原 46 项及整个 manifest，复验已保存干跑与完整性成功封装。实际入口再运行官方 dry-run 和 migration check、逐阶段核对原包和候选字节不变；输出路径、长度、逐文件 SHA-256 与独立证据指纹，原始诊断不输出正文。Node 22.16.0 / TypeScript 5.8.3 协作容器七项合成文件系统与逻辑测试实际 7/7、两份新增模块语法检查通过；核心 Blob b73744f3e3a67a79d7ab188e3f633d47af710f27、测试 Blob 60ca8c3811abf142d125118cf343c18f9639d448 与实测源码一致，复用本地同逻辑的已验收注释模块。配置 Blob 825eba5dba88608ae8cbb1b787d4e03086077eb4 与远端一致。未取得真实新候选十四文件、未在固定 RC 下执行新增只读入口、未运行 Windows Vite+ / 全仓中文及文档检查；新的证据指纹不能预填。此次不连接数据库、未创建第三座隔离空库或编写部署执行入口，签名和部署许可均否。

### 2026-11-26 · PR #222 真实候选复验结案与第三座专用空库只读门禁

维护者 Windows HEAD 9f4ec0e1787c9e1c4af7afa690468395cabcad71 实测候选 7/7、注释 10/10、DDL 8/8、基线 12/12，共 37/37；Vite+ 535 格式/376 受检零警告错误，中文 403 个文件、Markdown 96，增量退出码 0。真实原件十文件及十四文件候选、165 项完整操作、官方再次 dry-run 与 migration check、字节不变检查通过，证据指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e，CANDIDATE_PREFLIGHT_REVIEW_REQUIRED，退出码 0，工作区干净。远端最终 bda0dd823417af24bf99280c6d747757099b9df8 核对仅三脚本排版变化，维护者授权后 Squash 合入 4212160faabec482963b071bff5b34e1e06d3f50。

本批从维护者真实 JSON 输出逐项录入十四份文件的路径、长度、SHA-256、配置哈希及迁移标识；协作容器 Node.js 22.16.0 独立重算清单的规范 JSON SHA-256 与上述实际指纹一致，新增八项 Node 测试实际 8/8，核心及测试语法检查通过。核心 Blob c21254f7418f916dcb4010734b172a14eba5378a、测试 Blob e7c4baee8facd967df8e3bc6babb0cec23e9c78b、证据清单 Blob 2e3a973c51d98899023338d008947eec5dbc28c9 与本地实测文件一致。测试使用明确标记的合成凭据和模拟 pg 客户端，覆盖证据漂移、连接目标、参数、事务与所有者/必要权限、23 类目录与其他会话检查、连接/查询/回滚/关闭失败。不是实际 SQL 或实库验证。未在协作环境执行真实固定 RC、完整 Windows Vite+、中文文案、文档检查及新预检入口，未创建或连接第三座数据库。第三座名称暂定 adui_scada_fresh_prisma8_native，真实存在性、数据库所有者及目录检查结果待维护者单独确认。部署执行、签名及正式接管仍禁止。

### 2026-11-26 · PR #223 首次 Windows 验收与 E-147/E-148 修复

维护者实际 8+7+10+8+12=45 项测试通过，Vite+ 538 格式/378 受检，0 错误、2 条 eslint(no-control-regex) 警告，中文 405、Markdown 96，增量退出码 0。真实独立候选复验 14 文件、165 操作，固定证据指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 一致，官方再次干跑和完整性检查退出 0；真实第三座空库入口随后仅显示通用只读查询失败、退出 1，未取得实际失败阶段或 SQLSTATE。远端维护者格式提交为 0fb52919af843e2511f84caf542f27a56a5d1c2c。

本补丁保留固定原包、独立候选、SQL、连接保护及只读边界，仅以 charCodeAt 等价替代两处控制字符正则，增加连接/事务/边界/目录/回滚/关闭固定阶段和已知 SQLSTATE/网络错误码脱敏分类。Node.js 22.16.0 真实完整专项 10/10，两个模块 node --check 通过；本地三份文件 Git Blob 分别 8393fec0fc3dedd504a3b7f5eeef51e2c1382bf1、9c60881b6aad355bba3c3525ce1b837c64071cda、6de926fef297190822192df32cf7aa5e8f9d6fc6，与待提交树完全一致。未运行本机 PostgreSQL、固定 RC 新集成入口或 Windows Vite+ / 中文 / 文档复验，真实故障根因尚未确认。此次无数据库创建、写入、重置、签名或部署。

### 2026-11-26 · PR #223 第二次 Windows 验收与 E-149

维护者 Windows 五组专项 47/47，Vite+ 538 格式/378 受检，0 错误、1 条 typescript(no-useless-default-assignment) 警告，中文 405、Markdown 96，增量退出码 0。E-147 原两条控制字符正则警告已消失；不能据退出码 0 认定零警告。修复仅调整预检测试模拟的可选错误码参数及元组类型，原十项测试、固定十四文件证据及数据库 SQL 不变。协作容器 Node.js 22.16.0 模拟函数独立回归 2/2（覆盖未提供错误码及九组显式错误码）、语法及 TypeScript 5.8.3 局部 JavaScript 类型检查通过，不是完整仓库专项或 Windows Vite+ 复验。

维护者已明确授权创建本机第三座专用空库 adui_scada_fresh_prisma8_native；尚无实际创建或新预检结果。仅允许在确认目标实例、角色、同名数据库不存在后新建独立 UTF8 空库；已存在则不重建、不清理、不修改所有者。创建后仍需用明确专用连接执行既有只读门禁，确认 23 类目录、固定证据及回滚关闭，签名和部署许可均否。E-148 实际失败原因待真实脱敏诊断，PR #223 保持 Draft。

### 2026-11-26 · PR #223 真实预检结案及原生独立迁移候选

维护者在精确 HEAD f1c6b7cbaeb27a232413560c42b8811cba096cdc 实测 47/47、538/378 零警告错误、中文 405、Markdown 96、增量退出 0；真实 PostgreSQL 170011 第三座专用库 23 类空目录检查通过，官方再次干跑及完整性检查、固定十四文件指纹不变，回滚关闭，退出 0，工作区干净。按明确授权 Squash 合入 2f8b692a8284f2eab182b5a44155bebaeff1c696。维护者同意第三座专用库迁移。

新增固定 RC 专用迁移配置及独立包装入口，保留原离线配置和候选字节；仅接受唯一预览或迁移确认参数，复用预检 URL 白名单和固定 CLI 解析，凭据仅在白名单子进程环境传递。先复验原件、官方干跑、空库及唯一在线迁移边，再在应用前重新预检；仅执行 db migrate --to 固定目标 --no-advance-ref，禁止签名、策略覆盖及自动重试。应用后要求官方成功结果、目标标记、官方 db verify、剩余路径为空及原件不变。上游当前实现的机器结果字段用于严格候选门禁；固定 RC.35 真实在线机器响应尚未取得，形状不符立即停止，写入调用后若失败视为状态待查。五项离线测试定义，协作环境无 pnpm/vp、仓库检出及维护者 PostgreSQL，完整测试及真实预览/迁移均待执行。业务库、两座旧库及正式 Provider 不变；不代表实际数据库物理结构、注释和约束负向验证已经完成。

### 2026-11-26 · PR #224 真实在线预览通过，实际原生迁移失败（E-150）

维护者 Windows 六组 52/52，Vite+ 542 格式/382 受检零警告错误、中文 409、Markdown 96，增量退出 0、工作区干净。远端 87b8e4d43144fda3e1118e43856bed395b63c4f1 相对 7b5256870c78d73d8367feb6638af23cbd3b6d24 仅两脚本格式化；日志未单独打印本机 HEAD。实际在线预览唯一固定空起点边及十四文件指纹一致，退出 0；真实写入前再次空库预检通过，官方独立迁移子进程未确认成功，包装退出 1，未进入应用结果/官方 verify/剩余路径校验。无官方原始错误码或实际数据库回滚证据。

本补丁冻结再次迁移入口，新增只读恢复检查、固定进程退出码和白名单诊断，拒绝原始敏感异常输出。恢复报告只读统计业务目录、注释数和 marker/ledger 固定匹配计数；无表及标记时另外执行原 23 类空库检查；不将数字一致视为全结构或语义等价。Node.js 22.16.0 对与远端 Blob 一致的核心 bfd14ffc327b058eec860b74bcfa776bd35d3046 及测试 b9a779585572c8b6213b4ad6366def6098b021fd 实际语法及 6/6 模拟测试通过，复用既有本地源码摘录；新入口、实际 SQL/固定 RC 元数据形状、Windows Vite+ / 中文 / 文档待复验。未再次连接或写入维护者数据库，禁止自动重试、清理、签名和正式接管。PR #224 保持 Draft。

### 2026-11-26 · PR #224 恢复验收结案与一次性诊断候选

维护者 Windows 七组 58/58、Vite+ 544 格式/384 受检零警告错误、中文 411、Markdown 96，增量退出 0、工作区干净。第三座 PostgreSQL 170011 真实恢复检查退出 0，九类业务目录及注释计数均零，无 marker schema、marker、ledger 或旧迁移表，严格空库 23 类通过，固定十四文件指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 不变。按明确授权 PR #224 Squash 合入 0ffb6672134c4676da31970d74b9bf7f7462bf89。Docker 实测 postgres:17-alpine 健康；现有四小时错误日志未提供可关联首次官方写入失败的错误码，最后目标库不存在错误早于成功预检，不据此推断实际迁移失败原因。

新候选保持旧确认冻结，新增单独显式一次性确认；依然执行原件、固定 RC/Provider、空库、唯一在线边及再次空库预检，在官方迁移调用前以独占创建方式登记独立尝试记录；记录已存在、路径异常、指纹变化或无法写入即拒绝。记录不含凭据且位于候选目录之外，不自动删除。扩展固定官方直接错误封装识别，保留原命令匹配、白名单及成功条件，不输出摘要、原始异常、连接串或任意元数据。Node.js 22.16.0 新核心 Blob d026bd03d3e8ae4833b3641080bc912413461d99 与测试 Blob 610e0bd261a5e01d029ddd73c034732bd24e9ba2 本地一致，语法检查及独立五项测试 5/5；另对现有诊断函数同逻辑摘录做三项直接/包装/错命令及脱敏断言通过，不等同完整恢复专项。Windows 合并后完整专项、Vite+、中文及文档未运行；实际 RC 诊断与迁移仍待维护者单独确认执行。禁止自动重试、删除记录、重置、签名、改动旧库、正式 Provider 切换。

### 2026-11-26 · PR #225 真实诊断与严格结构只读对照候选

维护者在 HEAD `240d70a3a2fbb3efeb43257ac1bb874d594bd75c` 开始 Windows 验收，恢复 12/12、迁移 5/5、空库预检 10/10（合计 27/27），Vite+ 546 格式/386 受检零警告错误、中文 413、Markdown 96，增量退出 0，工作区干净。最终 HEAD `ef8782371e3aaa0f56d557d3772ccc88e6db6ac3` 相对验收起点仅一份测试排版；经维护者授权 PR #225 Squash 合入 `9a8bfe5bb630c0c2dbb8b2df1c505f33d0948664`。真实一次性执行两次空库预检、唯一在线路径及固定证据核对通过，独占尝试记录已登记；官方迁移退出 2、诊断 `MIGRATION.SCHEMA_VERIFY_FAILED`，包装退出 1。随后真实第三座库 PostgreSQL 170011 只读恢复退出 0，九类目录及注释计数均零，无 marker schema、marker、ledger 或旧迁移记录，严格空库 23 类通过，十四文件指纹 `02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e` 不变。该证据不证明实际迁移成功或全部回滚过程。

已核对固定 PostgreSQL Provider v8.0.0-rc.25 上游源码 `packages/3-targets/postgres/1-target/src/core/migrations/runner.ts`（https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/1-target/src/core/migrations/runner.ts）：app 空间在执行计划后、提交事务和更新 marker/ledger 之前，以同一 driver introspect 并调用 verifySchema，默认 strictVerification 为 true；失败携带 meta.schemaIssues。既有 #216 是宽容 schema-only 对照，不能代替迁移严格验证。尚未确认固定 CLI rc.35 是否覆盖默认选项，也未保留此次 schemaIssues 具体内容，严格模式只是待验证的差异假设，不得认定历史登记、中文注释或某一约束为根因。

本批冻结原确认和已消耗的单次恢复确认（无论本地记录是否存在），保留一次性记录和原件。只在既有 CLI 白名单新增 `db native-schema-verify-strict`，映射固定 `db verify --schema-only --strict --json`，复用原生配置、原 adui_scada_test URL 守卫与 PostgreSQL default_transaction_read_only、超时和 search_path 参数；不扩大允许库名，不运行任何写入，不改第三座库、候选、历史、正式 Provider 或依赖。严格 JSON 是官方机器输出，仅供维护者在本机提取诊断码、结构路径和差异类别，不分享原始输出、凭据、任意元数据或业务值。严格对照可能返回历史 Prisma 7 登记等未声明对象，不能据此推断第三座库实际失败点，也不应删除对象、放宽验证或签名。

协作容器 Node.js 22.16.0 核对 CLI Blob `16308a36bfddaf90380afc42000c155b853f7aff` 及现有 URL 守卫 Blob `3a84f36578e21973f9f1c4fe6a60e391e80fd32b` 与本地一致，CLI 语法检查通过；独立模拟子进程 5/5（严格参数与根 cwd、只读选项、退出码，宽容行为保持，非法目标/选项、附加参数/写命令拒绝，离线环境隔离）。首次局部测试受 Node 22.16 默认未启用 TS 类型擦除影响为 3/5，使用 NODE_OPTIONS=--experimental-strip-types 后 5/5；不是 Windows Node 24 仓库九项回归，不是固定 RC 实际结构验收。Windows CLI 9 项、恢复 12 项、迁移 5 项、空库 10 项及 Vite+、中文、文档与真实严格对照尚待维护者执行。

### 2026-11-26 · 严格控制库验收及执行检查条件离线评审候选

维护者 Windows 实测 CLI 9/9、恢复 12/12、迁移 5/5、空库 10/10，共 36/36；Vite+ 546 格式/386 受检零警告错误、中文 413、Markdown 96、增量退出 0、工作区干净。固定 RC 与两份 Contract SHA-256 通过；历史验收库真实宽容及严格 schema-only 均退出 0，严格官方机器结果 True。日志未单独输出本机 HEAD，远端 PR #226 HEAD ac0b7abad8094b0ce38036f1fe5a2a234709cbd7，经明确授权 Squash 合入 5797d5388eac7b531ae13e51e0b336ef770bf460。仅确认控制库结构符合契约，不证明第三座库迁移后的实际目录或失败原因。

固定 Provider rc.25 Runner 源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/1-target/src/core/migrations/runner.ts 的 applyPlan 在 postcheck 和幂等检查均启用时先执行 postcheck；非空且全部满足则跳过该操作，否则继续执行 precheck、execute、postcheck，随后 app 空间整体 schema 验证。已有 DDL 对照只验证 execute 文本，并未分析真实 precheck/postcheck 参数及是否可能提前满足。此为调查方向，不能断言实际发生过跳过，也不能把空检查或相同检查判定为故障。控制库严格验证已通过，不再把宽容/严格差异单独作为根因。CLI rc.35 实际参数、真实失败 schemaIssues 和失败瞬时结构仍缺证据。

新增固定离线执行检查评审入口，仅校验已安装 CLI/Provider 版本及入口路径，不启动 CLI，不创建连接或子进程。复用固定原包十文件、独立候选十四文件、离线配置指纹门禁，读取候选 ops.json 后按已验收清单再次核对长度及 SHA-256；检查 46 项结构与 119 项注释顺序边界、唯一标识、additive/postgres/单 execute、precheck/postcheck 形状；导出结构操作的检查 SQL 和参数及缺失/相同检查标识，注释仅统计覆盖，不导出注释 SQL/参数、执行 SQL、任意元数据或连接凭据。输出前再核对原包和候选。不执行 SQL，不写任何候选或数据库，不授权签名、部署或再次迁移。报告是静态证据，不代表真实执行或 PostgreSQL 结构验证。

协作容器 Node.js 22.16.0 三份新增源码 node --check 通过，四项独立模拟测试 4/4；实际远端源码 Blob 与本地一致。未获得维护者本机固定候选原文，未执行真实离线入口、完整 Windows Vite+、中文和文档检查；不能宣称真实 165 项提取成功。

后续须在 Windows 检查四项定向测试及 Vite+、中文、文档，并使用原候选运行只读入口；仍禁止重复迁移、签名或切换正式 Provider。

### 2026-11-26 · PR #227 验收及固定迁移快照直接结构评审候选

维护者 Windows 实测 PR #227：执行检查 4/4、DDL 8/8、候选完整性 7/7，共 19/19；Vite+ 549 格式/389 受检零警告错误，中文 416，Markdown 96，增量退出 0，工作区干净。真实固定离线报告退出 0，十四文件指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 不变，46 项结构、119 项注释，缺前置 1、缺后置 1、相同前后 0，状态 EXECUTION_CHECK_REVIEW_REQUIRED。日志未打印具体操作标识或报告全文，不能断言两项为同一操作或判定实际发生错误跳过。日志未单独打印 HEAD；远端唯一 HEAD 8328529cd078bfb6ff37df206c426ca864c0dcd5，经明确授权 Squash 合入 46d9e0e757d1ad46c3b88f302f012612da4356f0。

新增上游证据：v8.0.0-rc.25 标签的 CLI 共享源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/control-api/operations/run-migration.ts 在 perSpaceOptions 显式传入 strictVerification: false，不能继续将 Runner 默认 true 当作实际迁移参数；此标签 CLI 源码不等同维护者已安装的 CLI rc.35，后者实际选项仍未核实。相同标签的 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/control-api/operations/db-verify.ts 使用 collectAggregateNamespaces(aggregate) introspect，再按空间 verify；而 Runner 使用 destinationContract 直接 introspect/verifySchema。Provider 公开控制入口 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/9-facade/src/exports/control.ts 与 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/control-api/client.ts 的 schemaVerify 使用完整反序列化契约直接 introspect/verifySchema。该差异值得对照，但不证明第三座库失败由聚合或非严格模式导致。

新增固定直接只读入口，锁定 CLI rc.35/Provider rc.25 及原包、十四文件，核对唯一迁移目标快照与候选根契约的文件哈希和 JSON 深度相等。仅复用 adui_scada_test URL 守卫并进一步限定 127.0.0.1:15432、非空凭据及固定只读启动参数，不接受额外命令行参数；以公开 createPostgresControlClient、connect、schemaVerify、close 顺序执行宽容及严格两种直接验证。结果仅返回严格标志、真假、问题与警告计数及契约声明范围内脱敏路径；目标存储哈希、strict 及结果形状不一致即失败。连接、验证或关闭异常不回显原文；关闭后再核对证据。该公开 API 不暴露连接内独立 SQL 查询，因此只读启动设置由 URL 和 sessionSettings 固定，不声称已在同一事务查询 read_only 或复现失败瞬间；禁止并发 Schema 变更。未连接第三座库，不调用迁移、签名、自定义 SQL 或写入，不修改原包、候选、历史、依赖或正式 Provider。

协作容器 Node.js 22.16.0（显式 --experimental-strip-types）三份新增源码语法检查通过，四项模拟测试 4/4；核心 Blob 27975369355abf757ea8df78a72988a9b7716fc3、测试 045165935ef3c738f4e2ec1238018b6852a850f7、入口 2b00d373fe1a5b39e80a95ecbc516f585ecf5d9a 与本地一致，既有 URL 守卫 Blob 3a84f36578e21973f9f1c4fe6a60e391e80fd32b 一致。协作容器无固定 RC、真实候选、数据库、Vite+ 或 pnpm；未执行实际直接入口、完整 Windows 格式/Lint/类型、中文及文档检查。首次实现的 finally 直接抛出关闭异常可能覆盖原失败，提交前改为保留两个固定阶段原因并再次通过同四项模拟；不得以模拟代替真实 RC。

后续真实验收仍仅在历史库进行，原迁移冻结不变。

### 2026-11-26 · PR #228 真实直接结构验收及 E-152 修复候选

维护者 Windows 实测 PR #228：直接结构 4/4、执行检查 4/4、候选完整性 7/7，共 15/15；Vite+ 552 格式/392 受检，0 错误、1 条 eslint(no-unsafe-finally) 警告，中文文案 419、Markdown 96、增量退出码 0，工作区干净。日志未单独打印本机 HEAD；远端 b7d5bcd0e607485e75d11fd880447ea0bc8b0105 相对交付 HEAD ea5cb8760751cf60078e46e291500dd9710f0303 为三份源码排版提交。真实历史验收库 adui_scada_test 的直接宽容与严格验证均 ok=true，issueCount=0、warningCount=0、issuePaths=[]，退出 0，十四文件证据指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 不变，状态 DIRECT_SCHEMA_REVIEW_REQUIRED，签名与部署均 false。这里的数据库结构警告为零不等于 Vite+ 零警告。

维护者从已存在的离线报告提取出 missingPrecheck 与 missingPostcheck 均仅为 schema.public，identicalChecks=[]。该项为已验收的 CREATE SCHEMA IF NOT EXISTS public（实际 SQL 使用双引号）；Runner 的空 postcheck 不会触发预满足跳过，其余 164 项均具备前后检查。不能据此确认实际执行情况，也没有证据将该项视为失败根因。历史库聚合、直接两种路径各自宽容与严格均通过；未复现失败事务内目录，仍无第三座库原始 schemaIssues，CLI rc.35 实际选项仍未核实。

最小修复：E-107 同类复发。入口原 finally 中直接 throw 违反 no-unsafe-finally，且证据复核失败会覆盖先前验证或关闭失败。将成功与异常路径统一交给 runLockedDirectSchemaReview：先等待原只读验证及关闭，捕获既有脱敏诊断，再独立复核固定指纹；指纹不同或复核异常都记录固定中文原因，最后在普通控制流汇总抛出，不在 finally 内改变控制流。成功或失败均执行证据复核，双重失败不输出成功 JSON、不掩盖原始脱敏阶段，不回显第三方异常。保持原 CLI 参数、连接白名单、超时、只读设置、快照、候选、输出格式、退出码 0/4/1、签名及部署冻结。

协作容器 Node.js 22.16.0 使用与远端当前三个源码及 URL 守卫 Blob 字节一致的文件进行修改；真实执行三份新增修改后源码 node --check 与 node --experimental-strip-types --test scripts/prisma8-native-direct-schema-review.cases.mjs，7/7 通过（保留原 4 项并新增 3 项：关闭后复核及保留不匹配报告、成功验证后指纹变化/读取异常阻断、验证与关闭失败同时证据异常的汇总脱敏）。修复后核心 Blob 5f46984ef13c58344eff20f018434d6301c2e96b、测试 13fd48c16052cddb7fb13ce01f5a11b185b42023、入口 9da69724fd8834e1d4a76008426ef49da93cc8b4 与本地相同。容器没有完整仓库、固定 RC、真实数据库、pnpm 或 Vite+，修复后的 Windows 格式、零警告、文案、文档及真实入口尚待复验；不冒称已经消除全仓警告或迁移成功。

### 2026-11-26 · PR #228 合并及原生迁移结构失败离线诊断候选

维护者在明确打印的 HEAD c10e154cb38170b4c58fa4ab9917a089e5bdadb6 实测 PR #228 E-152 修复：直接结构 7/7、执行检查 4/4、候选完整性 7/7，共 18/18，Vite+ 552 格式/392 受检零警告错误、中文 419、Markdown 96、增量退出 0，工作区干净。按明确授权 Squash 合入 3bfb92229980f5f46a1f7c9244d4e3c59ff83d4c。E-152 静态质量与模拟保护复验关闭；修复前真实历史库直接验证两种模式均通过，但此次日志未包含修复后的真实数据库复验，不重复登记为新的数据库实测。

固定 Provider rc.25 上游 Runner 源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/1-target/src/core/migrations/runner.ts 在事务内结构验证失败时返回 MIGRATION.SCHEMA_VERIFY_FAILED 并携带 meta.schemaIssues；CLI 共享源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/utils/runner-failure-error.ts 将 failure.meta 保留在 CLI 错误对象。上游 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/1-core/framework-components/src/control/schema-diff.ts 的 issueOutcome 明确从 expected/actual 是否存在派生 not-found、not-expected、not-equal；解释类别仅为 differs、possibly-equivalent。固定 CLI rc.35 的最终 JSON 序列化仍须实测，不能将 rc.25 标签共享源码认定为安装包完整实测。现有迁移包装器在内存捕获 stdout/stderr 后仅输出白名单错误码；一次性尝试记录只含范围和指纹。仓库代码未持久化原始 schemaIssues；不能确认维护者是否另有原始机器输出，也不能从恢复后空库反推失败时具体差异。

新增只读离线诊断解析器：只接受已有机器诊断的标准输入，16 MiB 上限，匹配唯一 db.migrate 结构失败封装，兼容直接错误、逐行事件最终错误及最终诊断数组；命令、严重度和结果状态矛盾、重复或畸形结果拒绝。仅输出契约白名单结构路径、由 expected/actual 存在性派生的类别、两种已知解释类别和数量，未知路径脱敏，不输出节点原值、摘要、解释正文、凭据、连接串或任意元数据；缺失列表与空列表分别用 null 与 0 表达，均不代表零差异通过。入口复用原包/固定十四文件门禁，另核对候选 contract.json 长度及 SHA-256，复用已有路径白名单，输出前复核固定证据。离线入口不认证日志来源，不调用 Prisma CLI、数据库驱动、迁移、签名或任何写入；不能通过旧错误码重构丢失的具体结构差异。退出 0 仅表示取得非空合法脱敏差异，4 表示唯一失败但缺少具体差异，1 表示输入或证据拒绝。所有报告 signingAllowed 和 deploymentAllowed 均为 false；旧迁移入口及写入冻结门禁不变。

协作容器 Node.js 22.16.0 实际执行三份新增文件 node --check 及 node --test scripts/prisma8-native-schema-failure-review.cases.mjs，7/7 通过；覆盖三类差异、逐行及最终错误/诊断数组、缺失或空列表、命令/严重度/结果状态冲突、重复封装、畸形数据及输入数量/大小限制。核心 Blob a90b88abba2f3a63554512206a756be402b20ea2、测试 Blob 515b710723eb2cc6318d6239eccd35582872c4e6、入口 Blob 00045f5532d1dd1741facd7b0d1a08975a69c335 与实际本地检查文件一致。现有直接结构路径白名单仅增加导出，未改变其逻辑。容器无完整仓库、固定 RC、真实候选、原始失败机器输出、pnpm 或 Vite+；未实际运行固定候选离线入口、完整 Windows 质量链或数据库。不得宣称真实失败诊断已恢复、具体根因已确认或原生迁移成功。

下一阶段隔离复现方案（仅提议，尚未获得单独数据库操作授权）：保留第三座库、一次性尝试记录、历史验收库、参考库和固定原件。使用完全独立的本机临时 PostgreSQL 实例，选择未占用的专用回环端口、独立数据卷、专用库及一次性凭据，不继承现有容器卷、数据库连接串、根 .env 或其他服务网络。优先核对与既有 PostgreSQL 17.11 相同的实际镜像摘要及环境，不擅自升级。使用候选的独立只读来源副本，核对 CLI rc.35/Provider rc.25、十四文件证据和唯一空起点迁移边；任何执行入口须另行评审连接白名单、实际库/角色/版本、严格空库门禁及一次性授权。仅在明确批准的独立实例执行一次官方原生迁移，捕获官方机器输出，失败时在丢弃原文前提取脱敏 schemaIssues；成功也仅作隔离复现结果，保留现场并停止。若无法取得具体结构差异，再单独评审同一事务内逐项 DDL、目录读取与回滚的实验，而不是继续重复历史库验证。禁止自动创建、重置或清理数据库，禁止重试第三座库、改动正式 Provider、签名、发布或推进引用。本批未实现或执行任何新的在线复现入口。

## 2026-11-26 · 第四座独立实例真实创建与取证入口待验收

维护者日志：PR #229 四组 33/33、Vite+ 555/395 零警告错误、中文 422、Markdown 96、增量退出 0；未打印本机 HEAD 或工作区状态，PR 已合并 68e9cf856d6f8d95b0cea84f69c8cd073c7fb29c。之后真实离线候选复验 0，10 原件、14 候选、165 操作及固定 SHA-256 匹配，官方干跑与完整性检查通过。维护者明确授权并创建第四座独立实例，实测 127.0.0.1:15433、adui_scada_fresh_prisma8_repro、adui_scada_native_repro、PostgreSQL 170011；独立容器、卷、网络与实际镜像 ID 已提供。尚未运行迁移。

新代码定义八项隔离门禁/记录/两路解析/加密回归及两项第四座身份预检回归，Windows 零警告、文案、文档、真实固定 RC、Docker 和 TCP 联合检查均待执行。真实实验必须在这些离线质量门禁通过后人工运行一次；不可删除候选副本或尝试记录以获得重试。成功或失败均保留现场，报告未确认成功不等于回滚证明。捕获文本有进程超时和缓冲上限；进程中断时可能不完整，不允许分享原始内容或凭据。签名、正式接管及前三库迁移继续冻结。

协作容器 Node.js 22.16.0 实际执行新增隔离门禁核心、测试及既有诊断解析器的 node --check，随后 node --test 新增八项全部通过，退出 0；最终核心 Blob b4f0f67c1b6e902fe5c2a1c6f019f88de0d78ff3、测试 Blob bd3fd7dbdf6ff3acaaa78545e953dc7745cfbd13、既有解析器 Blob a90b88abba2f3a63554512206a756be402b20ea2 与本地实测文件一致。此次容器没有完整仓库、固定 RC、Docker、PostgreSQL、pnpm 或 Vite+；两项新增第四座空库回归及完整原空库专项、入口配置、真实命令、中文和文档门禁尚待 Windows 验收。单次真实迁移不得与离线回归混为一谈。

## 2026-11-26 · PR #230 增量验收及 E-153 暂存检查修复候选

维护者 Windows 六组专项 8+12+7+5+7+12=51/51，Vite+ 559 格式/399 受检零警告错误，中文 426、Markdown 96，增量退出 0。五份文件经格式化后处于暂存状态，真实执行指令在工作区干净保护处停止，未启动复现入口、未执行迁移或消耗单次授权。JetBrains 提交时共享 staged 检查五份文件，独立迁移配置 process.env 报 TS2591，提交 Hook 退出 1，故 PR 尚未完成提交质量验收。

仅在 apps/server/prisma8-native-repro.config.ts 顶部增加文件级 Node 类型引用。协作容器 Node.js 22.16.0 / TypeScript 5.8.3 在 types=[] 与模拟 Prisma 模块声明夹具中，原配置 Blob d2c867d9c56e7e91a3323309359ec9ba6c07cdf7 复现 TS2591 退出 2，修复配置 Blob 4f81c22c14a30e60f88def57f7671352dce096c2 检查退出 0；模拟配置工厂验证专用 URL 与七种非法/缺失输入 8/8。不是固定 Prisma RC、真实 Vite+ 或 Windows Git Hook 实测。须保留本地格式化改动、同步修复、复验定向及全仓检查并通过真实提交 Hook，核对最新远端 HEAD 后再执行已授权的第四座单次实验；前三库、候选原件、签名与正式接管继续冻结。

## 2026-11-26 · 第四座真实迁移取证结案及离线 CHECK 修复候选

维护者在实际执行中打印本机与远端 HEAD a25962d7f4eee6db5a7b5cd35080486ec205c0bd；六组专项 51/51、559 格式/399 受检零警告错误、中文 426、Markdown 96、增量退出 0、工作区干净。E-153 修复后的格式提交已推送，未单独提供 Hook 原始成功日志；PR #230 获授权后 Squash 合并 265c02a7fd679abf3771140c4196135b1cbdb40f。

第四座真实实验：身份和 23 类空库、在线唯一空起点迁移边、一次性记录通过；官方退出 2、包装退出 1、MIGRATION.SCHEMA_VERIFY_FAILED，operationsExecuted=null、captureInterrupted=false、encryptedOutputSaved/evidencePreserved/identityPreserved/attemptConsumed=true。真实密文认证解密后的诊断及表达式专项均退出 0，两个 exact-named CHECK 节点差异仅 expression：scada_identities_status_check 长度 100→106，scada_project_release_event_action_check 长度 101→107，均 ARRAY_CAST→ELEMENT_CAST 且 exactHypothesisMatch=true、omittedChangedFieldCount=0。固定十四文件指纹不变，签名及部署均 false。未取得第四座回滚后目录，不据此证明事务已回滚或第三座失败相同。

本次新增修复源和契约严格差异门禁，协作容器 Node.js 22.16.0 对两组实际运行 16/16（新专项 7/7、原独立复现及冻结 9/9），对应核心和测试 Blob 087b847253f7019549a48006ee8d0fc90d6d4ea2、70c02d06228be9858122f34bc8cc3267eb3f730b、cf9b42cf05c684e9679e34553a359ac0b707bc3b、4ad3d92d2015218c9fd03374ae35d7bb82592a02。新发射入口 node --check 通过，Blob c6e35c9283f1787657990d8a7c620212c61bd901；配置 1c4e07db9899fd4cb734879c3a0e496ef658f1f7，其原文 SHA-256 为 1ccda04b90a5f26e95a84c67ef8c1726689430955bd0ccecd6dc0baa7e2b250f。首次传输两份 PSL 模板代码字节不一致已修正，最终与实测 Blob 一致。没有固定 RC、Docker、PostgreSQL、pnpm、Vite+ 或完整 Windows 仓库，未执行真实契约发射、全仓质量链、冻结入口真实运行、任何数据库连接或迁移。模拟新契约不等于官方生成结果。

验收须先运行新专项、原复现与候选门禁、Vite+ 全仓及暂存路径零警告、中文和文档检查。只在干净已审查提交执行独立 contract emit，报告 roundTripVerified、migrationPackageGenerated、signingAllowed、deploymentAllowed 均 false；原件与固定候选复核不变。若官方发射产生额外字段、目录或失败，保留诊断和独立目录，不修改门禁来通过。新迁移包及注释重发射、SQL 实际往返与历史接管策略另行评审。

## 2026-11-26 · PR #231 中文文案生成物误报与 E-154 修复

维护者 Windows 五组专项 43/43（CHECK 修复 7、独立复现及冻结 9、候选 7、DDL 8、恢复 12），Vite+ 563 格式/403 受检零警告错误；中文文案扫描第四座独立副本的根 contract.d.ts 及嵌套快照声明误报四处官方英文注释，增量退出 1，docs:check 因命令链停止未执行。未打印本机 HEAD、工作区状态，也没有真实离线修复契约发射结果。

仅在中文扫描与共享 Format/Lint 增加第四座独立副本的精确目录排除，保留所有自有源码检查和原有排除范围；未修改任何实际证据、迁移候选或数据库。新增两个临时目录子进程测试，注册 test:messages 并纳入 ready。协作容器 Node.js 22.16.0 实际用原扫描器 Blob 3fa8fc77f683c931510d39855f6dee775252e42f 复现回归 0/2（退出 1），修复后 2/2（退出 0），根和快照声明未被写入，自有英文及相邻目录仍拒绝；局部自有文案 7 文件通过，语法检查通过。扫描器 Blob af4904e7fcb233d712da2b16bf3c5cafa9d914bb、测试 Blob 8b05d9dcb232ffb4a48536da9da581e9c51150ba 已核对一致。无真实 Windows Vite+ 或完整仓库执行环境，须复验 test:messages、messages:check、config:check、vp check、docs:check，并以既有十四文件指纹门禁核对实际第四座副本。若证据异常保留现场，禁止覆盖或重试；未获得新发射结果前不宣布 CHECK 修复成功。四座数据库继续冻结。

## 2026-11-26 · PR #231 结案与 CHECK 修复完整离线迁移包专项

维护者 Windows 在 HEAD 15b533cf43cb37b4d378a41248381cc46f3f5b66 完成 PR #231 验收：累计专项 45/45，Vite+ 564 格式/404 受检零警告错误、中文 431、Markdown 96，增量退出 0；固定 RC 官方修复契约发射退出 0，第四座十四文件指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 单独复核退出 0。维护者授权后 Squash 合入 3537b9b878a2e33da442c9a7ce16d4c41eb9df26。新 storageHash 为 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436；仅两项已定位的 CHECK expression 与新存储标识改变，正式 Prisma 7 和四座数据库均不变。尚未验证 PostgreSQL 往返。

本批新增完整离线修复包入口：固定已验收三份修复契约 SHA-256、原包、正式生成物、八项历史迁移、119 项历史注释、原十四文件与第四座副本，使用固定 CLI rc.35/Provider rc.25 和两份固定无连接配置。仅在 apps/server/.artifacts/prisma8-native-check-repair-package 下新建 plan（十份证据）及 complete（十四份证据）；从 @empty 官方规划，核对完整快照及 46 项独立 DDL，并按原顺序深比较所有结构操作，只允许目标两张表的已知谓词原文替换，前后置检查及参数不可任意漂移。复用既有中文注释构造和 TS 语法节点插入、官方干跑、自发射及 migration check，要求完整 165 项操作与干跑一致，检查覆盖保持原有 schema.public 无前后置检查、其他无相同检查的事实。最终输出官方新迁移标识及本地独立证据指纹，后者不是官方迁移哈希；roundTripVerified、signingAllowed、deploymentAllowed 均 false。新输出目录禁止覆盖、失败保留诊断，精确排除生成目录而非全部 .artifacts；不读连接变量、不执行数据库命令、不改变旧迁移/正式 Provider/冻结策略、不推进引用。

协作容器实际 Node.js 22.16.0 执行新增纯离线专项 8/8、中文扫描实际子进程回归 2/2，均退出 0。核对本机与远端 Blob：共享规划检查 bd6d87702881de12be81b66227965dc3b4b32784、修复包核心 ae67598198fef821af8d6d7f88a116249126cc3f、测试 0a63a04c27802b91cc7618b69537a2a6a35e99e5、既有修复契约核心 f1c0ce1e1b8c3df6cc4e7f4892b73387d16e4047、中文扫描 48564f4a5fda754f6ab2f9df9b24f4755be29019、中文回归 a1d93726f0d1d0ac2dc4d69e1323f78fe150215b。协作容器缺少完整仓库、固定 Prisma RC、pnpm、Vite+，未执行真实规划、自发射、完整性检查、全仓质量链或任何数据库命令。必须由 Windows 验收实际官方产物；若 RC 输出或检查条件与已固定证据不同，拒绝并保留，不能放宽门禁以通过。

Windows 增量验收：新专项、原规划/DDL/注释/候选回归、test:messages、config:check、vp check、messages:check、docs:check；干净已审查提交执行 pnpm run db:prisma8:native:baseline:check-repair-package --confirm-offline-check-repair-package，提供报告、两个官方迁移标识、24 文件证据指纹及退出码。既有候选验收结果不得代替新包真实生成结果；不再次发射已验收契约，不删除已有证据。

## 2026-11-26 · PR #232 结案与修复迁移包固定证据复验

维护者 Windows 在 HEAD `31851343f513681db6eb063bcd4aee286f9fad96` 实测 PR #232：累计专项 54/54、Vite+ 569 格式/409 受检零警告错误、中文文案 436、Markdown 96；固定 RC 真实完整离线迁移包生成及生成后质量复验均退出 0，工作区干净。GitHub 确认合并提交 `f39176464e1805a4443cd4360b70891fa0093cb2`。固定结构迁移标识 `fce9c3dfdc0b5300cc1d128b07a6be03f618f89df7dd8d43ed2712881aee93c8`，完整迁移标识 `5cc4b025c41e1b5479cf29a86d6252806ff5bd517ef5c24b80fa6b89cf3c182e`，真实目录 `20261126T0620_scada_native_check_repair`，24 文件及两份配置的证据清单指纹 `13360ad35e8a1742f7d6a8eea99162fc11f33aea4d45d2075390ce4d2bef9a86`。

新增固定证据清单与已有修复迁移包离线复验模式：先验证固定清单指纹，再逐个读取精确目录、拒绝链接或额外对象并核对实际文件长度及 SHA-256；复用历史原包、第四座保留副本、修复契约、固定 CLI rc.35/Provider rc.25、无连接配置门禁。逐项复核 46 项结构、两处允许谓词变化、119 项历史注释、完整 165 项操作、快照与保存的官方干跑，重新运行固定官方 --dry-run 与 migration check，动作前后及失败后重新核对原件，拒绝非零退出、信号、标准错误和证据漂移；失败短路，不覆盖文件、不写新日志、不重新规划或实际自发射、不读取数据库连接信息、不连接或改写数据库。只允许原验收工作区，因为已保存规划包含实际绝对路径。报告只证明离线复验，roundTripVerified、signingAllowed、deploymentAllowed 均 false，四座数据库继续冻结，正式 Prisma 7 不变。

协作容器 Node.js 22.16.0 实际新增纯离线回归 10/10，核心、测试及新服务端模块 node --check 通过；本地与远端 Git Blob 一致：核心 `698f377a503d1f82800fdfac5571fbfef8ec6928`、测试 `45533fc2727e37828bbaf125f8b2c2f77aa5b481`、清单 `f1349416d5d365c3553720d58491d40f320c86c3`、服务端复验模块 `4704f7ff307d1429e6124acf01d6bff7d4173ffe`。清单从维护者上传的真实生成报告独立提取并重算指纹匹配；协作容器没有真实候选的 24 文件、完整仓库、固定 RC 或 Vite+，没有执行新入口真实官方复验及全仓检查，不能把清单一致或模拟命令测试视为真实复验通过。

Windows 验收：新专项 10 项、旧修复包专项 8 项、旧候选专项 7 项、共享配置、Vite+、中文文案及文档；在最终已提交的干净原工作区连续两次执行 `pnpm run db:prisma8:native:baseline:check-repair-package:review`，均应退出 0，报告证据指纹一致、offlineReviewPassed 和 evidencePreserved 为 true，regenerated、roundTripVerified、signingAllowed、deploymentAllowed 为 false。任一步失败停止，不重新生成、不删除现场。

## 2026-11-26 · PR #233 验收结案及最小 CHECK 往返计划

维护者 Windows 在 HEAD `687f17766b02f2d1e7a1b4747bd0545985e1bd64` 实测 PR #233 专项 25/25（10+8+7），Vite+ 573 格式/412 受检零警告错误，中文文案 439 文件、Markdown 96，增量及连续两次官方离线复验退出码均为 0，工作区干净。两份报告均为 NATIVE_CHECK_REPAIR_PACKAGE_LOCKED_REVIEW_REQUIRED、46 项结构、119 项注释、165 项完整操作、24 文件及两配置，证据指纹 `13360ad35e8a1742f7d6a8eea99162fc11f33aea4d45d2075390ce4d2bef9a86` 不变；offlineReviewPassed/evidencePreserved=true，regenerated/roundTripVerified/signingAllowed/deploymentAllowed=false。远端相对交付 HEAD 仅四份源码排版；按明确授权 Squash 合入 `713c638ecb3bb77b0fae85ce474e5b1298d0e407`。GitHub 未返回额外 CI 记录。该验收关闭固定离线复验阻塞，不等于 PostgreSQL 迁移成功。

下一批仅准备两个 CHECK 谓词最小往返验证的离线计划与观察判定器。固定 PostgreSQL Provider rc.25 上游 `packages/3-targets/postgres/2-adapter/src/core/control-adapter.ts`（https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/2-adapter/src/core/control-adapter.ts）确实以 pg_get_expr(c.conbin, c.conrelid) 取得裸谓词并保留原文，筛选本地表 CHECK；不能以 pg_get_constraintdef 或自行格式归一化替代。计划绑定原始及修复契约、已验收 24 文件两配置证据，复用完整官方离线复验。仅目标 public.scada_identities.status 和 public.scada_project_release_events.action，保留实际 varchar(16)、NOT NULL、exact-named 约束名。每项包含 legacy（已确认第四座的旧形式到修复形式差异）、repair（直接提交修复形式）、replay（未来将已核验相同的 repair 反向提取原文再次提交）三阶段；后两阶段预期 pg_get_expr 原文与修复形式逐字一致。共六个阶段，每阶段两个允许值、五个非法值及一个 NULL，预期分别为 accepted、23514、23502，共 48 项计划输入。NULL 拒绝来自 NOT NULL 而非 CHECK。本计划省略其他业务列及默认值，仅测试单列显式输入，不能证明完整表及迁移行为。

协作容器 Node.js 22.16.0 实际运行新增纯离线回归 8/8，通过源文件及测试 node --check（既有契约修复模块 Git Blob f1c0ce1e1b8c3df6cc4e7f4892b73387d16e4047 与远端一致）；本地新增核心 Blob 3b1eb946c0315b6e9e1184190072a7dbbbb386cd、测试 Blob 9cc21795c6c356becb38c935e9f18c98c5ef3b8a 与远端一致。未取得固定 RC 完整运行环境、真实候选和 Vite+，未执行服务端入口真实离线计划、全仓检查或任何 PostgreSQL 操作，48 项是待执行的真实实验输入而非已通过数据库用例。

本批不包含数据库客户端、SQL 执行器、创建容器或新数据库命令。未来如另获授权，须在独立 PostgreSQL 17.11（170011）、同镜像及经核实的排序规则环境，以相同 public 表名分别创建最小关系并在阶段间回滚恢复空目录；通过 pg_catalog 核对约束元数据及精确表达式，用受控合成输入和独立保存点检查结果及错误码，核实回滚和退出，不访问业务数据。实际报告采集及来源认证、隔离目标身份、一次性执行门禁另批实现并评审。观察判定器严格要求固定计划指纹、版本、六个有序阶段、元数据、提交与提取原文、48 个结果，只输出匹配分类和计数，不回显任意输入；匹配仍不证明来源真实，始终 observationSourceAuthenticated/roundTripVerified/historicalAdoptionVerified/databaseExecutionAllowed/signingAllowed/deploymentAllowed=false。四座现存数据库及证据持续冻结，不创建第五座，不启用旧入口，不签名、部署、切换正式 Provider 或修改历史迁移。ADR 保持 Proposed。

Windows 在原工作区先执行 `pnpm run test:prisma8:native:baseline:check-roundtrip`、既有固定复验专项与共享配置、Vite+、中文文案、文档门禁，再在干净提交执行 `pnpm run db:prisma8:native:baseline:check-roundtrip:plan`；预期 NATIVE_CHECK_ROUNDTRIP_PLAN_REVIEW_REQUIRED、六阶段及固定证据指纹，所有数据库执行及签名/部署许可为 false。失败保留现场。不得把计划输出当作真实观察。

### 2026-11-26 · 固定 CHECK 往返事务模拟与隔离边界

PR #234 已按维护者明确授权合入集成分支，Squash 提交 `1641e2277706c00903d6350b7aa803d3adb20d36`。维护者 Windows 实际 HEAD `92d32648ff23e7d1dd501fc5635a0691630d66d7` 的四组专项 33/33（8+10+8+7）、共享配置、Vite+ 575 格式文件/414 受检文件零警告错误、中文 441 文件、Markdown 96 份均通过；增量退出码 0，真实固定包离线计划退出码 0，工作区干净。远端相对交付 HEAD 仅三份源码排版调整，未返回额外 CI 记录。真实计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a`，六阶段 48 个计划输入，所有执行、真实往返、接管、签名和部署许可均 false。

协作容器 Node.js 22.16.0 实际运行新增纯模拟测试 12/12、两文件 node --check 通过，远端 Git Blob 与本地一致：核心 `3cbd314dddc3099db0d65783ca81639d25b96683`、测试 `07f4f8b43df0a7fcfc4f802bd4d17a4a056a0da9`。模拟覆盖固定指纹与篡改、身份及排序规则、六阶段 48 次参数化保存点、真实目录输出的模拟漂移、错误约束与列、错误 SQLSTATE、事务开始失败、保存点回滚异常、外层回滚失败、后置边界漂移及失败停止。没有完整仓库工具链、固定 RC 产物或 PostgreSQL 服务；Windows Vite+、文案、文档、原固定包真实离线计划复验尚待验收。48 项为模拟输入结果，不是数据库实际验证。

新增 `pnpm run test:prisma8:native:baseline:check-roundtrip-execution`（12 项纯模拟，纳入 ready）。原工作区同时复验 `pnpm run test:prisma8:native:baseline:check-roundtrip`、`pnpm run test:prisma8:native:baseline:check-repair-package-review`、共享配置、Vite+、中文文案、Markdown；格式化正常提交后工作区干净，再执行 `pnpm run db:prisma8:native:baseline:check-roundtrip:plan`。计划必须仍为已验收指纹，全部许可 false，退出 0。不要连接任何数据库，不提供新实例创建或执行命令；若不符停止保留现场。实际隔离实例准备和真实运行须分别明确授权。

## 2026-11-26 · PR #235 验收结案与第五座宿主机只读预检

PR #235 已按维护者明确授权 Squash 合入集成分支 `449a81b406de2a895639126e68327072f22c60e9`。Windows 验收 HEAD `091af5eaef1ae80ed19479d9b5b5edbc03e3b945`：三组专项 30/30（12+8+10），Vite+ 577 格式文件、416 受检文件零警告错误，443 个中文文案文件、96 份 Markdown，增量和真实离线计划退出码 0，工作区干净。固定计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a`，全部数据库执行及签名部署许可仍为 false。

本批只增加第五座创建前宿主机只读预检。拒绝非 Windows、附加参数和 Docker 环境覆盖；先从本机上下文取得端点，仅允许两种固定 Windows 命名管道，后续 Docker 查询显式固定 --host，并要求 Linux 引擎、第四座保留容器镜像 ID 与本机固定镜像完全相同、第五座容器/卷/网络均不存在（含停止容器），再用无 Profile 的固定 Windows PowerShell Get-NetTCPConnection 检查所有本地 TCP 记录中的 15434。任何子进程异常、非零、信号、标准错误、资源重名或端口异常均短路并仅返回固定中文诊断；子进程不继承数据库连接串或凭据。不执行 Docker exec、run、pull、create、删除或 PostgreSQL 操作。报告 NATIVE_CHECK_ROUNDTRIP_HOST_REVIEW_REQUIRED，仅表示当前宿主机观察通过，不认证真实数据库来源；portReserved、resourceCreationAllowed、observationSourceAuthenticated、databaseExecutionAllowed、roundTripVerified、historicalAdoptionVerified、signingAllowed、deploymentAllowed 均为 false。端口检查不是端口预留，不能证明排除端口范围、未来竞争或 Docker 发布成功。第五座仍未创建，后续身份、排序规则、23 类空库与实际执行许可需分别核实；四座数据库及正式 Prisma 7 保持冻结边界。

协作容器 Node.js 22.16.0 运行新增核心与测试的 node --check 和 node --test 8/8，通过源码 Git Blob 比对（核心 `8dbd9191313017b067023106587902326684bef3`、测试 `1264935cfc29631d2f964fc6920a843d9b0384f1`）。局部夹具仅复用了原模块两个固定导出的原文，未安装完整仓库依赖；8 项为注入子进程模拟，不是 Windows Docker 或 PostgreSQL 实测。完整 Vite+、中文文案、Markdown、真实宿主机预检待维护者执行。

## 2026-11-26 · PR #236 结案及第五座创建前冻结库目录只读采集

维护者 Windows 在 HEAD `ea010893095dcaf434f06dba844f819822b4e45a` 实测 PR #236：三组定向专项 28/28（8+12+8），共享配置通过，Vite+ 579 个格式文件/418 个受检文件零警告错误，445 个自有代码或配置文件通过中文文案，96 份 Markdown 通过；增量及真实离线计划、宿主机只读预检退出码 0，工作区干净。固定计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a` 不变。真实宿主机报告 NATIVE_CHECK_ROUNDTRIP_HOST_REVIEW_REQUIRED，hostPreflightPassed/portObservedUnused=true，portReserved、resourceCreationAllowed、observationSourceAuthenticated、databaseExecutionAllowed、roundTripVerified、historicalAdoptionVerified、signingAllowed、deploymentAllowed 均 false。GitHub 核实最终 HEAD 与 Windows 日志一致、无冲突和未解决审查意见，维护者明确授权后 Squash 合入 `41a13e7679668c60307e85a8db583b88eba6d209`。端口观察不是预留，未创建第五座实例。

本批仅开发第五座创建前的冻结库系统目录只读采集入口，不提供创建或写入命令。单独确认参数 `--confirm-frozen-catalog-readonly` 之外的任何参数均拒绝；先复用既有宿主机预检，在同一个已核验 Windows 本机 Docker 端点内，以固定 Compose 项目/服务标签定位唯一历史 PostgreSQL 容器并核对运行状态和完整容器 ID；核对第四座容器运行状态、独立实验标签、固定镜像与不同容器 ID。仅两次固定 `docker exec`：通过容器内 `postgres` 系统用户、清空进程继承环境、固定 Unix socket、非交互 psql、不加载 psqlrc、不提示口令，分别访问 adui_scada_test 和第四座专用库。每次使用 `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`、固定超时及 default_transaction_read_only、只读 SELECT `pg_catalog.pg_database`/`pg_control_system()` 并 ROLLBACK；前三库通过同一共享系统目录精确核对三条目标元数据，不分别连接其业务数据库。真实连接身份、角色、170011 版本、当前和默认只读、重复读、目标数据库集合、两个集群标识不重复均须通过。仅比较四个冻结库的 UTF8、locale provider、LC_COLLATE、LC_CTYPE、locale、记录版本及实际排序规则版本；缺失、未知、自定义 ICU 规则或版本漂移一律停止另行评审。不读取业务表、配置凭据、根 .env 或完整容器环境，不修改数据库、容器、卷、网络、访问权限或既有证据，不自动降级认证或重试。此阶段保守地要求四个库的排序规则完全相同；实际存在不同合法设置也必须人工评审，不能为通过而刷新排序规则版本。报告只输出经白名单校验的参考排序规则及计数，不输出容器/集群原始标识。报告状态 NATIVE_CHECK_ROUNDTRIP_REFERENCE_REVIEW_REQUIRED，observedDatabaseCount=4、observedClusterCount=2、referenceCatalogObserved/allFrozenCollationsMatch/recordedCollationVersionMatches=true，沿用宿主机八个 false 许可字段；不认证后续目标 TCP 集群或保证下一次状态不变。第五座创建、独立凭据、目标同一连接内核验及真实 48 项实验仍须单独授权和实现。

协作容器 Node.js 22.16.0 实际执行新增 7 项注入子进程回归与原宿主机 8 项回归，15/15 通过；四份相关脚本语法检查通过，缺少确认参数、非 Windows 环境的真实入口均拒绝。新目录核心 Blob `35dbbbec74705491daaae49b845500caafd2597a`、测试 `2b5f67a20fefff915dd48890cc4902a3633cace5`、入口 `430e349669d27fe9721ce389af5c4fae1d192fe4` 与本地实际运行文件一致；原宿主机复用相同逻辑的本地夹具，原模块两个固定导出取自既有源码。协作环境没有真实 Windows Docker、PostgreSQL、完整仓库工具链；没有执行真实冻结库目录读取、全仓 Vite+、中文文案、Markdown 或数据库写入。真实入口依赖两座容器当前均运行、允许本地 socket 的固定角色非交互连接以及 PostgreSQL 17 系统函数；若认证、版本、目录或输出不匹配则保留固定诊断停止，不改变认证规则或数据库以通过。

## 2026-11-27 · PR #237 结案及排序规则证据语义修正

PR #237 已经维护者明确授权 Squash 合入 `fc459570f39708cc3746bc140d8d9e3fe96d6425`。Windows 增量验收四组专项 35/35（7+8+12+8），共享配置通过，Vite+ 582 格式文件/421 受检零警告错误，中文文案 448 文件、Markdown 96，退出码 0、工作区干净；增量日志未独立打印本机 HEAD。维护者另行明确授权四个冻结库系统目录只读核验，并在已打印的合并 HEAD 上实际执行固定离线计划与目录采集，退出码 0；计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a` 不变，四库两集群、UTF8、libc（c）、LC_COLLATE/LC_CTYPE 均为 en_US.utf8、locale=null、记录版本=null，旧报告 recordedCollationVersionMatches=true。旧源码将实际版本与记录版本作严格相等比较，由此可知实际版本亦为 null；这只能证明目录字段相同，不能视为排序规则版本或运行库身份已获认证。八项宿主机许可均为 false。

本批修正 PR #237 的目录报告语义，保留已记录的历史原始结果，不改 SQL 查询、只读事务、角色、库名、端口、固定证据及正式 Prisma 7。新增 actualVersion 字段；仅两版本均存在且相等才报告 recordedCollationVersionAvailable=true、recordedCollationVersionMatches=true、recordedCollationVersionStatus=MATCHED；libc 两版本均为 null 时报告 false/null/UNAVAILABLE，缺失字段、单侧 null、版本不一致、非 libc 双 null、自定义规则均拒绝。保留 allFrozenCollationsMatch 兼容字段，其含义仅为目录元数据一致，并以 allFrozenCollationCatalogMetadataMatch 明确说明。两座容器必须与已固定镜像 ID 相同；仅通过 Docker inspect 的固定模板读取挂载目标 JSON（不读取源路径或环境），并以两次 docker diff 检查指定 libc/locale 路径及其祖先和子树的可见变更。路径不规范、挂载覆盖、可见文件变更、异常输出均先于数据库连接拒绝，保留固定中文诊断。本次保守规则也可能因 Docker 报告的祖先目录变更而拒绝正常容器，须评审实际观察，不删除、重建、清理或修改冻结容器以通过。成功仅报告 containerImageIdentityMatched=true、localeRuntimePathsObservedUnchanged=true，collationRuntimeIdentityVerified 始终为 false；Docker inspect/diff 不是实际进程加载库的内容哈希或 locale 行为认证，亦不排除未列路径、环境覆盖、并发变化。第五座尚未创建，后续创建与真实执行仍须分别授权；所有许可及来源认证继续为 false。

协作容器 Node.js 22.16.0 实际运行目录专项 12/12（原 7 项扩展为 12 项）及宿主机专项 8/8，共 20/20，零失败、零跳过；核心、测试、宿主机、入口及宿主机测试的 node --check 均通过。缺少确认参数及非 Windows 环境的真实入口均实测退出 1，未调用 Docker。两个变更文件 Git Blob `ed27fd1d673de3e651313bc819419e1c0a7e8af7`、`66eef27a877a9f5ac61944bd2e337ceebdeefcad`，原宿主机 `a7a56e5e7bbd0ef499c22e6b8712e5d296a36cf9`、宿主机测试 `cc58bd01b67b6e37c7cf92fe797a360f3d09443f`、入口 `e526e21c3362ce05d65ef8b2843f3be4a3a9bc1b` 与本地实测文件字节一致；执行模块仅取原始两个固定导出，未运行完整依赖环境。真实 Windows Docker inspect/diff、更新后的四库目录采集、完整 Vite+、中文文案及 Markdown 待维护者复验；本批未执行任何 PostgreSQL SQL、未创建或修改任何数据库资源。

## 2026-11-27 · PR #238 原端口验收及 15444 调整

维护者在原端口候选 HEAD `9addf51f408c1a326183c4bf0593bdc38bfbfc0c` 的 Windows 验收：四组专项 40/40，共享配置通过，Vite+ 582 格式/421 受检零警告错误，中文 448、Markdown 96，增量退出 0；真实离线计划成功并返回固定指纹，随后真实只读入口因宿主机端口存在 TCP 记录或检查结果异常而退出 1，工作区干净。未定位到具体占用或输出异常原因，未取得更新后的四库目录报告。

维护者明确要求将尚未创建的第五座 CHECK 往返实验宿主机端口由 15434 改为 15444。当前唯一固定目标为 `127.0.0.1:15444`，容器内 PostgreSQL 端口仍为 5432；其他目标身份、镜像、库名、角色、卷、网络和四个冻结库均保持原状。此决定取代前文的第五座 15434 拟议配置，不修改前文历史验收证据。`roundTripTarget.port` 是运行时单一配置源；宿主机预检继续要求所有目标端口 TCP 记录为空数组，旧 15434 及其他目标端口的模拟身份拒绝。不接受环境或参数覆盖，不自动选择端口，不清理进程，不改变创建或执行许可。固定离线往返计划不包含宿主机端口，计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a` 不变。15444 实际可用性、排除端口范围及未来发布绑定尚未核实。

更换端口后协作容器 Node.js 22.16.0 实际运行独立局部夹具五项测试，5/5 通过：新目标接受并拒绝 15434/15433/5432、真实日志计划指纹完整复算、新端口 PowerShell 命令及八项许可保持 false、非空及异常 TCP 结果拒绝、目录入口在新端口占用时停止。宿主机模块与远端 Blob `a7a56e5e7bbd0ef499c22e6b8712e5d296a36cf9` 一致；执行核心仅复刻其固定目标、计划和隔离校验相关片段，目录采集使用不会被正常调用的拒绝桩。两份局部模块语法检查通过。不是完整仓库四组测试或真实 Docker/PostgreSQL 验收；Windows 新端口及全仓增量链仍需复验。

## 2026-11-27 · PR #238 结案及第五座待审批创建契约

维护者 Windows 在 HEAD `1321aab1a1a1f52289e1d43d5b6f9b50aef4201b` 完成四组专项 40/40、共享配置、Vite+ 582 格式/421 受检文件零警告错误、中文 448 文件、Markdown 96，增量退出码 0。15434 实际由其他项目容器占用，按维护者决定改用 15444；历史及第四座容器退出后已由维护者恢复原有容器运行。固定离线计划及四库目录真实复验退出码 0，15444 观察无占用，四库两集群及固定镜像、指定路径检查均通过。UTF8、libc、LC_COLLATE/LC_CTYPE 均为 en_US.utf8，locale/version/actualVersion 均 null；recordedCollationVersionAvailable=false、recordedCollationVersionMatches=null、状态 UNAVAILABLE，collationRuntimeIdentityVerified=false，八项许可均 false。工作区干净，维护者明确授权后，PR #238 Squash 合入 `fb0cbd681b19ddd8997401b8f5b9d95ab86fd4ea`，无额外远端 CI 记录。端口未预留，尚未创建第五座。

本批仅增加第五座待审批创建契约及请求匹配器。只读入口复用同一固定本机 Docker 端点的四库目录采集，要求整份参考报告与 PR #238 真实观察完全一致；拒绝缺失、额外、伪造许可、旧端口、资源或镜像变化、排序规则漂移。计划固定 127.0.0.1:15444 -> 5432、原镜像 ID、新独立容器/本地命名卷/专用 bridge 网络、禁止复用现存资源、禁止拉取镜像、禁止自动重启，部分创建失败应保留现场。卷目标拟定为 /var/lib/postgresql/data；实际固定镜像卷声明及入口行为尚待验证。初始化拟定 UTF8、libc、--locale=en_US.utf8（统一 locale 类别，不将其他类别视为已核验）、本地和 TCP 均 SCRAM-SHA-256；专用角色作为隔离实例 bootstrap superuser，禁止用于生产。凭据策略为专用环境变量 SCADA_PRISMA8_NATIVE_ROUNDTRIP_PASSWORD、32 字节随机数十六进制编码；本批不读取、生成、保存或输出任何真实凭据，不修改根 .env。实际初始化阶段不得提前开启阻止 bootstrap 的全局只读；初始化后未来受控连接必须验证默认只读设置。参数根据 PostgreSQL 17 initdb 文档 https://www.postgresql.org/docs/17/app-initdb.html 拟定，Docker 固定镜像实际初始化、SCRAM 本地认证及 locale 可用性仍需后续验证，失败不得降级、改变既有库或自动重试。创建计划 SHA-256 独立于原 CHECK 往返计划指纹。请求匹配器仅核对专用确认字符串与重新计算的创建计划指纹，不能认证操作者、消费一次性授权或发出 Docker 写命令；当前只读 CLI 不接受创建参数，没有实例创建入口。即使请求匹配，所有许可、creationAttemptClaimed 及完整运行时身份认证仍为 false。未来须在单独明确授权后实现并复验创建执行器、一次性记录、目标资源所有权与竞争检查、凭据传递、实际集群身份排除、排序规则、23 类空库及其他会话检查；不得将已匹配指纹当作真实写入授权。

协作容器 Node.js 22.16.0：新建核心、入口、测试通过 node --check；8 项离线测试全部通过。局部测试仅从已合并执行模块原文提取固定目标与计划指纹导出，无 Docker、PostgreSQL 或完整 Vite+ 工具链。另从维护者上传的 PR #238 真实只读成功报告提取 JSON，实际调用新核心复算创建计划并核对请求：`69cd50940b9e3ff9752aa45eea3ff60bc34214ca7127908259a54897c6013dd7`，resourceCreationAllowed=false；原计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a` 不变。三个新增源码远端 Git Blob 与本地实测源码一致：核心 `47bf970c49b88bb608bd600572ae8fb1a92d7908`、入口 `83ea8fa70c7f580cfad847ddf6b67ac14b146b57`、测试 `2bb406e41a536e5d7855e1f2a5866af957a7e547`。完整 Windows 增量 48 项、Vite+、中文、Markdown 与新 CLI 的现场只读复验仍待执行；未执行任何真实数据库创建、DDL、迁移、签名或部署。

## 2026-11-27 · PR #239 结案及第五座停止态创建执行器

维护者 Windows 在 HEAD `9fb7261f692b7d1b2756a18719a660c13f36b5d0` 完成 PR #239 验收：五组专项 48/48、共享配置、Vite+ 585 格式/424 受检文件零警告错误、中文 451 文件、Markdown 96、增量退出码 0；正常提交并推送两份源码格式化，远端核对无业务语义变化，真实离线往返计划及创建计划复验退出码 0，工作区干净。原往返计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a`、创建计划指纹 `69cd50940b9e3ff9752aa45eea3ff60bc34214ca7127908259a54897c6013dd7` 均一致，所有许可及 creationAttemptClaimed=false。维护者明确授权后 Squash 合入 `8b8f5b569b375e11a0fb0c4d2bcd1caec302caa1`，无额外远端 CI 记录。

本批新增受控停止态资源创建执行器：固定 Windows 本机、已验收的专用确认字符串及创建计划指纹，专用凭据只接受 64 位小写十六进制格式，不将格式检查视为随机性证明。重新执行已授权的四库系统目录只读采集，并保留同一预检取得的本机 Docker 端点（不改变原公开报告）；严格复算创建计划并检查固定镜像 ID、唯一卷声明 /var/lib/postgresql/data、入口 docker-entrypoint.sh 和命令 postgres。首次 Docker 写命令前，在同一工作区根目录 `.artifacts/prisma8-native-check-roundtrip-creation` 原子独占创建目录并以 wx 及 flush 写入 attempt.json，记录固定指纹与 128 位随机尝试标识，不含凭据；路径链接、任何已有目录或登记失败均拒绝。依次创建专用 local 数据卷、bridge 网络、停止态容器，仅回环 127.0.0.1:15444 映射 5432，镜像 pull=never、restart=no、volume-nocopy，所有资源带固定 scope 与本次尝试标签；检查卷驱动、标签、无额外选项、容器占用，网络完整 ID、唯一名称、标签及端点占用，随后检查容器完整 ID、created 状态、固定镜像、卷挂载、HostConfig 端口配置、网络模式、禁止特权/自动移除/全部端口发布、入口及命令，最后复验卷与网络归属并独占保存 result.json。Docker volume create 同名可能复用，不能仅凭返回名称判成功；任何异常均停止、保留记录和部分资源，不清理、不重试、不启动。专用环境变量 SCADA_PRISMA8_NATIVE_ROUNDTRIP_PASSWORD 仅通过创建容器子进程 POSTGRES_PASSWORD 传递，不进入命令参数、报告、记录或源码；其他子进程仅继承既有系统白名单。不读取完整容器环境，Docker 管理员仍可访问容器保存的环境值，后续必须保护该本机凭据。停止态成功报告只描述观察到的资源及已消费的尝试记录；containerStarted、databaseInitialized、portReserved、resourceCreationAllowed、databaseExecutionAllowed、roundTripVerified 等均 false。停止态端口映射配置不等于实际端口绑定，卷标签及本地登记不能防御具备 Docker/文件系统管理权限的并发操作者或跨工作区故意重置；实际启动前须重新核验归属、容器配置、端口及证据。本批未创建真实资源、未运行 Docker start/SQL/迁移，不改变四个冻结库、历史证据或正式 Prisma 7。真实停止态创建必须在验收、合并后取得维护者单独明确授权；启动与初始化仍为后续独立阶段。

协作容器 Node.js 22.16.0 实际通过新增八项及宿主机八项、参考目录十二项、创建计划八项局部回归，共 36/36，零失败、零跳过；新增核心、测试及修改后的宿主机模块语法检查通过，无参数实际入口退出 1。测试使用注入子进程和真实独立临时文件系统，不接触 Docker。新增核心 Git Blob `2fbd04b1dc32f135aa2f3a50b88b57953d639767`、测试 `e38e3162b114c1258582ba5ac1ca81330196a447`、修改后宿主机 `2a1f00b806026d8a16eedc00753bfa1e82e2d101` 与远端一致；固定参考与创建核心、宿主机专项副本亦与合并基线一致，执行模块仅取固定导出，参考与创建专项使用等价局部源码副本（未同步全部排版）。未运行完整仓库、真实 Windows Docker、Vite+、中文、Markdown 或 PostgreSQL，Windows 六组 56 项和静态质量链待验收。

## 2026-11-27 · 全新安装候选验证

维护者清理旧项目八容器、六命名卷、三网络；新基础设施实际 PostgreSQL 19.0、Redis 8.12.0、Keycloak 26.8.2，PostgreSQL 与 Redis 健康检查通过，Keycloak 启动，业务库 public 表数为零。未证明 OIDC 联调或业务应用运行通过。

协作环境 Node.js 22.16.0 对远端 Git Blob 0e215f3d6cfdbf56cb7c07d09f7db00c98a6121b 核心进行语法检查；测试 Blob 75243c1f50266dc08e0921e62a9333cabd5243f8 与远端一致，筛选执行十项纯逻辑测试，10/10 通过。首次运行额外源文件测试因容器没有完整检出、缺少 PSL 文件而失败；随后筛选十项通过，不登记全十一项通过。远端原生 PSL 源重建前指纹与此前验收一致，仅调整文件头说明，新源 SHA-256 e35bc6e946220df310ce39bdc61e3072ac00630c76efdbb449770e6606e8d61b，十二模型、三十六 CHECK；最终注释 SQL 指纹 06a47418f3477c263cb19c7a3550a6be3810a4ffd9c22afada7ecd28f6322fb7 与历史最终评审一致，共一百一十九条。完整 Windows 新增测试、原预检与 Docker 回归、Vite+ 质量链及真实官方 CLI 发射、PostgreSQL 19 只读规划待验证；未执行真实初始化、迁移、数据写入或启动业务应用。

## 2026-11-27 · PR #241 排序告警修复复验

维护者 Windows 修复前四组专项 52/52，配置通过，Vite+ 592 格式文件/430 受检文件零错误、三条排序告警，中文 457 文件及 Markdown 97 份通过。该结果不代表零告警或真实数据库通过。

本批核心四处显式字符串码元比较，新增两处中文集合类型说明，测试固定预期顺序并增加两项回归；未修改原生 PSL、中文注释 SQL、固定依赖或数据库安全门禁。协作容器 Node.js 22.16.0 对提取片段执行 node --check 及三项局部测试（两项新增回归与比较器等价性）均通过；片段 4874 个 UTF-16 码元，FNV-1a 1d9d1de5，核心及测试 Git Blob 7295a31fd1e4da7509a51a43a81a107a2f450668、764c8c968e7aba985fb4d89e1bd1acb05184e096 已回读一致。完整仓库未检出，协作容器无 pnpm/vp，修复后完整四组专项预期 54 项、Vite+、中文文案、Markdown 和真实官方发射及 PostgreSQL 19 只读预览仍待 Windows 实测。未执行数据库初始化、历史迁移或业务启动。复盘见 E-156。

## 2026-11-27 · 全新数据库正式初始化与原生运行时评审候选

维护者在 Windows 已验收 PR #241 四组专项 54/54、Vite+ 592 格式/430 受检零警告错误、中文 457、Markdown 97、增量退出码 0；格式化提交 09385336fa9a7880965c89597b85dea7b1742a99 正常 Hook 通过并推送，实际原生发射及 PostgreSQL 19 空库只读预览退出 0（23 类、45 项新增）。明确授权后 Squash 合入 4a06766da5d9ec99bed96104dc26c17d21112d43。合并后再次空库预览成功；维护者另行授权并在检查分支、提交和干净工作区后真实首次初始化，返回 FRESH_DATABASE_INITIALIZED；独立 docker:db:status 返回 FRESH_DATABASE_VERIFIED，退出码 0、工作区干净。两次报告均为 serverVersion=190000、databaseInitialized=true、存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释。此后禁止重复首次初始化或运行旧迁移。

下一批先核对现有 Prisma 8 候选与真实原生生成物的类型兼容性，再切换正式注入。新增固定只读运行时评审入口：重新官方发射并核对存储、声明和中文注释，复用已评审的关系差异（末次发布事件六字段关联、无反向导航），保持历史标识门禁；用已安装 TypeScript 分别对旧生成物及内存替换的全新 JSON/声明进行完整服务端类型检查，不改写旧 Git 生成物。通过后复用现有本机 Docker 身份、严格 db verify 与注释核验，Prisma 8 使用全新原生契约及同一调用方 pg.Client；在查询前后核对真实集群、业务库角色、public Schema 与事务默认只读设置，只查询随机不存在的租户/工程联合键，要求 null，按顺序关闭客户端与连接，失败脱敏且不返回成功。无 DML、DDL、签名、迁移或业务值输出，不注册正式 NestJS Provider，不扩大既有隔离写入候选范围。只有评审通过才进入正式 Provider 与仓储装配阶段；真实应用启动、写入、事务、双框架及生产部署仍须分别验收。

协作容器 Node.js 22.16.0 实际执行新探针及测试的 node --check 和四项注入连接/运行时测试，4/4 通过；对应 Git Blob db61af31268ba26e3505e83eb89ce0d603746b5d、e481204204aac4b05a94ed1f8f2193e9c868af61。协作环境无完整仓库、pnpm、Vite+、固定 Prisma 8 依赖或本机 PostgreSQL；旧/新完整类型检查、运行时真实连接、其余专项与代码质量链尚未执行。Windows 预期 test:prisma8:fresh 17 项及 test:prisma8:native:runtime 7 项；新增评审不进入自动 ready 的真实连接阶段。未执行任何真实数据库操作。

## 2026-11-27 · 原生运行时评审通过与 NestJS Provider 候选

PR #242 维护者 Windows 实测 Core 构建与旧客户端离线生成成功，专项 24/24（17+7），Vite+ 594 格式/432 受检文件零警告错误，中文 459 文件、Markdown 97、增量退出 0；两份源码格式化正常提交 Hook 通过并推送 HEAD f1324c126bf7e7954cce30c207776f14d1d2412b，远端差异仅排版。实际 FRESH_RUNTIME_REVIEW_READY，PostgreSQL 190000、存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释；databaseInitialized、nativeRuntimeTypesVerified、missingScopeVerified、readOnlyBoundaryVerified 均 true，providerSwitched=false，退出码 0、工作区干净。已按维护者明确授权 Squash 合入 87c8382b41418bee1e65d354705ec12ccdeb2d69，未取得额外远端 CI 记录。

实现独立 Prisma8Service 与 Prisma8DatabaseModule，原生 PSL 离线发射到 src/generated/prisma8-runtime，固定版本、存储指纹、声明和注释门禁沿用全新安装入口；旧 Prisma 7 客户端及旧 Prisma 8 候选生成物暂保留，禁止互相覆盖。原生生成纳入服务端 db:generate 及构建/启动依赖，Git、Docker 上下文及共享 Format/Lint、中文扫描仅排除新增的精确生成路径。Provider 由 Nest 管理一个进程内连接池，初始仅支持本机 adui_scada:15432 固定开发边界，拒绝生产环境默认配置、远程/Keycloak/历史库、额外连接参数；启动查询核验实际数据库、角色、Schema、PostgreSQL 19、只读设置、集群标识及 app 原生标记 core_hash，不能把官方运行时的 marker 告警当作硬门禁。随后以实际原生 ORM 查询随机不存在工程联合键，再复核连接；启动失败或关闭期间拒绝暴露客户端，按顺序释放运行时和调用方连接池，保留脱敏失败阶段。单独只读烟测复用既有严格结构、注释和本机 Docker 集群身份核验，使用编译后的 Nest TestingModule 实际装配 Provider，配置只读且传入真实集群标识，确认启动、同一提供方客户端、关闭后拒绝访问。当前不导入正式身份或工程 HTTP 模块、不改变旧业务仓储隔离门禁；providerSwitched=false。正式生产角色及容器内连接策略、业务写事务、实际 Docker 构建和完整应用切换另行验收。

协作容器 Node.js 22.16.0 实际运行新增边界与生命周期测试 8/8，TypeScript 5.8.3 对纯边界源码执行 strict noEmit 检查通过；对应源码 Blob 14712538534a11746fa32507f4579581ab292f7a、测试 Blob 82a5aa7df6d2b92fb9f41474f42a4e53160bba1f。测试覆盖 URL、角色和标记等边界漂移、启动前不可用、单次释放、启动失败、启动期间关闭、关闭失败及双重失败脱敏。该环境没有实际固定 Prisma RC、完整 NestJS 依赖、pnpm/vp 或维护者 PostgreSQL，未执行实际原生发射、新 Provider 编译/真实烟测、完整 Windows 质量链与 Docker 构建；不得把模拟测试描述为正式业务运行。

## 2026-11-27 · 原生 Provider 验收与身份 ACL 查询端口接入

PR #243 维护者 Windows 实测 Core 构建、Prisma 7 客户端及 Prisma 8 原生运行时契约离线生成成功（FRESH_RUNTIME_CONTRACT_EMITTED、databaseAccessed=false）；三组专项 34/34（25+7+2），Vite+ 600 格式文件/438 受检文件零警告错误，中文 465 文件、Markdown 97、NestJS 构建及增量退出码 0。三文件正常格式提交 34dc2a20f39770f33085a8babefb094d54a85931 已推送，远端核对仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、providerReady/providerClosed/readOnlyBoundaryVerified/databaseInitialized=true、providerSwitched=false，原存储指纹及 12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释一致，退出码 0，工作区干净。按维护者明确授权 Squash 合入 b9248081590337c50f4151eb5cc2b5c09b1f9fce；未取得额外远端 CI 记录。

将正式 OIDC 回调的已验签外部身份预绑定查询与工程 Guard 的前置 ACL 查询从具体 Prisma 客户端抽离为 AuthorizationReadStore，保留旧模块显式 Prisma 7 过渡绑定及已有联合键、权限投影、会话签发、HTTP 与锁内授权语义。新增 Prisma8AuthorizationModule，仅导入已验收 Prisma8DatabaseModule，使用新原生生成 Contract 实现相同端口，不复制连接池，不使用旧隔离候选或将隔离库写入门禁改为业务库。身份只查询既有活跃映射，不自动注册；完整权限集合仍由 hasProjectPermission 按可信租户、主体、工程及操作判定，非法标识查询前拒绝，固定主体副本，数据库异常固定 503，不记录授权成功。原生仓储使用 Prisma8Service.readTransaction 及新 readPrisma8Transaction，在同一 ReadCommitted 事务前后核验实际数据库、角色、Schema、PG19、集群标识、原生 marker core_hash、配置与实际只读状态及非恢复模式；只有查询及边界复核均成功才返回结果。读仓储只包含 SELECT/ORM 查询；真实烟测强制 PostgreSQL 默认及事务只读，正常可写配置只核验模式一致，不宣称所有未来业务事务都强制只读。扩展原有真实 Provider 烟测：实际 Nest 装配原生端口及正式 ScadaProjectGuard，以随机不存在的身份及租户/工程联合键核验空映射、空授权、固定 404 与 permission_denied 审计，不打印凭据或业务行，不写业务数据、不挂载 HTTP 根模块。当前正式 HTTP 根模块仍明确使用旧过渡绑定，providerSwitched=false；会话及 OIDC 事务、工程版本和发布写事务统一切换后再启动原生正式应用，禁止混合两代数据库运行。

协作容器 Node.js 22.16.0 实测新增纯端口查询键和不可变主体测试 3/3；源码 Git Blob d911e761803f1f267000e62298bb9e2ba1468b2b、测试 Blob 272d9afe2f0969e996999e3da703c88ab6704823 与远端一致。对原生事务包装器 Blob e9518cc0c923508bd059bd67e869c9f399ee63a1 使用 TypeScript 5.8.3 noCheck 转译并在模拟事务上验证正常前后核验、错误库/只读状态/隔离级别及查询后标记漂移，5/5 通过；这不是 SDK 类型检查或真实 PostgreSQL 验收。新增六项原生仓储 Vitest、Guard 脱敏错误及模块装配断言尚待维护者 Windows 执行；协作容器无完整仓库、固定 Prisma RC、pnpm/vp 或本机 PostgreSQL。未执行实际业务写入、完整工程测试或真实烟测。

### 2026-11-27 · PR #244 E-157 历史 ACL 构造调用修复

维护者 Windows 修复前全新原生专项 28/28、原生运行时 7/7、四份身份及装配专项 39/39、HTTP E2E 63/63，共 137/137；Core 构建、双版本客户端/契约生成及共享配置通过。vp check --fix 在 445 个受检文件中报告 TS2739 一项错误、零警告，格式化完成但增量退出码 1；后续独立 vp check、中文、文档、服务端构建和真实原生授权只读烟测未执行。日志未给本机 HEAD。

仅为 apps/server/test/prisma8-project-acl.db-spec.ts 中的历史 Prisma 7 Guard 构造调用补充 Prisma7AuthorizationReadStore 导入并包装原 database；复用现有适配器，不新建客户端、不改变 Prisma 8 对照 Guard、隔离库 URL、授权断言、撤权及清理逻辑。不改生产代码、数据库或配置。

已逐一读取当前 PR HEAD 的 59 份服务端 spec、db-spec、e2e-spec，核对两个改造构造函数的直接调用及显式 provider 匹配，并复核正式身份模块及原生烟测；仅发现上述直接构造调用仍传原数据库对象。协作容器 Node.js 22.16.0 / TypeScript 5.8.3 用最小依赖类型声明及对应真实端口签名复现旧调用 TS2345（缺少同样两个方法，退出 2），包装后 strict noEmit 退出 0。此为最小类型复现，不是仓库 TypeScript 6 或真实 SDK 编译；完整 Windows Vite+、中文、文档、服务端构建、原生只读烟测仍待复验，未执行历史数据库专项或数据库写入。

保持 Draft；验收通过并经维护者授权后才可合并。

### 2026-11-27 · PR #244 复验结案与原生身份事务候选

PR #244 Windows 修复后 Core 构建、双契约离线生成、Vite+ 607 格式文件/445 受检文件零警告错误、中文 472、Markdown 97、NestJS 构建、git diff --check 均通过，增量退出 0；此前修复前专项与 HTTP E2E 137/137。正常 Hook 格式化提交 c0990870e13e8cf143af144344c3f96d49b563ae 已推送，五文件远端差异仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、databaseInitialized/providerReady/providerClosed/readOnlyBoundaryVerified/authorizationReadVerified/missingProjectDenied=true、providerSwitched=false，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释，退出 0、工作区干净。维护者明确授权 Squash 合入 02087974c7cba37857cae1984c0a5fc2a09fb16d；无额外远端 CI 记录。E-157 的 Windows 类型修复已复验，历史隔离库写入测试未执行。

新增共享 Prisma8AuthTransactionPort、Prisma8SessionOperations 与 Prisma8OidcLoginOperations；共享层仅使用参数化 raw/query/execute，历史候选保持原构造签名、隔离库名、只读模式、隔离级别、专用随机测试 Issuer 及旧清理定时器门禁，独立原生实现通过 Prisma8Service.readTransaction/writeTransaction 接入新生成 Contract。原生写事务明确拒绝只读配置，在同一 ReadCommitted 事务业务执行前后复核真实业务库、角色、Schema、PG19、集群标识（配置时严格比对）、原生 marker core_hash、可写模式及非恢复状态，后置校验抛错依 SDK 事务约定回滚。保留会话十秒/OIDC 五秒事务超时、主体共享锁与独立摘要、租户主体会话精确撤销、State/浏览器绑定摘要、PKCE S256、AES-GCM、Nonce、一次性 FOR UPDATE 加条件更新和按 Issuer 的 128 条有界清理。原生身份模块仅绑定现有会话及 OIDC 服务令牌、共享授权模块与原生数据库，不挂 HTTP 路由，不导入旧数据库模块；旧正式根模块不变。只读烟测覆盖随机不存在会话、Bearer/Cookie 拒绝、会话签发撤销与 OIDC 创建消费清理的拒绝，使用内存合成 OIDC 配置和禁止网络访问的发现替身；原生模块暂不启动清理定时器，正式根模块切换后另行验收。

协作容器无固定 Prisma SDK、NestJS 依赖、pnpm/vp 和维护者数据库，不能执行完整工程类型检查或真实烟测；TypeScript 5.8.3 --noCheck 转译与远端 Blob d9dfed983c91273f13cc6da2698ef8ed29e50327 一致的事务包装器及 Blob 14712538534a11746fa32507f4579581ab292f7a 一致的原有身份边界，Node.js 22.16.0 实际模拟回归 6/6（正常提交顺序、只读早拒绝、错误/缺失身份、后置漂移模拟回滚、业务异常、原只读查询）；不代表实际 PostgreSQL 提交回滚或 SDK 类型已验证。静态逐字比较原候选移入共享层的八条业务 SQL 完全一致，新增 9 项身份 Vitest 和 1 项模块装配断言待 Windows 实测；历史 4 项会话及 5 项 OIDC 单元测试亦须回归。未执行数据库写入、重复初始化、历史迁移或真实 IdP 调用。

### 2026-11-27 · PR #245 E-158 双 Contract 身份端口类型修复

维护者 Windows 首轮 Core 构建、Prisma 7 客户端与新原生运行时契约离线生成（databaseAccessed=false）、共享配置通过；全新专项 28/28、运行时 7/7、身份与装配 58/58、HTTP E2E 63/63，合计 156/156。vp check --fix 报历史会话与 OIDC 候选 operation(tx) 两项 TS2345，原生身份测试 timeout 默认值一项 typescript(no-useless-default-assignment) 警告（451 受检文件）；格式化完成但增量退出 1。日志未提供本机 HEAD，后续独立检查、文案、文档、构建、真实烟测未运行。

根因为共享端口 Pick<Prisma8Transaction, raw/query/execute> 仍携带新原生 Contract，历史 Contract 的主键声明缺少新生成物要求的 name，raw.sql 类型不可赋值。改为仅暴露参数化文本查询与影响行数的共享端口，两套适配器分别以自身强类型事务构造和执行 SDK 计划；保留相同的八条业务 SQL（模板逐字核对）、参数、事务超时、历史隔离库/Issuer 门禁、原生前后边界及只读拒绝、业务锁和影响行数判断。不跨契约断言、不拼接 SQL、不新增连接或修改生成产物。返回列缺失或非文本时失败关闭；移除测试模拟函数冗余默认值。新增两项 Vitest 候选覆盖两代适配器参数转发及异常行、原生签发遇异常行模拟回滚。

协作容器 Node.js 22.16.0、TypeScript 5.8.3，以最小 SDK 类型模型（两代 Contract 主键 name 差异、参数化 raw/query/execute 签名）复现旧端口类型不兼容并通过新端口 strict/noUncheckedIndexedAccess/exactOptionalPropertyTypes 检查；四项独立模拟测试通过，覆盖两代适配器参数转发、影响行数及缺失/继承/非文本列拒绝。该模型不等于已安装 Prisma 8 RC 或仓库 TypeScript 6；协作容器无固定 SDK、完整依赖、pnpm/vp 或本机 PostgreSQL。Windows 完整增量质量门禁及真实只读烟测仍待复验。保持 Draft，不切换正式根模块、不启用定时清理、不执行数据库写入或迁移。

### 2026-11-27 · PR #245 E-158 结案及原生工程查询接管候选

维护者 Windows 复验全新专项 28/28、原生运行时 7/7、身份与装配 60/60（原生身份 11/11）、HTTP E2E 63/63，共 158/158；Vite+ 613 格式文件/451 受检零警告错误、中文 478、Markdown 97、NestJS 构建和 git diff --check 均通过，增量退出码 0。正常 Hook 格式化提交 da0c6a5eb348e5c4238b032bf30eed26f0ee937b 已推送，核对 13 文件差异仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释及存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436 一致，databaseInitialized/providerReady/providerClosed/readOnlyBoundaryVerified/authorizationReadVerified/sessionReadVerified/identityWriteDenied/oidcDiscoverySkipped/missingProjectDenied=true，providerSwitched=false，退出 0、工作区干净。维护者明确授权 Squash 合入 feat/mvp-first-integration 的 961c4b0278d3de5fbd4fdc3515b3783fb58f43e8；E-158 类型与 Lint 复验关闭，真实身份写入、并发消费及回滚仍未验收。

将已实现的历史 Prisma 8 工程查询候选五项业务逻辑抽出 Prisma8ProjectQueryOperations，历史构造签名、隔离库名、读已提交且非只读事务门禁不变。原生 Prisma8RuntimeProjectQueryStore 和独立 Prisma8ProjectQueryModule 仅使用已验收 Prisma8Service/Prisma8DatabaseModule，不增加连接池、控制器或正式根模块。将 E-158 已验收的参数化文本适配器移至数据库公共层 Prisma8TextTransaction，分别使用历史与原生强类型 SDK 事务构造计划，增加 BigInt 参数支持并保留身份适配器原错误文案；工程端口仅暴露 queryText 与完整 ACL 投影，不暴露 executeCount。

五条业务 SQL 模板逐字比较一致，保留租户/主体/工程联合条件、工程 ID 升序及稳定游标、历史修订号 BigInt 倒序分页、最多 100 条、轻量摘要与原 SHA-256/元数据完整性、发布预检 head 一致性。详情、历史列表、指定快照及发布预检必须先取得同一工程共享锁，再查询完整权限集合并使用既有纯策略复核，拒绝未知权限；不得把前置 Guard 当成锁内授权。原生列表允许严格只读，四项锁内查询要求非只读事务配置（PostgreSQL 不允许 READ ONLY 执行 FOR SHARE），在取得事务前调用现有 assertWritable 拒绝，不通过无锁替代、自动改变连接模式或 DML 绕过；正常非只读模式仅执行 SELECT/ORM 查询，统一由 readTransaction 在同一 ReadCommitted 事务前后核验真实身份与标记，超时十秒。

协作容器 Node.js 22.16.0 使用与远端 Git Blob 18e7d905a9d1b3c70b5e0301bc728c01d43cb4a1 一致的 Prisma8TextTransaction 源码，执行 node --experimental-strip-types --test 的六项独立模拟测试，6/6 通过，覆盖两代参数化 BigInt 转发、影响行数、缺失/继承/非文本列及调用方错误消息。源码迁移的五条业务 SQL 模板已静态逐字比较一致。容器 DNS 无法访问 GitHub、未安装固定 Prisma SDK、NestJS、pnpm/vp 或维护者 PostgreSQL；新增十项仓库 Vitest、一个模块装配断言、历史/身份回归、完整 Windows 质量链与真实只读烟测均待执行，不声称真实锁并发、正向授权工程读取或写事务通过。真实烟测扩展为随机不存在主体的空工程列表与四项锁查询提前拒绝，新增 projectListReadVerified、projectLockedReadDenied；原全部字段保留，providerSwitched=false。未执行数据库写入、历史迁移、重复初始化或正式 HTTP 启动。后续工程创建/追加版本的 CAS、审计与发布初始状态事务单独迁移并验收。

### 2026-11-27 · PR #246 验收关闭与全新原生工程写入

PR #246 维护者 Windows 专项 175/175（全新 28、运行时 7、工程查询 16、身份与装配 61、HTTP E2E 63），Vite+ 617/455 零警告错误，中文 482、Markdown 97、构建及增量退出 0；实际 PostgreSQL 19 只读烟测 FRESH_PROVIDER_SMOKE_READY，projectListReadVerified/projectLockedReadDenied/missingProjectDenied=true、providerSwitched=false、指纹及 12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释一致。验收 HEAD 2a9e4c2b47611dde4764a7097a7c6af16a06a83d，合并 c4ebce33dc210e5e4b38492f37f726aede28ed22。

本批只开发全新原生写事务：原有九条业务 SQL 模板静态逐字核对，新增十一项原生 Vitest 模拟回归，独立模块装配及真实只读烟测新增 projectWriteDenied 标志。协作环境无法安装固定 SDK、执行完整 Windows 工具链或连接维护者数据库，新增测试、完整编译与真实烟测待验收；模拟拒绝不等于真实 PostgreSQL 回滚。不得为本批运行历史数据库或迁移专项。

### 2026-11-27 · PR #247 原生工程写入验收及 E-159 修复

维护者 Windows 在 2cdbbd7441c7bb7bc7b74d5cfbba9b7ff3f1c781 完成全新专项 28/28、原生工程写入 11/11、查询 10/10、模块装配 9/9，共 58/58；Vite+ 619 格式文件/457 受检文件零错误但一条 vitest(require-to-throw-message) 警告，中文 484 文件、Markdown 97 份、NestJS 构建、git diff --check 及增量退出码 0。正常 Hook 格式化提交 bc8c9ecd03988c97c1349427be59f9aca7c374c4 已推送，三文件差异仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释一致，全部既有只读核验及 projectWriteDenied=true，providerSwitched=false，退出 0、工作区干净。

后置身份漂移夹具将 role 改为 wrong，实际由 requirePrisma8RuntimeIdentity 抛出“Prisma 8 运行时数据库身份、标记或连接边界不一致”。仅将无参数 toThrow 改为该确定文案，保留边界执行顺序、模拟拒绝及未提交断言，不改变业务 SQL、提供方或数据库。静态复核唯一替换及该文件无无参数 toThrow；Windows 原生写事务定向测试、Vite+ 零警告及中文/文档检查待复验。 保持 Draft，维护者已同意继续，但零警告复验完成前不合并。无旧库迁移、初始化或真实业务写入。

### 2026-11-27 · E-159 复验关闭与全新原生发布仓储验收边界

维护者 Windows E-159 复验 HEAD 8d18844f189afb726a27e95f66b84ffeda41e7b2：原生工程写入 11/11、619 格式文件、457 受检文件零警告/Lint/类型错误、中文文案 484、Markdown 97、git diff --check 均通过，退出码 0、工作区干净。此前 58/58 增量及 PostgreSQL 19 真实 FRESH_PROVIDER_SMOKE_READY（projectWriteDenied=true、providerSwitched=false、指纹和结构数量一致）通过，修复只修改测试及文档，未改变业务或烟测代码。维护者明确授权，PR #247 已 Squash 合入 feat/mvp-first-integration 的 6ef45e964c2b2bb87b4a01eed1e66cd3321fda9d。E-159 已关闭。

协作容器 Node.js 22.16.0 对从远端源码摘取的请求解析、语义哈希和十进制安全整数校验逻辑（Unicode 等价转义、最小领域错误类）运行 node --experimental-strip-types --test，6/6 通过；验证发布/回滚白名单、代次、UUID、摘要字段顺序与作用域、非规范整数和溢出。远端静态核对 13 条参数化 SQL、2 条 DML 仅位于固定门禁之后、15 项新增 Vitest 无无参数 toThrow。协作容器 GitHub Git 网络 DNS 不可达，未安装固定 Prisma SDK、pnpm/vp 和完整 NestJS 依赖，新增仓库 Vitest、类型检查、构建、真实 PostgreSQL 烟测待 Windows 实测；未执行真实业务写入、发布、回滚、旧迁移、重新初始化或正式根模块切换。模拟拒绝或幂等重放不等于真实成功发布事务通过。

新增原生只读烟测标志 releaseLockedReadDenied、releaseWriteDenied、rollbackWriteDenied；此前全部标志及存储指纹/结构保持不变。通过只读拒绝并不证明具有真实授权的当前发布正向读取或写入回滚已经验收。

### 2026-11-27 · PR #248 已验收与正式原生根模块待验收

维护者 Windows 完成 PR #248 全新专项 28/28、原生运行时 7/7、发布/回滚 15/15、工程写入 11/11、工程查询 10/10、装配 9/9，共 80/80；Vite+ 621 文件格式正确、459 受检文件零警告/Lint/类型错误、中文 486、Markdown 97、NestJS 构建及 git diff --check 均通过，增量退出码 0。格式化提交 ef817ad58bb2eae05322d674c8b3353cc5494ad8 已推送，三文件差异为排版与尾逗号。真实 PostgreSQL 190000 FRESH_PROVIDER_SMOKE_READY，原存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释一致，releaseLockedReadDenied/releaseWriteDenied/rollbackWriteDenied 及既有只读标志均 true，providerSwitched=false，退出码 0，工作区干净。维护者明确授权，PR #248 已 Squash 合入 feat/mvp-first-integration 的 a6b388334addb25b39e3a06a9f4b2da77339b09c。

新增两项原生 OIDC 清理生命周期测试及两项正式根模块 HTTP E2E，现有九项模块装配断言更新为实际原生路径；HTTP 工程 Mock 改为直接授权读取端口，不再借用旧 Prisma 7 Mock ORM。真实 Provider 烟测编译实际 OidcEnabledAppModule，覆盖两个正式 Controller、唯一原生服务、旧 DatabaseModule/PrismaService 未注册、两个工程令牌与原生实例相同及原生授权/会话绑定。烟测仅对进程模块导入临时设置同步静默日志并恢复原环境值，强制真实业务库严格只读且禁止 IdP 网络发现，不监听 HTTP 端口，不启动过期清理。成功后由探针本身返回 nativeRootAssemblyVerified、singleNativeProviderVerified、legacyProviderAbsent、providerSwitched=true；独立 runtime-review 不验证根模块，不能代替本烟测。

协作容器 Node.js 22.16.0、TypeScript 5.8.3，实际执行正式身份及工程持久化模块两个精确 Git Blob（dc6c9db63cb1b79f14a0d0ba1b475bd50410040e、d945547c8c30b3fb4f79388a26bd31b531891cd6）的 SHA-1 核对、语法解析及转译，均通过；未执行完整仓库类型检查、Vitest、NestJS 装配、真实 PostgreSQL 烟测。协作容器 GitHub Git 网络 DNS 不可达且无固定仓库依赖、pnpm/vp；本次没有真实数据库写入、重新初始化、历史库迁移/验收、正式应用监听或生产发布。 预计全新专项 28 项、原生业务与装配 Vitest 64 项、HTTP E2E 65 项，共 157 项。完整质量门禁和新根模块真实烟测均须维护者 Windows 实测，不得沿用旧候选烟测成功状态宣称正式根模块已验收。

## 2026-11-27 · PR #250 原生清理首次 Windows 验收及 E-160

维护者在 PR #250 完成锁文件刷新及冻结安装（pnpm 12.23.0，退出码 0，移除 98 个包及三项 Prisma 7 直接依赖），离线原生契约生成指纹及结构数量不变；依赖目录 13 清单/54 Catalog、共享配置、环境、中文文案 365 文件、全新专项 28/28、CLI 4/4、双框架及服务端类型检查、82 文件 966/966 单测均通过。Vite+ 498 格式文件/339 受检零错误、两条条件断言警告；OIDC 身份预绑定 13/14，旧错误正则导致 ready 退出码 1，之后的阶段未运行。维护者已推送锁文件及排版提交 `fb46b1d6710deea055fa90a92b4df97c3a2c73db`。

E-160 修复仅调整中文注释测试和身份标记拒绝测试：统一主流程断言、精确异常文案、预览与写入均拒绝且回滚，无插入或提交。原生模型与属性注释收集逻辑及两项缺注释反例已静态复核，未执行 Windows Vitest/Vite+ 或完整 ready，不视为已验收。后续须复验两个定向测试、零警告 vp check、完整 ready 和已初始化数据库的只读 Provider 烟测；不重新初始化数据库，不执行真实身份写入。

### 2026-11-27 · PR #250 最终通过与原生 Docker 七服务候选

维护者 Windows 已完成 PR #250 最终复验：中文注释 2/2、OIDC 身份 14/14、全新安装 28/28、CLI 4/4、82 个文件 966/966 单测、6 个文件 65/65 HTTP E2E；498 格式文件、339 受检零警告/Lint/类型错误，中文 365 个自有文件、文档 97 份，React/Vue/NestJS 构建通过。React 单个 chunk 591.62 kB 的构建体积警告暂保留。锁文件刷新与冻结安装已通过，移除 Prisma 7 三项直接依赖及 98 个包。真实 PostgreSQL 19 只读 FRESH_PROVIDER_SMOKE_READY，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释一致，所有原生根模块及只读标志为 true，最终退出码 0、工作区干净。远端验收提交 dbab7c2a7ca3737e23fd451811aef92981378801，维护者明确授权，PR #250 已 Squash 合并至 feat/mvp-first-integration 的 94106b29b328833d944f35361004411b5a3ddab2。E-160 已关闭。

协作环境 Node.js 22.16.0 对从当前远端原生 URL 解析函数提取的类型擦除片段及同等参数断言运行 node --test，2/2 通过（宿主两模式不变；容器允许路径及九种非法配置拒绝）。从远端启动编排和测试文件提取新增/调整的四个模拟编排用例，在 V8 隔离环境以基础等价断言执行，4/4 通过（启动顺序及秘密仅标准输入、数据库失败不启动本次应用、烟测失败不报告成功、基础设施入口独立）。这不是完整仓库 Node/Vitest 测试或真实 Docker 验收。Docker、pnpm、Vite+ 及固定依赖在协作容器不可用，Git 网络 DNS 不可达；Windows 增量测试、完整构建和实际七容器启动待验收。

本批完整 Docker 专项预计 18/18、全新安装专项 29/29、数据库配置保护 8/8；真实 Linux 容器隔离构建、PID 1 SIGTERM 与已初始化库七服务启动待 Windows 实测。真实 OIDC 登录、授权业务写入、生产部署仍未验收。

### 2026-11-27 · PR #251 真实验收及 Docker HTTPS 候选验证

PR #251 维护者 Windows：Docker 18/18、数据库配置 8/8、全新原生 29/29，合计 55/55；Vite+ 499 格式/340 受检零警告错误、中文文案 366 文件、文档 97 份、NestJS 构建、真实 Linux 镜像隔离、PID 1 SIGTERM、七服务启动及 PostgreSQL 19 原生只读烟测均通过，两次验收退出码 0。远端最终格式提交 46de15eb15210e97f4195c80c61a211184807c08 经核对与明确授权 Squash 合并 71585ee998f6f6e72bf8042e231165128d7a9a76；维护者随后同步该 SHA，七服务运行、Vite+ 340 受检零警告错误、工作区干净。

本批实际局部验证：Node.js 22.16.0 使用临时自签根及回环 IP SAN 叶证书，执行候选探针的真实 TLS 六项检查（固定六 GET 路径及流关闭、错误 CA、重定向、冲突缓存指令、受保护路由意外开放、非法端口），六项通过。真实 Nginx 隔离夹具从 Git Blob 4589ca30a08346a9217183cb35bd2cad0397a967 模板仅替换容器地址/端口、证书及静态目录路径，语法检查、HTTPS 六路由和原 HTTP 保持三项通过。真实上游与代理重复 no-store 的初次失败已复现并修复（E-161）；修复后 Node 与 Nginx 复验均通过，探针 Blob 471574addbead49c7c467b1616ce34e3b0548d3b 与实测源码一致。从远端启动编排及测试提取 8 项实际断言在 V8 隔离环境模拟文件读取、Docker/数据库/TLS 子进程，8/8 通过，未运行完整 node:test 22 项。协作环境没有 Docker Desktop、固定 pnpm/Vite+ 和实际项目依赖，真实 Windows Docker 镜像、Compose 端口绑定、现有 mkcert CA、双端浏览器渲染及完整质量链均待维护者验证。未启动真实 Keycloak 登录、不进行数据库写入。

### 2026-11-27 · PR #252 真实验收与 Keycloak Discovery/JWKS 候选

维护者 Windows 在候选 HEAD 3e677cd2dca74b0d621cb8bed029018f8b5e62a0 实测 Docker 22/22、环境和 LF、中文文案 367 文件、Markdown 97 份、Vite+ 500 格式/341 受检零警告错误、git diff --check、四镜像构建、七服务运行、容器原生只读、双端 HTTP 及宿主 HTTPS 探针均通过，增量与真实验收退出码均 0。正常 Hook 格式化提交 56f48c2f81e9df95f9d97253098abef300ea665d 已推送，远端三文件差异仅 Markdown 围栏及 JavaScript 排版，无业务变化；无审查阻塞或额外远端 CI 记录。经维护者明确授权 PR #252 Squash 合入 feat/mvp-first-integration 的 b1218c0fd290344cf152500b4105e24ee9b29745。E-161 已关闭。日志未包含双端真实浏览器渲染证据，不将其视为浏览器或登录验收。

本批协作环境 Node.js 22.16.0 实际运行与远端 Blob 字节一致的独立探针、宿主报告对照模块和离线测试（核心 bcd4a4637a775ffcb213324d6b2a75220198d939、宿主 5010374d7bbfd2aa509e920ddafe7ae32a94ab39、测试 58d5c3856605983f42086a9b36f18b33226c50db）：10/10 Node 内置测试通过，实际 RSA 2048/1024 密钥只在内存临时生成，验证元数据与签名公钥一致性、错误 Host/IP、输入、脱敏机器退出码；既有 mkcert CA 读取函数在局部测试使用注入替身。独立 OpenSSL 临时 CA 及 IP SAN 叶证书的实际 Node HTTPS 夹具七项通过（正确 CA、错误 CA、正确 CA 错误 IP SAN、302、超大响应、非法 JSON、元数据外部 JWKS 地址），未使用真实 IdP；无密钥进入 Git。三份代码 Node 语法检查与 TypeScript 5.8.3 allowJs/checkJs/noEmit 局部检查通过，不等于项目 TypeScript 6/Vite+。真实中文检查器 Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 局部复现 19 处机器码误识别，修复后 10 文件通过并再次运行 17/17 Node/TLS 测试。新增 E-162。远端实际编排与配置测试提取三项在 V8 隔离环境以固定模拟文件/子进程验证 3/3；并核对既有 ready 只包含离线 test:docker，未注册真实探针。协作环境无 Docker Desktop、pnpm/Vite+ 或完整仓库依赖，尚未执行 Windows test:docker 35 项、全仓检查、新镜像启动、真实 Keycloak 双视角或登录；未访问用户数据库或写入资源。

### 2026-11-27 · PR #253 真实验收与正式 OIDC Docker 传输候选

维护者 Windows 在候选 HEAD f75b7e6fd06f7031b475b62be7b30b0b8f0e8a05 实测 Docker 35/35（编排 25、Keycloak 探针 10），环境/LF、中文文案 370 文件、Markdown 97 份、Vite+ 503 格式/344 受检零警告错误、git diff --check、四镜像构建、七服务运行、容器原生只读、双端 HTTP/HTTPS 及真实宿主与容器 Keycloak Discovery/JWKS 一致性均通过，增量与真实验收退出码均 0。正常 Hook 格式化提交 b74a3fe6b8ac5e2d1b2d4da9dfb2524d4375799d 已核对五文件仅排版；经维护者授权 PR #253 Squash 合入 feat/mvp-first-integration 的 b5378e263962d25883894e3416038472f845f1cb。E-162 已关闭。尚无正式授权码兑换、ID Token 验签或登录会话实测证据。

协作环境 Node.js 22.16.0：适配器与六项离线测试 Git Blob f504d387e3bf924d4fd8676901758cad2cfc4a61 / d54227b47f5d5c11af164d08af4d82c8de92fd44，远端回读与本地相同。node --experimental-strip-types --test 六项通过。使用临时自签根、独立错误根与 IP SAN/DNS SAN 叶证书，在真实回环 HTTPS 服务上复用实际 exchangeDockerOidc（测试仅替换物理连接地址、保留公开 Host 和证书身份规则），正确 TLS、错误 CA、错误 SAN、重定向、超限响应、响应期间取消、POST 表单及 401 错误状态七项通过。合计 13/13。TypeScript 5.8.3 strict/noEmit 局部检查使用上游固定 6.9.1 CustomFetch/CustomFetchOptions/FetchBody 的最小声明及本地 Node 类型，通过；九份变更 TS/MJS 按仓库中文扫描规则静态复核无命中。不是完整项目 TypeScript 6、Vite+ 或实际 openid-client 运行。Git 网络 DNS 不可用、协作环境无 pnpm/vp、未取得完整项目依赖，故完整 test:docker（预计 41 项）、Discovery/回调 SDK 回归、正式构建、新容器真实 Discovery/JWKS、真实登录与写事务仍待维护者 Windows 验收。仅向临时测试 HTTPS 服务发送合成授权码与 Basic 夹具，未对用户 Keycloak 发送 POST、未读取真实凭据或访问数据库。E-163 为源码核实缺口，待真实 SDK 回归。

### 2026-11-27 · PR #254 验收与 Docker 常驻原生只读数据库连接候选

维护者 Windows 实测 PR #254：Docker 编排/只读探针/传输 41/41，Discovery 9/9（含真实 SDK 合法及错误 RSA 签名），Callback 12/12，共 62/62；Vite+ 505 格式文件/346 受检零警告错误、中文文案 372、Markdown 97、NestJS 构建及 git diff --check 通过，增量退出码 0。四镜像构建、七服务、容器原生只读、双端 HTTP/HTTPS、宿主与容器正式 OIDC Discovery/JWKS 通过，真实验收退出码 0。验收起点 d4494ef95e7b8c2aa0af799cfe0b9f68cfdbb20c，Hook 格式化提交 8f517321f2f4d2b10f85e960438f9b6db18f0821 经远端逐文件核对仅排版，无语义变更；维护者明确授权 Squash 合入 feat/mvp-first-integration 的 88024689f43419a01f9008b047643181498b853c。E-163 SDK 验签回归关闭，不代表真实 Keycloak 授权码、登录或写事务已验收。

协作环境 Node 22.16.0 使用真实临时目录、原 Prisma8 运行时 URL 边界执行新增绑定专项 7/7：默认模式、冲突拒绝、固定容器 URL、错误凭据/标记/集群/额外字段、首次创建与原文件不覆盖、漂移拒绝及目录冒充文件。新增配置/宿主绑定/专项 Git Blob 分别为 241afd5f65d5a949f0b36a21c770d33bb59dd027、eac4d4a342626ff185a041fbaae3afae7be27d8e、c5450868c06c3a869a4ab9b902d811e979853207，远端与局部实测一致；原运行时边界只修改注释。TypeScript 5.8.3 strict/noEmit 局部检查通过，非完整仓库类型检查。V8 隔离执行远端编排和测试的实际同步逻辑，以模拟 Docker/本地文件接口执行 25/25，原有 Prisma URL 解析一项因无 WHATWG URL 跳过；其中首次绑定准备顺序、绑定失败停止、常驻报告缺失拒绝均通过。使用远端中文扫描器实际逐行规则检查 17 个变更自有代码或配置文件，零失败且 LF。新增 5 项常驻根模块 HTTP E2E、默认根模块 1 项隔离回归均尚未在真实 Nest/Vite+ 执行。完整 test:docker 预计 49 项（26+10+6+7），全量服务端 E2E、实际 TypeScript 6、Vite+、Windows Docker Desktop 单文件绑定的非 root 可读性、真实数据库常驻连接及现有 OIDC 双视角回归尚待实机验收。本批未访问或写入实际数据库，不修改卷或根 .env，不启动认证或工程 API。

### 2026-11-27 · PR #255 常驻数据库真实验收与 E-164 候选修复

维护者 Windows 在 de8dc9e07e2fe265658984b7cf6c662830b89db9 实测 NestJS 构建与类型检查、Docker 49/49（四套件）、HTTP E2E 7 文件/71 项（常驻模块 5/5、默认根模块 13/13）、环境与 LF、中文文案 377 文件、Markdown 97 份、git diff --check 均通过。Vite+ 510 文件格式正确、351 受检文件 1 条 vitest(expect-expect) 警告、0 错误，增量退出码 0，但零警告门禁未通过。四镜像构建、七服务启动、常驻 NestJS Prisma8Service 原生严格只读连接、独立容器原生只读、双端 HTTP/HTTPS 以及宿主与容器正式 OIDC Discovery/JWKS 全部通过，真实验收退出码 0。维护者格式化提交 bf7b408883d6a427dac4e3e7d986edef827b6c79 的十文件差异核实仅排版及 Markdown 围栏修复。

E-164 为 E-012 同类问题。仅修正 app.e2e-spec.ts 默认根模块数据库接口隔离回归，保留原 Supertest 404 校验并增加 Vitest 显式状态断言；修复提交 a2829cad1b38b611fcbe1439b1f4fc736744c467，Blob 71eee900f3771ae3cea1d333c0f6a97973f0abbd。远端回读仅预期修改，隔离模拟实际测试体的 404/200/503 状态行为 3/3，通过不等于真实 E2E 或 Lint。完整 Vite+ 与 HTTP E2E 未在协作环境运行，待维护者增量复验零警告并通过后按授权合并。此次只修改测试与文档，无业务代码、容器配置、数据库、认证或依赖变化，已通过的真实 Docker 验收证据保留，无需重新构建镜像。

### 2026-11-27 · PR #255 结案与容器原生临时事务候选

维护者 Windows 在 HEAD e7be1b522cf66e507ab7e2af5d83e61d51cb98b6 复验 HTTP E2E 7 文件/71 项、Vite+ 510 格式文件/351 受检零警告、Lint、类型错误、Markdown 97、git diff --check，退出码 0、工作区干净；前一轮 Docker 49/49 与真实七服务、常驻原生严格只读连接、双端 HTTP/HTTPS、正式 OIDC Discovery/JWKS 验收有效。维护者明确同意后 PR #255 Squash 合入 feat/mvp-first-integration 的 1870937aa0c2d77103c06a55f219491a1c87dd34，E-164 关闭。未取得额外远端 CI 运行记录。

本批 Node.js 22.16.0 使用实际 node --experimental-strip-types --test 执行新增脚本 8/8，通过。四份本地文件与远端 Git Blob 一致：探针核心 63f238364b3be7cf4cfc55de720b6556e6207d03、测试 2d1c5e994582ec58ac20f9bd8e81e143ad6e5477、绑定配置 365e5a13c2d034e1fdbfbc9c870f7acf800829ea、运行时边界 7f25a15bbaad4ac7599a94119e221a72d2aa0b77。覆盖精确确认、固定地址和集群、模式隔离、提交与回滚模拟回读、不同后端会话、影响行数和清理失败。使用远端宿主编排 a86b1dfc5686c154cd841342d6b656c604d59085、测试 5e5175e5197c64829098d842faf5e5d93e7353ce 的实际相关函数和三个新增测试在隔离 V8 执行，注入断言、空进程环境、模拟 Docker 和数据库验证，3/3 通过；初次摘取未移除 export、随后缺少 process，修正夹具后通过，非项目源码故障。未运行完整 60 项 Docker 专项、真实 SDK、NestJS 构建、Vite+ 或 Docker Desktop，协作环境没有完整依赖或 Docker，GitHub DNS 不可达。真实临时表执行单独授权，尚未执行任何数据库 DDL/DML。常驻只读服务及 OIDC 开关不变。

### 2026-11-27 · PR #256 E-165 最小修复候选

维护者 Windows 类型检查与原生契约离线生成成功，存储指纹保持 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表、85 字段、36 CHECK、20 索引、13 外键、119 注释。Docker 实测 59/60，临时事务 8/8；宿主编排第三项错误断言失败，增量退出码 1，后续未执行。E-165 仅修正 Node 原生异常匹配方式，同一测试三个预期改为精确 name/message 对象。协作容器 Node.js 22.16.0 原生断言局部复现旧版失败退出 1，修复后三组诊断及额外负例两项测试全部通过退出 0。测试提交 ea109ccdead21c08bbd7b504873c388637a44113，远端 Blob a9136d9c7df17d9fec5ac3c9454aae2e221cf158，修复测试循环 FNV-1a bebd0a69 与实际本地片段一致。上轮自定义 V8 断言没有模拟 Error 字符串表示，是此次漏检原因。未执行全量 60 项、HTTP E2E、Vite+ 或真实 Docker；无生产源码、依赖及数据库变更。PR 保持 Draft，待维护者完整复验；临时表 DDL/DML 仍需独立确认。

### 2026-11-27 · PR #256 增量复验与真实 Docker 常驻只读回归

维护者 Windows 于 2026-11-27 在 HEAD 47b84f8e2ece8cffebe931013b1cca865dc3cc41 完成两轮增量验收，均退出 0；Core 编译、Prisma 8 原生契约离线生成（databaseAccessed=false）、NestJS 类型检查、Docker 五套件 60/60（独立临时事务模拟 8/8）、HTTP E2E 七文件 71/71、环境及 LF、中文文案 380 文件、Markdown 97 份、Vite+ 513 格式文件/354 受检文件零警告、Lint、类型错误及 git diff --check 均通过。首次增量后工作区干净。存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，12 表、85 字段、36 CHECK、20 索引、13 外键、119 注释保持一致。

同一候选的四个 Docker 应用镜像构建、七服务启动、容器独立原生只读及常驻连接、React/Vue HTTP 和宿主 HTTPS、宿主与容器正式 OIDC Discovery/JWKS 严格只读验证均通过，常驻只读回归退出 0。OIDC 登录尚未启用。没有真实临时表 DDL/DML、SDK 实际提交/回滚/清理、正式业务写入或浏览器登录证据。 维护者格式化提交 47b84f8e2ece8cffebe931013b1cca865dc3cc41 与此前候选 83ba2f3ba6585691f0f08696e230f2d1de637c73 的五文件差异已逐项核对，仅为排版，E-165 关闭。

下一项仅为本机已运行的固定 server 容器独立临时事务验收。已有入口为 `pnpm run docker:db:transaction:probe --confirm-temp-transaction-probe`，须由维护者明确确认后在本机执行，严格复核当前数据库、集群、契约和常驻绑定后，仅操作 `pg_temp.adui_scada_native_tx_probe`。宿主成功必须同时校验内部状态 DOCKER_NATIVE_TRANSACTION_READY、提交、回滚、同一后端、临时表移除及 Provider 关闭均为 true，businessDataWritten 为 false。失败返回非零并保留现场，不自动重试、初始化、迁移、清理容器或卷。成功后再核对常驻只读回归、OIDC 未启用及服务状态。当前仅记录维护者提供的实测日志，协作环境未执行新的 Docker 或数据库操作；PR #256 保持 Draft，真实事务和合并仍待验收。

### 2026-11-28 · PR #256 容器原生临时事务真实验收

维护者于 2026-11-28 提供 Windows 本机真实执行记录：`pnpm run docker:db:transaction:probe --confirm-temp-transaction-probe` 成功，宿主按现有七字段严格机器报告核验实际提交、跨事务回读、主动回滚恢复原值、同一 PostgreSQL 后端会话、临时表移除和 Provider 关闭，且 businessDataWritten=false。随后 `docker:oidc:probe`、`docker:ps` 与 `git diff --check` 全部成功，七服务均运行，OIDC 登录尚未启用，最终退出码 0，`git status --short` 无输出。日志未独立打印本次 HEAD；上轮已验收生产源码 HEAD 为 47b84f8e2ece8cffebe931013b1cca865dc3cc41，当前远端 02f3e2c438a0de1cdda17da33fd0778f817cf34b 相对此仅三份验收文档追加，无生产代码或配置变更。此次真实事务仅涉及会话临时表，不证明正式业务表写入、角色最小权限、正式 OIDC 登录或发布安全门禁已验收。

结合前一轮 60/60 Docker 专项、71/71 HTTP E2E、Vite+ 零警告及真实镜像构建和常驻只读回归，独立原生临时事务专项已通过。维护者明确同意继续合并；新增记录仅为文档，未在协作环境重新执行全仓文档检查。真实正式业务连接及登录、工程读写仍须单独评审和验收。

### 2026-11-28 · PR #257 双库角色只读核查候选

协作环境 Node.js 22.16.0 实际执行新增角色核查核心及测试的 node --check 和 node --test，8/8 通过。远端 Git Blob 分别为 ef9dc9d5810457d0d9e745fdf8ca5872bee34ffb、7115a369da54aacf7bb3324badc25c0d0a9215f5，与本地实际执行文件一致。已逐项核对入口、参数白名单、严格契约验证分支及 package.json 质量链；未运行完整 Docker 68 项、Prisma 8 全新专项、全仓 Vite+、env/messages/docs 或真实 PostgreSQL 19 目录查询。

局部 8 项使用原生 node:test 与 node:assert/strict，验证共享超级用户及模拟权限收窄均不能获得正式准入、固定双库前后只读身份、缺失表/权限/标记、身份漂移、两库角色摘要不一致、独立连接及关闭失败、异常脱敏和 Keycloak 对象名不输出。PostgreSQL 19 的访问权限查询函数（has_*_privilege、pg_has_role 的 USAGE/SET、acldefault/aclexplode）已核对[官方文档](https://www.postgresql.org/docs/19/functions-info.html)，但未在真实数据库执行新增 SQL，不声称 SQL 或角色权限实机验收通过。

Windows 增量：`pnpm run test:docker`（预计 68 项）、`pnpm run test:prisma8:fresh`、`pnpm run env:check`、`pnpm run messages:check`、`pnpm run docs:check`、`vp check --fix`、`vp check` 和 `git diff --check`；然后单独执行 `pnpm run docker:db:role:review`。预期固定状态 DOCKER_DB_ROLE_REVIEW_READY、directoryReviewPassed=true、admissionPassed=false、databaseWritten=false，退出 0；真实角色属性、权限数值和 Keycloak 对象数以输出为准。失败保留现场，不自动更改权限或重试。真实核查无需重建镜像，不改变常驻只读模式；B 阶段尚未授权，不执行任何角色创建、GRANT、REVOKE 或数据库写入。

### 2026-11-28 · PR #257 Windows 增量验收通过，真实双库目录待验收

维护者 Windows 实测 Docker 六套件 68/68（新增角色核查 8/8）、Prisma 8 全新专项 29/29，合计 97/97；环境及 LF、中文文案 382 文件、Markdown 98 份、Vite+ 516 格式文件与 356 受检文件零警告、Lint 错误及类型错误、git diff --check 均通过，增量验收退出码 0。格式化提交 8777837592c5bc0e81dae102608616f8d9922e17 已推送；相较候选 e821d861754106c378b000e4715a3d761762ea7c 的四文件差异已逐项核对，只有排版及测试对象展开中等价的冗余空对象回退清理，不改变数据库核查语义。

日志尚未包含 `pnpm run docker:db:role:review` 的实际 JSON 报告或退出码，因此不得将模拟测试成功认定为 PostgreSQL 19 目录、共享角色权限或正式运行身份验收。新增记录仅为文档，未重新运行本次文档检查。下一步单独执行现有只读核查命令并提供完整脱敏报告及退出码；无需重建镜像或重复已经通过的 97 项测试。真实核查通过前保留 PR #257 Draft，不合并、不推进角色或权限变更。

### 2026-11-28 · PR #257 真实双库角色目录核查通过

维护者 2026-11-28 Windows 日志显示从 8777837592c5bc0e81dae102608616f8d9922e17 快进至 21f574036cf02178ae48d3e6664ad983b0b32b6b；docs:check 98 份 Markdown 通过；docker:db:role:review 返回 DOCKER_DB_ROLE_REVIEW_READY、directoryReviewPassed=true、admissionPassed=false、databaseWritten=false，退出码 0，git status --short 无输出。真实 PostgreSQL 19.0（190000），存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，12 表、85 字段、36 CHECK、20 索引、13 外键、119 注释均一致。共享 adui_scada 角色为登录超级用户，CREATEDB、CREATEROLE、REPLICATION、BYPASSRLS、INHERIT 均 true，四类成员计数均 0，两个拟议独立运行角色不存在。两库当前角色直接拥有数据库且 CONNECT/CREATE/TEMP、PUBLIC CONNECT 均 true。两库 public Schema 的 owner=false、ownerPrivileges/USAGE/CREATE=true、PUBLIC CREATE=false；业务库 prisma_contract 直接拥有且可 USAGE/CREATE。两库额外非系统 Schema 均为 0、public 序列均为 0；SCADA 12/12、Keycloak 101/101 public 表均直接拥有且报告所列有效表与列权限全部存在；业务 marker SELECT 与 pg_control_system EXECUTE 均 true。

结合此前 Windows 97/97 自动化测试、环境/LF/中文文案/Markdown、Vite+ 零警告零错误和差异检查通过，A 阶段验收完成。维护者已同意继续合并。目录摘要不证明实际运行角色的精确授权、逐列 ACL、全部对象所有权或跨库拒绝；B 阶段按当前原生仓储真实需求和 Keycloak 对象管理需要另行评审，不直接修改角色、密码、所有权或 PUBLIC 权限。此次追加文档未重新执行全仓检查。

### 2026-11-28 · B1 固定角色准备预览候选

维护者已在 Windows 完成 PR #257 真实双库角色目录核查，退出 0，PR #257 已合并至 8d94a418021376d6803b16bb793eefcf4a79b280。B1 新增独立 docker:db:role:plan，复用真实双库只读核查与固定原生契约、集群和当前权限基线，仅生成两条 NOLOGIN 角色创建和六条精确授权 SQL 文本，不执行 SQL，不改实际角色、ACL、所有权、数据库、容器或 OIDC。当前方案仅准备 SCADA Provider 启动查询所需列、Schema 与集群函数权限及两库显式 CONNECT；PUBLIC 权限、行锁、正式业务 ACL、Keycloak 对象所有权及实际 LOGIN 均尚待单独评审。 协作环境 Node.js 22.16.0 实际 `node --check` 两文件及 `node --test` 5/5 通过，远端 Git Blob 与实测文件一致（核心 937c3594940f0d18513bb39453f4ba4a724bffef、测试 96bf64fc0ebb58387b7329af3fecdac4ffa2943b）。使用维护者真实 A 阶段完整 JSON 离线调用纯函数通过，8 条 SQL、planOnly=true、admissionPassed=false、databaseWritten=false；未连接数据库或执行 SQL。全仓 Docker 预计 73 项、原生专项预计 29 项、env/messages/docs、Vite+ 零警告错误、git diff --check 及实际 `pnpm run docker:db:role:plan` 待 Windows 复验，不声称真实预览已运行。详见 [角色准备预览](plans/docker-native-role-bootstrap-plan.md)。

### 2026-11-28 · PR #258 Windows 增量及真实角色准备预览通过

维护者 2026-11-28 Windows 增量：Docker 七套件 73/73、Prisma 8 全新专项 29/29，合计 102/102；环境及 LF、中文文案 384 文件、Markdown 99 份、Vite+ 519 格式文件/358 受检文件零警告、Lint/类型错误、git diff --check 全部通过，退出码 0。维护者格式化提交 76bfcb156d82d151ab56e667dbd9f13628c753ba 已推送；相较 b15e400d68d4a9428f2a1fc12f512f42b41cd856 的两文件差异已核对仅为排版。随后实际 docker:db:role:plan 返回 DOCKER_DB_ROLE_BOOTSTRAP_PLAN_READY、directoryReviewPassed=true、planOnly=true、admissionPassed=false、databaseWritten=false、serviceSwitched=false，PG19.0、目标 adui_scada、固定指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、八条 SQL 及五个待审批门禁完全符合预期，退出 0。未执行 SQL 预览；真实预览日志未再次打印 HEAD 或工作区状态。

B1 验收通过，维护者同意继续合并与 B2 受控执行器开发；本次授权不自动执行实际角色变更。新增验收文档尚未重新执行全仓检查。下一批仅候选创建两个不可登录、无密码、无管理权限的角色及固定启动读权；必须独立显式确认、事务内重验基线、有效权限和精确 ACL，禁止变更 PUBLIC、服务身份、业务数据或发布安全门禁。

### 2026-11-28 · B2 独立运行角色事务候选

PR #258 已合并至 `569bc45c2162eda28d8161011455d5810e6804fc`。B2 候选实现复用 B1 八条固定 SQL，在独立 SERIALIZABLE READ WRITE 事务中获取固定事务级 advisory lock，前后重验同一业务库目录、集群、会话身份及读写模式。仅允许两个既定 NOLOGIN/NOSUPERUSER/无密码角色及原预览启动读权；验证角色属性、成员和配置不存在、无非预期所有权/跨库依赖、十项直接 ACL（包含五个列权限）、有效表/列/序列/Schema/数据库 CREATE 边界，并以 SET LOCAL ROLE 执行固定启动读取探针，再恢复管理身份。明确保留 PUBLIC CONNECT，两个候选角色仍可获得跨库有效 CONNECT，尚未完成隔离或正式 LOGIN 准入；Keycloak 对象所有权、完整权限及业务写入授权仍待专项。事务演练执行真实目录 DDL 和 GRANT 但 ROLLBACK，随后重新严格结构、注释与双库只读核查确认两角色不存在；独立创建模式只有精确确认参数才可 COMMIT，提交后重验相同基线和实际角色属性/ACL。提交结果未知、关闭失败、后置失败均拒绝成功，不自动重试、删除角色、清理容器或卷。没有业务 DML、现有角色密码或服务绑定修改；不启用 OIDC、发布或正式运行身份。事务级锁仅协调同一执行器，不替代对外部并发管理员变更的控制；实际操作前禁止并发权限维护。

本次协作环境 Node.js 22.16.0 对新增执行核心及测试文件执行 node --check 和 node --test，8/8 通过；实际执行文件 Git Blob 核心 6435e52a8a998070921ca3ce16f8f35eee45276e、测试 b91cf3685dd6085e469b3f96e49b24a9a9520aad 与远端回读一致。新增两项事务内目录核查测试及扩展 CLI 参数断言、完整 Docker 专项预计 83 项、Prisma 8 全新专项预计 29 项、env/messages/docs、Vite+、真实 PG19 SQL 与演练均待维护者 Windows 复验；未连接数据库或执行 SQL。

Windows 先完成增量质量链；再单独执行 `pnpm run docker:db:role:bootstrap --confirm-rehearse-docker-roles` 和 `pnpm run docker:db:role:bootstrap:status`。演练预期事务回滚、目录未提交、两角色不存在、后置严格核查通过；状态报告应确认两角色均不存在。以上是验收预期而非实测结果。禁止在本轮执行正式角色创建确认参数。

### 2026-11-28 · PR #259 Windows 增量通过，真实演练失败及 E-166 诊断修复

维护者 Windows 实测 PR #259：Docker 83/83（角色事务 8/8、事务内目录 2/2），Prisma 8 全新专项 29/29，共 112/112；环境/LF、中文 386 文件、Markdown 99 份、Vite+ 521 格式文件及 360 受检文件零警告/Lint/类型错误、git diff --check 均通过，增量退出码 0。维护者已推送格式化提交 6426a35570f6fd71d5b3baedc5eef44004da2b67，相较 1f009bd683dc28263a6501837e9a02b1e2a5d4f3 的四文件差异已核对为排版。真实 `docker:db:role:bootstrap --confirm-rehearse-docker-roles` 进入角色属性、精确授权及有效权限核验阶段后失败，退出码 1；&& 短路导致独立状态核查未执行。未获得具体 SQLSTATE、断言差异及独立角色状态；不据此宣称数据库层根因已定位或真实演练通过。

最小诊断修复：仅修改 `scripts/docker-db-role-bootstrap.mjs` 及对应 Node 测试。对角色属性、直接 ACL、有效对象权限、有效列权限、切换运行角色、运行角色身份及标记、启动工程读取、恢复管理身份八个固定步骤分别脱敏；仅允许 PostgreSQL 官方白名单 SQLSTATE（未知为 UNKNOWN），精确匹配失败仅报告预期/实际行数、未匹配的固定预期项序号和预期字段名，不回显实际目录名、值、连接串、凭据、SQL 原文或第三方错误正文。失败路径只有收到 ROLLBACK 命令标签才补充回滚确认，回滚未知及提交未知仍拒绝成功、禁止自动重试。原八条 SQL、所有权限白名单、精确匹配条件、确认参数、Compose、业务数据和正式准入均不变；真实根因尚待新诊断证据。

协作环境 Node.js 22.16.0 从格式化前已有 Git Blob 精确本地副本应用同一诊断修复，真实 `node --check` 两文件及 `node --test` 10/10 通过（原八项加两项参数化诊断回归，涵盖 12 类故障）。远端使用相同修改保留维护者的既有格式化，新增诊断核心块 3107 个字符/FNV-1a 202e8a23、两个新增测试块 1927 个字符/FNV-1a c8a5594f 与本地实测逐字校验一致；远端两个文件全文回读一致，但本地测试文件整体 Blob 仍与远端存在既有排版差别，不冒称完整最新远端字节实测。核心修复提交 adb3d4d70fe0164e26bb76a2f46be6fde358f4f8、测试提交 edbc67493bef64b7438d6bb3838d7a2ed87b72af。完整 Windows Vite+、中文/文档、Docker 预计 85 项与真实 PostgreSQL 演练未执行。

先单独执行 `pnpm run docker:db:role:bootstrap:status` 并检查退出码 0、`rolesPrepared=false`；若已存在角色、状态不一致或失败，停止并保留现场，不删除、不回收权限、不执行创建。再完成定向测试与全仓增量质量复验，只有只读状态明确确认两个角色不存在且质量门禁通过后，才单独重新执行已明确确认的回滚演练；如仍失败，只提供新脱敏诊断，不执行正式创建或反复重试。PR #259 保持 Draft。

### 2026-11-28 · PR #259 E-166 诊断复验通过，E-167 对象类型修复待实机验收

维护者 2026-11-28 Windows 于 096f5962c8126646773062ad8f0faf33c746bf7e 实测：演练前角色只读状态退出 0、rolesPrepared=false；Docker 85/85（角色事务 10/10）、Prisma 8 全新专项 29/29，合计 114/114；环境及 LF、中文 386 文件、Markdown 99 份、Vite+ 521 格式文件/360 受检文件零警告、Lint/类型错误及 git diff --check 全通过，增量退出 0。真实演练进入有效对象权限查询后返回 SQLSTATE=42809，并明确报告事务已确认回滚，退出 1；演练后独立只读状态退出 0，rolesPrepared=false、admissionPassed=false、databaseWritten=false、publicConnectRetained=true，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436 不变。维护者随后推送 195194ec103c846b995f3e0a1e8692ec31b3d870，两文件差异核对仅为格式化。E-166 的脱敏分阶段诊断及失败回滚确认已获真实证据，诊断缺陷关闭，但 B2 演练仍未通过。

SQLSTATE 42809 是 wrong_object_type。当前有效对象权限 SQL 从含表、索引等多种 relkind 的 pg_class 查询混合关系目录，却依赖 AND/OR 中 relkind 过滤保护类型专用权限函数。依据 PostgreSQL 19 [表达式求值规则](https://www.postgresql.org/docs/19/sql-expressions.html) 与 [访问权限查询函数](https://www.postgresql.org/docs/19/functions-info.html)，优化器可调整布尔表达式求值顺序；官方源码 acl.c 的 has_sequence_privilege_id_id 对非序列 OID 抛出 ERRCODE_WRONG_OBJECT_TYPE。已确认存在该查询缺陷，与实测阶段及错误码一致，但尚无数据库原始错误正文或执行计划来确认具体先执行了哪个函数。最小修复在 effectiveSql 与 effectiveColumnsSql 的表/列、序列及列 SELECT 三处使用 CASE WHEN relkind ... THEN 对应权限函数 ELSE false END，确保仅对适用对象调用函数。保持原关系类型、Schema、权限集合、八条角色准备 SQL、十项直接 ACL、五项列权限及所有精确证据断言不变；不吞掉 42809，不增加授权，不改角色属性、业务数据、Compose、PUBLIC 或服务绑定。

协作环境 Node.js 22.16.0 对包含相同修复的已有本地副本执行两文件 node --check 及真实 node:test，11/11 通过；新增用例检查实际传入查询函数的三个 CASE 保护结构，既有参数化负例新增 noSequencePrivileges=false，仍拒绝并确认回滚。将新增测试与未修复查询组合执行，定向旧 SQL 回归按预期 ERR_ASSERTION、退出 1；修复后退出 0。两处 SQL 替换及新增测试块 FNV-1a 分别为 a562a4a6、4a8f5f71、2b7bcccf，与远端新增块逐字节校验摘要一致；本地副本未包含此前全部排版调整，不声称最新远端整体 Blob 已在 Node 实测。远端修复核心提交 324881c3cb36eefdb35345551fb169dc224a872f、测试提交 e28f9fcdaeeac7e7dd053e8a3ef22db6b0cdf8fd，两个文件回读一致。协作环境没有 PostgreSQL/Docker，网络也无法安装依赖，未执行实际 PG 查询；新增离线测试只验证 SQL 结构和模拟负例，不代替真实执行计划或权限语义。

先同步代码并单独运行 docker:db:role:bootstrap:status，确认退出 0、rolesPrepared=false；再运行 test:docker（预计 86 项）、test:prisma8:fresh（29 项）、env/messages/docs、Vite+ 零警告、git diff --check。仅在质量检查及只读状态通过后，独立执行 docker:db:role:bootstrap --confirm-rehearse-docker-roles，确认真实混合目录查询和完整角色演练通过；无论结果如何，再独立运行 docker:db:role:bootstrap:status，确认角色仍不存在。失败保留现场，提供固定脱敏诊断；不执行正式创建，不自动重试、清理或调整权限。PR #259 保持 Draft。

### 2026-11-28 · PR #259 E-167 真实回滚演练通过

维护者 2026-11-28 Windows 于 HEAD b67c230a140d79664620962805fecffd2e18c1be 实测：演练前独立角色状态核查退出 0、rolesPrepared=false；Docker 九套件 86/86（角色事务 11/11）、Prisma 8 全新专项 29/29，合计 115/115；环境及 LF、中文文案 386 文件、Markdown 99 份、Vite+ 521 格式文件及 360 受检文件零警告、Lint 和类型错误、git diff --check 均通过，退出 0，工作区干净。随后真实 PostgreSQL 19.0 回滚演练返回 DOCKER_DB_ROLE_BOOTSTRAP_REHEARSED、catalogStatementsExecuted=true、rolledBack=true、committed=false、rolesPrepared=false、directoryReviewPassed=true、postVerificationPassed=true、admissionPassed=false、databaseWritten=false、businessDataWritten=false、serviceSwitched=false、publicConnectRetained=true，退出 0；演练后独立状态核查返回 DOCKER_DB_ROLE_BOOTSTRAP_STATUS_READY、rolesPrepared=false，退出 0。存储指纹始终为 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436。E-167 对象类型保护修复通过真实完整演练，关闭；无需再次改动已验收 SQL。

下一步为维护者独立执行正式创建验收，先同步仅追加文档的候选、检查工作区干净、文档检查及只读状态，确认 rolesPrepared=false、退出 0；确认本机固定 Docker 集群及无并发数据库权限维护后，使用已存在的精确确认命令 `pnpm run docker:db:role:bootstrap --confirm-create-docker-roles`。该命令会持久化两个 NOLOGIN、无密码、无管理权限角色及原八条固定语句对应的十项直接 ACL，不修改现有角色、业务行、PUBLIC CONNECT、Compose、服务凭据、OIDC 或发布门禁。只有返回 DOCKER_DB_ROLE_BOOTSTRAP_CREATED、rolesPrepared=true、committed=true、rolledBack=false、catalogStatementsExecuted=true、directoryReviewPassed=true、postVerificationPassed=true、databaseWritten=true、businessDataWritten=false、admissionPassed=false、serviceSwitched=false、publicConnectRetained=true、退出 0，并独立状态核查 rolesPrepared=true、原生指纹不变及既有 OIDC 只读和七服务状态回归通过，才完成 B2 持久化验收。无论创建结果如何都独立核查状态；失败或提交结果未知时禁止重试、手动删除或调整授权，保留现场。当前协作环境仅同步文档，不操作维护者数据库；未重新执行新增文档后的全仓检查。PR #259 保持 Draft 至真实持久化验收及维护者明确合并授权。B3 全集群 PUBLIC/跨库隔离及 B4 正式业务 ACL、Keycloak 所有权均不提前实施。

### 2026-11-28 · B2 正式角色持久化验收完成

维护者 Windows 于 `cb45fdaede179f82ec4c7f93e67f0ae9295abc87` 实测：99 份 Markdown 通过；前置状态 rolesPrepared=false，正式创建 committed=true、rolesPrepared=true、postVerificationPassed=true、databaseWritten=true、businessDataWritten=false，退出 0；独立状态 rolesPrepared=true、退出 0；存储指纹保持一致，OIDC Discovery/JWKS 只读探针、七容器状态及 git diff --check 通过，工作区干净。PR #259 经维护者授权 Squash 合入集成分支 `2278e69b6cce9b163d3d9f0046e1de41bb5a77b8`。PUBLIC CONNECT 保留，正式准入、登录及服务切换未启用。

B3 当前仅进入只读核查与预览设计，实际查询、测试和权限变更尚未实施；见角色准备设计文档。

### 2026-11-28 · B3.1 全集群目录只读候选验证

协作环境 Node.js 22.16.0 对 `scripts/docker-db-role-isolation.mjs` 和 `scripts/docker-db-role-isolation.cases.mjs` 运行 node --check，均退出 0；实际 node --test 专项 4/4，退出 0，覆盖六条固定 SELECT、未知及模板数据库、默认与显式空 ACL、遗漏 ACL 行、完整权限矩阵、角色引用、敏感名称/额外字段拒绝、未解析连接数量。最终本地 Git Blob 模块 d9ed5183ce8fcb51427b2eaaeb1c87c38f678b3d、测试 3fddcb2fad9fae0aa8bdd38ca6400a89f25fea69。协作环境无 pnpm、Vite+、PostgreSQL，GitHub 域名解析失败，无法克隆全仓；B2 三项新增集成测试与 CLI/环境门禁、全仓质量链和真实 PG19 未执行，不将模拟当成实际数据库结果。Windows 待验收 Docker 预计 93 项、Prisma 8 全新专项 29 项、env/messages/docs、Vite+ 零警告零错误、git diff --check；再独立运行 B2 状态及 B3.1 只读核查，要求角色准备完成、目录/事务回滚确认及所有变更许可为 false，消费者仍待人工评审。无数据库写入、服务切换、权限回收或 LOGIN 变更。

### 2026-11-28 · B3.1 真实验收完成

维护者 Windows 在 `4ba641356db84b4286fa58350efd98138b88af66` 实测 Docker 93/93、Prisma 8 全新专项 29/29、Vite+ 523 个格式文件/362 个受检文件零警告错误、中文 388、Markdown 99、环境及 LF 和 git diff --check，增量退出 0。正常 Hook 格式化提交 `b3c6e5c433d63025456765aa0c310796cd604f09` 已推送，五文件仅排版。真实 B2 状态及 B3.1 目录核查均退出 0，5 库、19 角色、25 ACL、95 有效权限、3 显式成员关系、两组共享管理身份连接各 2，未知数据库/登录角色/未解析会话均 0；确认回滚、存储指纹不变、七服务及 OIDC Discovery/JWKS 只读回归退出 0。PR #260 经明确授权 Squash 合入 `0c25d7477693e15abeea6bb094b880c3f0943ec6`；无额外远端 CI 状态记录。未执行 PUBLIC 权限回收或登录切换。

### 2026-11-28 · B3.2 只读预览候选验证

Node.js 22.16.0 实测新增隔离预览核心、测试文件 node --check 均退出 0，node --test 5/5、零跳过；覆盖精确权限基线、三组五条语句、8 条 PUBLIC 授权与 17 条直接 ACL、两个 NOLOGIN 运行角色预测、模板/默认 ACL、稳定指纹、十八种漂移/敏感字段拒绝及版本/存储/集群异常。维护者真实 B3.1 JSON 使用合成集群标识独立离线调用实际核心退出 0，输出 25/8/17、95 项和连接预测，非数据库执行或实际集群指纹。模块 Git Blob c3ea305c6472b91a740747c00c13d5818ea6aeea，测试 614258ff458215bd1680be1e56cb28050d759382。协作环境无 pnpm/vp/真实 PostgreSQL；Windows 完整 Docker 98、全新专项 29、环境、中文、文档、Vite+、真实 B3.2 预览及服务回归均待执行。预览成功不是权限撤销、登录、消费者识别或正式准入。

### 2026-11-28 · B3.2 实机验收及剩余 MVP 累计开发

维护者于 d3a7429779c5735e64c645e764017ffa7fc047b2 验收：Docker 98/98、Prisma 8 全新专项 29/29（合计 127/127），Vite+ 525 格式/364 受检零警告错误，中文 390、Markdown 99、环境及 LF 和 git diff --check 通过；格式化提交 e04775bcfa559b7d51001c9bb19c6ce319aa4690 已推送。真实 PG19.0 隔离预览 5 库/19 角色/25 ACL/95 有效权限，拟移除 8 项 PUBLIC ACL 并保留 17 项直接 ACL，指纹 0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37，rolesPrepared=true、rolledBack=true、databaseWritten=false、changeAllowed=false、isolationPassed=false；OIDC 只读和七服务回归退出 0。PR #261 经明确授权 Squash 合入 d8363fb476ee08521e1c9fb107ecd1088914ae2b。

维护者要求剩余 B3.3/B4/C/D/E/F 在累计分支开发并集中验收，不取消真实目录、授权、登录及服务切换的独立安全门禁。当前累计分支先实现 B3.3 候选：复用同一固定事务锁与原计划指纹，完整前后状态分别严格验证，五条固定 REVOKE，回滚演练及独立提交参数，提交后官方严格结构、注释、双库目录与独立只读状态复核。不改变角色 LOGIN、业务行、服务身份或发布门禁；未连接数据库，未实测 Windows 全链。B4 正式业务最小权限/行锁及 Keycloak 全对象所有权、C 正式运行连接、D 真登录、E 双端业务互通、F 完整验收仍待实现或实际验证。新增 mvp:verify:baseline 仅集中既有质量链与真实只读基线，不得作为 MVP 完成证据。

### B4 双库对象清单只读候选

新增 `pnpm run docker:db:role:object-review`。首先通过原生严格契约、注释、双库与 B3 完整状态核查，再分别以固定管理角色及 REPEATABLE READ READ ONLY 事务读取两库对象目录。核对 Schema、关系、显式列 ACL、例程、类型、默认 ACL、扩展、策略、事件触发器、外部服务/包装器、发布定义以及当前数据库共享角色依赖。对象名称与 ACL 仅在本地用于稳定 SHA-256 证据；报告输出分类数量、所有者类别、未知所有者及角色依赖数量，不返回原始对象名、函数正文、订阅连接信息、外部服务选项、业务行或凭据。该目录不等于所有可执行权限、完整所有权转移方案或行锁最小权限评审；仍需要核对实际 Keycloak 版本全部对象类型及 Schema 管理需求。缺失、重复或未知目录形状失败，角色或集群漂移拒绝结果。前后 B3 计划指纹和隔离状态必须一致。B4 正式授权、所有权转移、C 正式模式和 D/E 真联调仍未实现，不自动授予 UPDATE、GRANT ALL 或切换服务。

集中基线命令 `pnpm run mvp:verify:baseline` 串联现有完整 ready、严格数据库状态、上述双库对象评审、现有 OIDC 只读探针及七服务状态；只用于集中质量链和真实只读基线，不执行隔离、所有权变更、LOGIN 或业务写入。新增隔离前后投影/事务/故障测试、参数确认测试及对象目录离线回归尚未运行完整项目工具链；不登记为通过。

### 2026-11-28 · 累计分支局部验证补充

协作容器 Node.js 22.16.0 对隔离事务编排模块（Git Blob `f7fe0a2e9eabe14e796b19cbcb8c13ea5e0e3719`，与远端一致）实际执行语法检查退出 0，并在替代目录、角色、计划依赖及模拟客户端的独立夹具中运行 `node --test`：12/12，零失败。覆盖隔离前后只读状态、回滚演练、提交、锁拒绝、指纹不匹配、撤权失败、投影不符、提交/回滚结果不确定、关闭异常及缺失指纹。不是仓库完整测试、真实 PostgreSQL 或实际授权操作。对象清单接受合法的零条共享依赖记录，增加离线用例；零记录不等于完整 ACL 或允许所有权转移。对象专项、Vite+、完整 ready 与真实运行仍待验证。未完成 MVP，尚无完整集成验收入口。

### B4 共享依赖范围修正

依据 PostgreSQL 19 官方 `pg_shdepend` 定义，该目录是全集群共享目录，`dbid=0` 表示共享对象，非零 `dbid` 指向对象所属数据库；依赖类型至少区分 OWNER、ACL、INITACL 和 POLICY。此前候选只筛选当前数据库 `dbid`，会漏掉同一集群其他数据库及共享对象的依赖。现改为按固定四个角色 OID 汇总全集群所有依赖，记录数据库范围分类、对象目录 OID、子对象号和依赖类型，原始 OID 仅用于指纹，不回显。新增当前库、其他库、集群共享及 INITACL 回归，并拒绝数据库 OID 与范围标签矛盾。该修正仍是只读审计，不执行任何角色变更或 ACL 授权。

### B4 全集群共享依赖复核补充

已将 `pg_shdepend` 读取从当前数据库改为全集群共享目录：按固定四个角色过滤，包含 `dbid=0` 的共享对象及其他数据库中的依赖，并按 OWNER、ACL、INITACL、POLICY 等依赖类别与共享/当前库/其他库范围汇总。原始对象 OID 仅进入指纹，不在报告中输出。该目录在 PostgreSQL 19 官方文档中明确为全集群共享目录，且 `dbid` 为零表示共享对象；依赖类型区分所有权、ACL、初始 ACL 和策略引用。参考：[PostgreSQL 19 pg_shdepend](https://www.postgresql.org/docs/19/catalog-pg-shdepend.html)。

### B4 业务列权限候选（累计开发）

新增业务列权限清单、固定目录 SELECT、B2 三项启动读权矩阵、待评审 GRANT 文本及五项行锁/三项受限写入阻塞。修正例程配置数组及锁专用角色报告，新增契约对照、权限漂移、保护表写入拒绝与例程设置测试。完整项目 Vite+、PostgreSQL、Docker、实际授权及 MVP 端到端均尚未验收；本批无真实数据库变更。局部测试结果将在实际执行后独立登记。

### 2026-11-28 · B4 业务列权限及对象评审局部复验

协作容器 Node.js 22.16.0 实际执行四个变更模块/测试文件的 node --check（退出 0）。`node --test scripts/docker-db-role-business-acl.cases.mjs` 5/5，通过真实 Git 原生契约文件的 12 表/85 列对照；`node --test scripts/docker-db-role-object-review.cases.mjs` 7/7，使用模拟目录及未被用例调用、调用即抛错的两个外围连接依赖替身。两组共 12/12、零失败、零跳过；不是完整 test:docker。模块/测试 Git Blob 分别为 8fc36c801048255151ac624bbebd8a1bf82c01f0、bd3b2b93bcff3e7e7f5918784e9e39494b23ef5e、71e1e6d2c7ce3edbb73d605057752fe3f8e4016b、87502ea5630446595be0a7e34db7f87c91b43973，原生契约 b325d67b3e212c94bbbe51da9dada79cdf343294，逐个复算与远端一致。纯函数固定夹具输出 22 条待评审列级 GRANT、72 个新增 SELECT 列权限、47 个 INSERT 列权限、4 个 UPDATE 列权限、8 项阻塞；候选指纹 21c5df043b16f96e848aafe73435776969532fbd05f7acc0f13ffe5ce05b732c，admissionPassed=false。实际 Git 网络访问失败（无法解析 github.com），无 pnpm、Vite+、Docker、psql；未克隆完整仓库，未执行全仓质量链、实际 PostgreSQL 权限查询、真实双库事务、任何授权语句或服务切换。真实目录及权限语义仍待累计验收。

### 2026-11-28 · B4 固定锁例程预览局部验证（PR #262）

协作容器 Node.js 22.16.0 对锁例程模块和测试执行 `node --check`（退出 0），`node --test scripts/docker-db-role-lock-routines.cases.mjs` 5/5、零失败、零跳过。实际测试文件 Git Blob 8cb34e74c2ad3b8b7dd970a70cd7dfbaaef92be2，模块 8da25f8e87df69061c12a0d9e697908d857997b2；测试覆盖独立指纹、九例程、六表最小候选、锁强度、联合会话、幂等、历史 PUBLISH、权限否定和隔离输出。预览指纹 0d9fd86514c68df8a642f8ffc25e9065cef0603a3f6db34188865eabf79f25c3，13 条所有者授权候选，admissionPassed=false。`test:docker` 新增入口及业务 ACL 集成断言尚未在全仓执行；当前无 pnpm/vp/psql/Docker，未连接实际数据库，未部署例程、创建角色、修改 ACL 或进行并发锁测试。B4 及 MVP 未验收。

### 2026-11-28 · B4 受限写入及列权限集成真实局部回归

协作容器 Node.js 22.16.0 初次组合运行锁例程与业务 ACL 为 9/10：原生 PSL 对照因未克隆全仓、局部目录缺少 `apps/server/prisma/contract.prisma` 而 ENOENT；其余九项通过。未修改测试或以自制契约代替。通过 GitHub 取回当前真实原生 PSL 并逐字节复算 Blob b325d67b3e212c94bbbe51da9dada79cdf343294 后，未改原断言组合复验 10/10。新增受限写入候选与缩减直接 INSERT 后，六份最终代码及测试文件 `node --check` 均退出 0；实际 `node --test scripts/docker-db-role-business-acl.cases.mjs scripts/docker-db-role-lock-routines.cases.mjs scripts/docker-db-role-restricted-writes.cases.mjs` 15/15，零失败、零跳过，退出 0。最终业务 ACL 模块/测试 Blob 0df30ae475f83039c43b0130fa31ff87d7a11425 / 2f5b96343153ee23b9a9b60044facaa962c5ca56；锁模块/测试 8da25f8e87df69061c12a0d9e697908d857997b2 / 8cb34e74c2ad3b8b7dd970a70cd7dfbaaef92be2；受限写入模块/测试 bb0ff9cc12e3ebcb730c9eb7927385f96500cd23 / ebc79069f2a0a6088a606351c8caa8209034d340。候选 21 条直接 GRANT、72/42/4 列权限及八项阻塞，列指纹 c4e69c175afe9533da6867cb05dc9cf8884e06197984efe7bb7128df783b847f，受限写入指纹 dd43dd0ba404b1a5365a03a00f081ec8c9322b53c834890be70831cfd5149f42，admissionPassed=false。以上为真实 Node 局部运行、静态 SQL 结构断言和模拟目录，未运行完整 `test:docker`、Vite+、ready、真实 PostgreSQL 或 Docker；未创建角色、安装例程、授权、写入业务数据或切换服务。初始工程及清理例程未经过真实数据库解析、权限和并发验证；保留真实安全门禁。

### 2026-11-28 · B4 安装前置与新角色证据局部验证（PR #262）

协作环境 Node.js 22.16.0；Git 网络读取实际失败（无法解析 github.com），通过 GitHub 接口固定远端候选文件。初次在局部目录准备新测试中文占位符时误对所有历史 `.mjs` 执行宽泛检查，已有 PSL 对照测试包含 `@@map`，导致转换提前中止；首次 Node 新专项 4/6（两项精确错误文案仍为占位符）。仅在本次目标测试文件完成中文替换后 6/6，未更改业务逻辑或负向断言。补齐实际安装身份/可写模式、RLS 策略和布尔类型拒绝后，四组局部专项 21/21；最后增加真实业务候选名称与调用顺序两项，`node --check` 对最终新增模块和测试退出 0；实际 `node --test scripts/docker-db-role-b4-preflight.cases.mjs scripts/docker-db-role-business-acl.cases.mjs scripts/docker-db-role-lock-routines.cases.mjs scripts/docker-db-role-restricted-writes.cases.mjs` 23/23、零失败、零跳过，退出 0。最终测试对应模块/测试 Git Blob 7f17038c8c7107cd6b5a7a2b9805345afbb9ed99 / 3fb963c721c2bc3b752d4a25d4008ed99d07e597；原 3 组代码与测试 Blob 保持 0df30ae475f83039c43b0130fa31ff87d7a11425 / 2f5b96343153ee23b9a9b60044facaa962c5ca56、8da25f8e87df69061c12a0d9e697908d857997b2 / 8cb34e74c2ad3b8b7dd970a70cd7dfbaaef92be2、bb0ff9cc12e3ebcb730c9eb7927385f96500cd23 / ebc79069f2a0a6088a606351c8caa8209034d340，原生 PSL b325d67b3e212c94bbbe51da9dada79cdf343294；逐个通过 git hash-object 核对。实际对象评审入口集成与 package.json 测试入口已静态核对，未执行完整双库入口、真实目录 SQL 或完整 `test:docker`。当前无 pnpm、Vite+、psql、Docker，未执行全仓 Vite+、中文文案检查、文档检查或 ready；未连接、创建角色、安装例程、授权、写入业务数据或切换服务。前置通过仅针对模拟目录；真实安装及正式业务 ACL 仍未验收。

### 2026-11-28 · B4 安装后例程目录局部验证（PR #262）

协作容器 Node.js 22.16.0 实际执行新增两文件 `node --check`（退出 0）及 `node --test scripts/docker-db-role-b4-routine-review.cases.mjs`，7/7、零失败、零跳过，退出 0。模块/测试最终 Git Blob 40a01d6be56bbb45b5bfd96301a5c451d79df115 / 0e7568d94e27f3af05512acfd0798ef94756c45c；本地依赖锁例程及受限写入模块分别与远端真实 Blob 8da25f8e87df69061c12a0d9e697908d857997b2 / bb0ff9cc12e3ebcb730c9eb7927385f96500cd23 一致。局部文件传输首次恢复受限写入依赖失败，未进入测试；重新取回精确源码并核对哈希后执行，未替换真实依赖或放宽断言。固定候选 11 例程、23 项直接执行 ACL，模拟目录专项验证签名、正文、安全配置、ACL/有效权限集合、角色与例程重复/缺失/多余、Issuer 漂移、输入顺序和异常脱敏。未执行真实 PostgreSQL SQL、例程安装、授权或业务 DML；本机 Git 网络解析失败，无 pnpm/Vite+/psql/Docker，未执行完整 `test:docker`、ready 或 Windows 全仓质量链。安装后目录核验模块尚未接入实际受控安装事务，真实 PostgreSQL 目录表示和权限语义仍待验收；不可宣称 B4 已完成。

### 2026-11-28 · B4 角色权限及组合目录局部回归（PR #262）

协作容器 Node.js 22.16.0 实际对三份改动文件运行 node --check（退出 0）；`node --test scripts/docker-db-role-business-acl.cases.mjs scripts/docker-db-role-lock-routines.cases.mjs scripts/docker-db-role-restricted-writes.cases.mjs scripts/docker-db-role-b4-preflight.cases.mjs scripts/docker-db-role-b4-routine-review.cases.mjs scripts/docker-db-role-b4-permission-review.cases.mjs` 六组 39/39、零失败、零跳过。真实原生 PSL Blob b325d67b3e212c94bbbe51da9dada79cdf343294 对照仍通过；业务列候选 21 条，原指纹 c4e69c175afe9533da6867cb05dc9cf8884e06197984efe7bb7128df783b847f 不变。最终业务 ACL 模块/权限核验模块/权限核验测试 Blob b383e86143eb9a89b72b93e0c00baedfce4576f5 / 14da1d9109d088da4f19d85be3cbecd7b755da85 / 926dae1b6e4b290b2ba606bcca7f95103c905ada，与远端创建结果精确一致。模拟固定目录：5 角色、25 数据库权限项、205 非 public 例程范围直接 ACL、60 业务关系、427 有效列项（含两项 marker）、11 public 例程和 23 执行 ACL；权限目录指纹 a26ab2716ad713ac2203f33912980ce9449d33f18b3068b381c9fe6d70249356；以测试端口 18443 构造的组合目录指纹 621fb142dc1a165305e9038a2152e1a2d35e4137090effe3ffb624349b9fe74b。六条固定目录 SQL 仅经 Node 结构断言和模拟行回归，未在 PostgreSQL 上解析/执行。真实 Git HTTPS 网络访问失败（无法解析 github.com），使用 GitHub 接口精确读取并更新 Draft；当前无 pnpm、Vite+、psql 或 Docker，未执行全仓格式/Lint/中文/文档检查或真实数据库验收。未创建角色、安装例程、修改授权、写入业务数据或切换运行服务。组合门禁尚未接入实际受控安装事务，结果不构成真实权限、锁、业务或生产准入证据。

### 2026-11-28 · B4 回滚演练核心局部回归（PR #262）

协作容器实际 Node.js 22.16.0：新增核心、测试及修改后的前置模块三份 `node --check` 通过；七组 `node --test`（business-acl、lock-routines、restricted-writes、b4-preflight、b4-routine-review、b4-permission-review、b4-rehearsal 的 `.cases.mjs`）48/48，失败、跳过、取消均为零。新增九项覆盖固定计划、92 条目录语句的模拟驱动顺序、独立确认拒绝、前置/后置异常、未授权所有者核验、宿主漂移、回滚和独立只读复核，以及原只读前置不变。命令标签按 node-postgres `Result.command` 的首词约定核验（https://node-postgres.com/apis/result），不把 CREATE/ALTER 误判为服务器完整命令标签。实测文件 Git Blob：rehearsal `dcf0f9770ac4a9f1c012dd61ea96788116888141`、cases `1a885a31670c27d47fc90f0b5d6282628e287ad1`、preflight `4f54463123991b7b8e712c041c955663148d4abe`；远端代码提交 `23672a6d8523d43ca475c9d3424de10754810e07` 的三个 Blob 一致。测试文件首次压缩传输解码失败，未生成错误 Blob；改为源码直传并精确核对 Git Blob，未修改已通过测试的源码。真实 Git 网络受 DNS 限制，使用 GitHub 接口提交。当前仍缺 pnpm/Vite+/psql/Docker；未执行全仓质量链、真实 PostgreSQL、真实宿主验证、实际角色安装或业务写入。宿主及 B3.3 回调是待接入的受控接口，模拟成功不是真实演练、权限或生产准入证据。

### 2026-11-28 · B4 宿主及 CLI 接入局部验证（PR #262）

协作容器 Node.js 22.16.0 对新增宿主模块及测试文件运行 `node --check`，均退出 0；执行八组 B4 Node 测试（business-acl、lock-routines、restricted-writes、b4-preflight、b4-routine-review、b4-permission-review、b4-rehearsal、b4-host 的 `.cases.mjs`）55/55，零失败、零跳过、零取消。新增七项测试覆盖原 B2/B3 核验适配器的同连接调用顺序及漂移拒绝、宿主五步证据链、端口规范化与错误脱敏、真实候选的只读计划及回滚关闭、前后宿主证据匹配；外部宿主与数据库使用模拟依赖，实际候选构造使用仓库真实 B4 模块。最终宿主模块及测试 Blob `7866e3fb749aa0e82674ede0c5a86a873ea8d202` / `f6273c100ba01da2449422c09a804c28002a6b2c`，八组涉及的 16 个文件及原生 PSL 共 17 个本地 Git Blob 与代码提交 `65ce88c63a1b23114bb193a34c5ae788b910affd` 的远端树一致。另从该提交提取完整 `freshAction` 函数（1982 字符，2158 UTF-8 字节，FNV-1a 3233b4bd）和新增参数用例（762 字符，826 UTF-8 字节，FNV-1a 6a8d4270），使用 Node 原生断言和 node:test 运行 1/1，拒绝缺少确认、错误指纹、额外参数及 apply/commit；这不是完整 fresh-install 模块或 `test:prisma8:fresh` 运行。真实宿主接入脚本、OIDC 探针及两个 CLI 已提交并回读，但未执行实际命令、Windows 全仓 Vite+、pnpm、真实 Docker/PostgreSQL、OIDC、数据库角色安装或业务写入。协作环境 Git HTTPS 仍受 DNS 限制，采用 GitHub API 非强制更新；第一次 package.json 精确替换锚点不符（原最后一项无逗号）时停止生成提交，重新读取实际文件后按精确锚点追加，未覆盖原脚本。当前 B4 没有正式安装入口，所有真实业务、安全及服务切换准入仍未确认。

### 2026-11-28 · B4 Keycloak 所有权预览局部回归（PR #262）

协作环境 Node.js 22.16.0 实际对新增 Keycloak 模块及测试执行 `node --check` 退出 0；首轮 `node --test scripts/docker-db-role-keycloak-plan.cases.mjs` 为 6/7，SQL 只读断言将合法查询参数 `CONNECT WITH GRANT OPTION` 错判为 GRANT 语句。按语句边界匹配修复测试并增加 `objectIdentityReviewed=false` 断言，复跑两文件语法检查及新增专项 7/7、零失败、零跳过，退出 0。使用 101 张模拟表（五个待实际核对的标志性名称与 96 个合成名称）、101 索引、101 行类型、101 数组类型、1 TOAST 和 1 TOAST 索引共 406 项目录证据，验证候选形状、固定指纹、七项前置漂移、未知对象/注入/ACL/所有者拒绝、依赖图完整性和投影比较；这不是实际 Keycloak 库对象计数或 PostgreSQL 执行结果。实际测试源码 Blob `9cd850423014786a6a4a39b63c6fce50c9e57299` / `83a8086204cddf44a9e61862b2b16488f44acabf` 与远端提交 `addd2f7bb34d401e6bf2013b2a61d62ca5bbfc0a` 完全一致。另提取该提交的完整 freshAction 函数和新增白名单用例，UTF-8 FNV-1a 分别为 be6575c5 / 79dcdee7，本地实际语法检查及新增用例 1/1 退出 0；不等同于完整 fresh-install 或宿主入口运行。远端回读确认新根脚本、test:docker 注册及 B3.3 已实际隔离的入口约束；未运行完整 `test:docker`、此前八组 B4、pnpm/Vite+、中文文案、文档校验或真实 SQL。Git HTTPS 无法解析 github.com，当前无 pnpm/psql/Docker；以 GitHub API 非强制更新原 Draft。未执行目录变更、所有权转移、角色登录、Schema CREATE、业务写入、容器停启或服务切换。后续需完整对象身份、真实目录 SQL、权限投影与回滚演练及 Keycloak 迁移窗口专项验收。

### 2026-11-28 · B4 Keycloak 原始及所有权投影目录局部验证（PR #262）

协作容器 Node.js 22.16.0 使用与上一轮远端源码完全一致的原始模块/测试 Blob `9cd850423014786a6a4a39b63c6fce50c9e57299` / `83a8086204cddf44a9e61862b2b16488f44acabf`，复跑原七项 7/7；扩展后两文件 `node --check` 均通过，执行 `node --test scripts/docker-db-role-keycloak-plan.cases.mjs` 15/15，失败、跳过、取消均为零。新增八项覆盖事务模式、完整候选与指纹、六类对象所有者联动、投影 102 个精确共享依赖（101 普通表加 1 CONNECT）、原始 1 依赖、202 个有效权限组合、直接数据库 ACL、Schema 权限、脱敏及回滚后残留权限拒绝。最终模块/测试 Git Blob `8e0221d626405082166dc86429ed478cb8e146d6` / `0bbf192db9b22213e81bd48992c01ab233d8d78a`，本地实测与远端 Blob 一致。原先 55 项 SCADA B4 专项未在本轮重新运行，不将其与当前实际 15 项合并为本轮测试结果。模拟目录与 SQL 结构断言不构成真实 PostgreSQL 解析、ACL、所有权传播、并发或回滚验证。当前无 pnpm/Vite+/psql/Docker，未执行完整质量链、真实数据库、Keycloak Schema 更新或角色/服务切换；尚未接入实际所有权演练事务和 CLI，所有正式准入继续关闭。

### 2026-11-28 · B4 双库回滚与合成业务探针局部验证（PR #262）

协作容器 Node.js 22.16.0 实际运行 `node --test` 的 Keycloak 所有权计划/回滚演练和 SCADA 运行角色探针两套件共 24/24（20+4），失败、取消、跳过均为零；六份源码及测试 `node --check` 通过。六个 Git Blob 与远端代码提交精确一致：Keycloak plan `8e0221d626405082166dc86429ed478cb8e146d6`、cases `8e352e320e55166bf176c0beb8c584e9df812779`、rehearsal `a0c8b582cd170341272277de6449d7df088046bb`；SCADA probe `b4fe176319ceb824062177d9fb2c131f6ac22114`、fixture `2e2946881207a525598f4493b03fcca4f02afbaf`、cases `a81510ed4484eab8da3bfa71383f2e7245f269a0`。另提取实际 freshAction 函数（2399 字符，UTF-8 FNV-1a 8bb1d50e 与远端相同）及 Keycloak 维护容器断言进行 CLI 白名单局部测试，实际 3/3。Keycloak 新代码提交 `755c1cec3ecff52955e8fce79ba469bc753584fc`，SCADA 探针接入提交 `c6b9c8a47449458eb69db8deecbf4b21372d0ff7`。新增模拟用例覆盖逐表所有权锁与变更、失败停止、独立原始目录复核，以及 SCADA 36 正向/15 精确拒绝、保存点、CAS/历史、固定 Issuer 清理隔离与残留拒绝。上述次数仅为模拟执行路径，不是数据库实测。原 55 项 SCADA 专项及修改后的组合编排套件未在本轮重新运行，完整 `test:docker`、`test:prisma8:fresh`、Vite+、中文与文档校验、真实 PostgreSQL/Docker/OIDC 未执行；协作环境缺完整工具链与真实数据库。未执行实际角色变更、授权、所有权转移、业务 DML 或服务停启。B4 尚未完成，不要求维护者中间验收；须完成正式持久化与跨阶段核验、仓储及并发/行级授权适配和 Keycloak Schema 演进评审后集中验收。

### 2026-11-28 · PR #262 B4 跨阶段目录局部验证

- 代码提交 cd4bbc47c5ab452d48fe20b3fc0bb9cda5805174。Node.js 22.16.0 实际 `node --check` 两个跨阶段文件通过；`node --test scripts/docker-db-role-b4-phase.cases.mjs` 3/3，零失败、零跳过。首次三项通过后将测试稀疏数组字面量替换为设置数组长度构造相同稀疏输入，再次三项通过。最终模块/测试 Git Blob 71ab57b847329554245659126910c5ccf860962c / 67f1511221caf858701f584a3cd69b710fcc59a7 与本地实测完全一致。
- 另外对六个候选源码/测试进行 V8 去除导入/导出声明后的语法解析（不是 node --check）；利用实际远端模块与夹具运行双库目录编排成功链、旧门禁及错误指纹、Keycloak 所有权、Keycloak ACL、SCADA 依赖和角色五类负例。V8 环境首次缺 URL 全局而失败，补充仅供探索的固定 URL 替身后通过；摘要、深比较和克隆均为外围替身，不能当作原生 Node、真实 SHA-256 指纹或完整集成测试证据。新增加的三项 Keycloak、一项 SCADA 回滚 Node 用例尚未实际运行。
- 协作环境 git 远程 DNS 失败，无 pnpm/vp/Docker/psql；未运行完整 test:docker、messages/docs、ready、真实 PostgreSQL、真实 SQL、Docker 或服务切换。真实 B4 集中验收未到条件。

### 2026-11-28 · PR #262 B4 原生例程适配局部验证

- 源码提交 f8930a8c597ea2b117b23fadc2c05c2c81825eac。协作容器 Node.js 22.16.0 实际运行 `node --experimental-strip-types --test scripts/docker-db-role-b4-native-routines.cases.mjs`，五项全部通过、零失败零跳过、退出 0；该版本 Node 输出类型剥离实验性提示。测试通过既有 `nativeTextTransaction` 使用模拟 Prisma 原生事务驱动，验证九例程固定签名、列映射、参数顺序、原子首版三种状态、无效结果、无回退和绑定参数；不是实际 PostgreSQL 例程或事务执行。
- 本地测试源文件与远端 Git Blob 逐字节核验一致：例程适配 f0530f54d044060e8d6347585048fffc18d6733e，既有文本事务适配 a85164e465f0a1fed66ea2494c42034b4744c638，测试 7e498e9521b442c952dcb3ba444c79dcf3c59c1c。重新运行上批跨阶段独立 Node 专项 3/3，未重跑其余组合测试。
- 三组原生仓储 Vitest 测试已按新调用计划更新，尚无运行证据；完整 test:docker、Vite+、中文文案/文档、ready 及真实 PostgreSQL、Docker 未执行。当前协作容器 GitHub DNS 无法解析、没有完整克隆和 pnpm/vp/Docker/psql，不将局部验证扩展为全仓通过。固定例程未安装时上述业务操作按设计失败，B4 真实集中验收尚未具备条件。

### 2026-11-28 · PR #262 B4 集中候选局部实测

本轮实际在协作容器 Node.js 22.16.0 使用 --experimental-strip-types 运行六组独立测试：原跨阶段投影 3/3、原生例程适配 5/5、固定 Issuer 清理 4/4、持久化/状态/锁探针 CLI 参数 5/5、双连接模拟驱动 3/3、Keycloak Schema 策略 2/2，合计 22/22、0 失败、0 跳过。模块/测试的本地 Git Blob 与远端相应源码一致；测试为固定 SQL 形状、参数、策略及模拟驱动证据，不是真实 SQL、真实两库提交或真实并发。协作容器缺少完整依赖、pnpm/vp/Docker/psql，无法完整克隆 GitHub。新增组合隔离、持久化提交/故障和原生仓储 Vitest 已编写但尚未真实执行；完整 ready、类型、中文、文档及真实宿主均待验证。未获实际授权，不执行真实持久化、LOGIN 或服务切换。完整关闭条件见 [B4 集中验收清单](plans/b4-concentrated-acceptance.md)。

### 2026-11-28 · PR #262 B4 首轮 Windows 集中验收阻塞

维护者同步 HEAD fc658f8336de1def3169746e151c8139a1c7d7e8，Node 24.18.0、pnpm 12.23.0，冻结安装 13 workspace 成功；依赖 13 清单/54 Catalog、共享配置 10 TSConfig、根 .env 和 LF 检查通过。完整 ready 在中文异常检查两处失败，退出码 1；后续质量链未运行。Docker 七服务运行；真实严格数据库契约 FRESH_DATABASE_VERIFIED、PG 190000、12 表、85 列、36 检查、20 索引、13 外键、119 注释；正式 Discovery/JWKS 只读通过，OIDC 登录未启用。B3.3 状态 rolesPrepared=true、catalogIsolationPersisted=false、publicConnectRetained=true、databaseWritten=false；两库 B4 计划被正常拒绝，空指纹的回滚演练请求被解析器拒绝，无实际 B4 演练证据。交互式粘贴的成功文字不计为验收结果。

E-174 最小修复只调整两条 Keycloak 异常文案为等价模板字符串。协作容器原检查器七文件夹具实测前 2 处失败退出 1、后 0 处退出 0，完整目标文件原异常匹配规则前两处后零处。全仓中文、完整 ready 及真实 B3.3 演练、持久化仍待验证；实际授权须独立批准，不执行 B4 或 C 阶段。

### 2026-11-28 · PR #262 中文复验通过及 CLI 回归失败

维护者 HEAD 8e00b77d61b2a9cbe3e10b4f343e92398ae2f0fa 实测中文文案 428 个文件、中文专项 2/2、依赖 13 清单/54 Catalog、共享配置 10 TSConfig、环境/LF、原生契约发射（12 表/85 列/36 检查/20 索引/13 外键/119 注释，databaseAccessed=false）通过；test:prisma8:fresh 实际 31/33，两项失败为 B4/Keycloak 非法 apply 的错误文本断言。完整 ready 退出 1，未运行后续 Docker、隔离计划和 B4 阶段。E-175 只修测试：保留所有拒绝用例，新增顶层 CLI 确认参数与状态分派用例。协作环境 Node 22.16.0 使用远端 freshAction 真实片段及完整专用参数模块实际复现原两项失败（0/2，退出 1），修复后片段三项及专用五项合计 8/8（退出 0）。完整专用模块/测试 Blob 已核对，完整 CLI 文件/其余原生契约测试未本地运行；正式 test:prisma8:fresh 目标 34 项，Windows 完整 ready 待复验。B3.3 仍待真实隔离，不执行任何持久化或合并。

### 2026-11-28 · PR #262 第三轮 Windows 质量验收

维护者在 b67101a482df729ceb68f479178135bc3fb4dd75 实测 Prisma 8 34/34、B4 参数 5/5、Prisma CLI 4/4、中文 428 文件、Core Node 构建通过；ready 于 56 文件格式检查失败。维护者 vp check --fix 完成格式化，402 文件零错误、7 警告，正常提交并推送 5b8ca25c7d76090f4f3e5d3080f4882eaf81d519；旧 SHA 验收入口按设计拒绝。E-175 已复验关闭。E-176 最小修复三个文件，保留 SQL 和全部权限断言；协作环境 Node 22.16.0 对远端一致的完整原生例程测试实际 5/5，另外两组专项及 Vite+ 零警告、完整 ready 仍待 Windows 复验。未运行 B3.3 或 B4 数据库事务，不将格式化或定向测试视为完整验收。

### 2026-11-28 · PR #262 第四轮 Windows 质量验收

维护者 HEAD c1b48b6ee80d109ab18945e0edb66db9736aa110 实测 B4 定向 26/26、Vite+ 564 格式/402 受检零警告错误（两次）、中文 428、Prisma 8 34/34、CLI 4/4、Core 构建、React/Vue/共享包与 NestJS 类型检查通过，E-176 关闭。全量单测 81/82 文件、962/969 用例，七项失败全部在 scada-identity.spec.ts，ready 退出 1，未执行后续 Docker/HTTP E2E 或实际数据库阶段。E-177 修复仅同步原模拟查询到固定身份行锁例程并加强拒绝不写入断言。协作容器 Node 22.16.0 实际以真实生产/夹具片段及完整例程适配、最小异常替身测试，修复前 1/5、后 5/5（退出 0），片段与远端校验一致；非完整 Vitest。身份文件目标 14/14、全量 969/969 及完整 ready 待复验，不实际隔离、授权或合并。

### 2026-11-28 · PR #262 第五轮 Windows 质量验收

维护者 HEAD ac056982cf5a3d4221a25fdea8997bcd00086aa9 实测身份专项 49/49、Vite+ 564 格式/402 受检零警告错误、中文 428、Prisma 8 34/34、CLI 4/4、Core 构建、双端/共享包/NestJS 类型检查及全量单测 82/82 文件、969/969 用例通过，E-177 关闭。报警 5/5、SSE 客户端 8/8、故障代理 5/5、OIDC 代理 10/10、Lab 准备 6/6、身份预绑定 14/14 通过；Docker 专项 221/222，唯一失败为双库投影脱敏断言误匹配 objectIdentityReviewed（E-178），ready 退出 1，未进入后续阶段。仅修测试断言完整标识边界并核对审阅标志 false。协作环境 Node 22.16.0 真实日志 JSON 原断言 0/1、修复后样本及六反例 7/7，非完整专项；Docker 222/222、完整 ready 和实际数据库验收仍待 Windows 复验。未实际授权或切换服务。

### 2026-11-28 · PR #262 第六轮 Windows 完整质量验收及 B3.3 真实只读计划

维护者在 HEAD df3737688f49c6ad9102b6d6c13df29dc7eb6c61 实测 Docker 专项 222/222（独立及 ready 内各一次）、Vite+ 564 格式文件/402 受检零警告错误、中文 428、Prisma 8 34/34、CLI 4/4、全量单测 82/82 文件及 969/969 用例、Docker DB 配置专项 8/8、后续 OIDC 与浏览器配置专项、NestJS HTTP E2E 7/7 文件及 71/71 用例、Markdown 100 份、React/Vue/NestJS 构建全部通过。完整 ready 成功（整块脚本继续执行 git diff --check、B3.3 状态/计划并输出最终成功文字，最终打印上述 HEAD 且工作区无变更）；E-178 关闭。React 构建 591.62 kB 分块体积提示保留为后续性能观察项，不是 Vite+ Lint/类型错误，不修改阈值或额外重构。

真实 PG19.0 状态 DOCKER_DB_ROLE_ISOLATION_STATUS_READY、计划 DOCKER_DB_ROLE_ISOLATION_PLAN_READY 同一指纹 0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37；5 库、19 角色、25 原始 ACL、8 项 PUBLIC 权限待撤销、17 项预计保留 ACL、95 项有效权限及 5 条固定语句。rolesPrepared=true、directoryReviewPassed=true、catalogIsolationPersisted=false、publicConnectRetained=true、databaseWritten=false、admissionPassed=false，两业务库各观察到 2 个共享身份会话，其他三个库观察为 0；瞬时统计不能认证消费者。三组消费者须实际审阅，禁止并发权限维护，先独立授权回滚演练；只有真实后置独立核验通过后另行批准持久化。当前未执行实际目录变更、B4 双库回滚、LOGIN 或服务切换。此更新仅为文档记录，不改验收过的生产/测试源码；更新后的文档检查尚未执行，不把旧 HEAD 的质量结果绑定到新提交。

### 2026-11-28 · PR #262 B3.3 真实回滚演练与独立复验通过

维护者 Windows 实测：从 df3737688f49c6ad9102b6d6c13df29dc7eb6c61 快进至仅追加四份文档的 5eac0a25bdf15443a1f058a955b3bc2174ee5e0d，Markdown 100 份静态检查及 git diff --check 通过，Docker 七服务运行，宿主与容器正式 OIDC Discovery/JWKS 严格只读检查通过（登录未启用）。同一 PG 19.0 本机集群隔离计划仍为 0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37，五库、19 角色、25 原 ACL、8 项待撤销 PUBLIC ACL、17 项投影 ACL、95 项有效权限及五条固定语句与此前一致。维护者实际输入 REHEARSE 并传入三组消费者审阅确认；该确认属于操作者声明，不是程序自动认证消费者。

实测 DOCKER_DB_ROLE_ISOLATION_REHEARSED：catalogStatementsExecuted=true、catalogIsolationVerified=true、catalogIsolationPersisted=false、publicConnectRetained=true、committed=false、rolledBack=true、databaseWritten=false、businessDataWritten=false、serviceSwitched=false、admissionPassed=false、isolationPassed=false、postVerificationPassed=true。另起独立 status 返回 DOCKER_DB_ROLE_ISOLATION_STATUS_READY，同指纹、存储指纹及 PG 版本，catalogStatementsExecuted=false、catalogIsolationVerified=false、catalogIsolationPersisted=false、publicConnectRetained=true、committed=false、rolledBack=true、databaseWritten=false。回滚后数据库状态 FRESH_DATABASE_VERIFIED，12 表、85 列、36 检查、20 索引、13 外键、119 注释；OIDC 只读及 Docker 七服务复验通过，最终 HEAD 不变且工作区无修改。B3.3 回滚演练与独立复验完成，实际持久化未执行；此前完整 ready 证据仍绑定 df3737688f49c6ad9102b6d6c13df29dc7eb6c61。

已核对远端现有 CLI 参数顺序、SERIALIZABLE READ WRITE 事务及独立后置验证实现，不修改已验收代码。持久化前须重新确认同一环境、三组消费者、禁止并发权限维护及原始计划指纹，并由维护者独立明确授权；结果未知、提交后独立核验失败或关闭异常禁止重试或手工恢复。B4 双库计划及演练仅可在 B3.3 真实持久化和独立状态核验完成后开展。不自动写入数据库、启用 LOGIN、切换服务或合并。此次仅更新文档，协作端未执行新 HEAD 的文档检查或完整 ready。

### 2026-11-28 · PR #262 B3.3 正式权限隔离持久化及独立验收通过

维护者 Windows 快进至 00c1e65315edb41451f15221a4d94320d5227c9c，Markdown 100 份及 git diff --check 通过。既有 Docker 七服务运行，OIDC Discovery/JWKS 严格只读探针通过。正式变更前独立状态及五库只读计划再次确认 PG 190000、原指纹 0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37、存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436；19 角色、25 原始 ACL、8 项 PUBLIC 权限撤销、17 项投影 ACL、95 项有效权限组合、5 条固定语句。维护者实际输入 APPLY，三组消费者复核及禁止并发维护为维护者声明。

实际返回 DOCKER_DB_ROLE_ISOLATION_APPLIED，catalogStatementsExecuted=true、catalogIsolationVerified=true、catalogIsolationPersisted=true、publicConnectRetained=false、committed=true、rolledBack=false、databaseWritten=true、businessDataWritten=false、serviceSwitched=false、admissionPassed=false、isolationPassed=false、postVerificationPassed=true。独立只读状态 DOCKER_DB_ROLE_ISOLATION_STATUS_READY 确认相同计划/存储指纹、PG 版本及已持久化隔离，catalogStatementsExecuted=false、catalogIsolationVerified=true、catalogIsolationPersisted=true、publicConnectRetained=false、databaseWritten=false、committed=false、rolledBack=true；此回滚仅属于独立只读核验事务。后置 FRESH_DATABASE_VERIFIED 为 12 表、85 列、36 检查、20 索引、13 外键、119 注释，同存储指纹，OIDC 只读及七服务回归通过，最终 HEAD 一致、工作区无变更。B3.3 实际数据库级隔离验收完成，不再重复执行 apply。

下一步仅进入 B4 双库原始只读计划：SCADA 固定 3 专用角色、92 条目录语句、36 正向及 15 拒绝探针候选；Keycloak 双库对象评审及 101 张表所有权候选。以上是代码预期，不是 B4 实测值。须保留实际计划指纹、独立核对对象身份及维护窗口后另行批准各自回滚演练；本轮不授权安装、所有权转移、LOGIN、服务切换或合并。B4 两库真实演练与持久化、行级授权与并发及 Schema 兼容性仍待验收，C/D/E/F 未放行。完整 ready 仍绑定 df3737688f49c6ad9102b6d6c13df29dc7eb6c61；本次仅追加验收文档，未执行新提交后的本机文档检查。

### 2026-11-28 · PR #262 B4 真实双库只读计划部分通过及 Keycloak 目录阻塞

维护者 Windows 同步 29225762d5b2da872a6d354d1a8ecb58d184aa2e，Markdown 100 份与 Git 差异检查通过；Docker 七服务、严格结构契约（12 表、85 列、36 检查、20 索引、13 外键、119 注释）、OIDC 严格只读和 B3.3 已持久化基线通过，原隔离指纹不变。SCADA 真实 SCADA_B4_REHEARSAL_PLAN_ONLY 指纹 aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0，3 专用角色、92 条固定目录语句、36 正向/15 拒绝探针预期、planOnly=true、rolledBack=true、hostBoundaryVerified=true、databaseWritten=false、installationAllowed=false、issuerBindingVerified=false、admissionPassed=false。

Keycloak 逐对象所有权候选在真实目录失败，错误为 Keycloak 对象类型、名称、所有者或 ACL 不一致；脚本按设计停止，未生成 K 指纹，未执行本轮后置独立状态及 OIDC/Docker 复验，未进入两库回滚演练或权限安装。源码定位 scripts/docker-db-role-keycloak-plan.mjs 的 normalizeInventory 单条复合断言：对象结构、允许种类、OID、名称、父标识、所有者和 clean 标志均可能触发。真实失败维度尚未确定，不将大写名称、额外对象、ACL 或 PostgreSQL 目录差异的推测记作已确认根因，不移除权限校验或更改白名单。

下一步在相同固定集群及只读事务中复用原 inventorySql，仅按固定种类聚合每项断言失败数量并核验原始目录，必要时继续细分 clean 失败来源；不输出未知对象名、业务行或凭据。确证根因后才决定最小代码修复或独立审阅环境差异，并按影响范围验证。当前只追加验收阻塞文档，不修改生产/测试代码，不执行 B4 演练、权限持久化、服务停启或合并。新提交文档检查待复验。

### 2026-11-28 · PR #262 E-179 真实 Keycloak 索引名称误拒绝定位及局部修复

维护者 Windows 在 d02c834fc37426942a59773497da19af662fd5d8 实际通过 Markdown 100 份及 B3.3 独立持久化状态复验，固定 PG 190000、原隔离及存储指纹不变。复用同版本 inventorySql 在固定 Keycloak 库和管理身份的 REPEATABLE READ READ ONLY 事务内核对真实集群并聚合六类对象：101 表、252 普通索引、101 行类型、101 数组类型、66 TOAST、66 TOAST 索引，共 687 项。仅普通索引 bad_name=4，ascii_case_only=3；所有 bad_kind、bad_oid、bad_parent、bad_owner、bad_clean 为 0。第四个索引名称具体字符未披露，不能推定。诊断 ROLLBACK 成功，工作区干净，无数据库写入。

最小修复 scripts/docker-db-role-keycloak-plan.mjs：仅普通索引名称改按非空、无 NUL、UTF-8 无损往返及最多 63 字节校验；原始名称仍参与完整指纹和投影，普通表及其余五类中的非索引对象保持原严格命名规则（普通表、TOAST、TOAST 索引、行类型、数组类型）。现有表锁和 ALTER TABLE 仅从严格白名单普通表构造，索引名不进入 SQL 或公开报告。保持对象范围、OID/依赖、所有者、clean/ACL、基线、指纹算法及正式审批门禁不变。新增三项回归，覆盖特殊索引名、编码/长度及注入隔离、非索引严格规则、名称与权限漂移拒绝。

实际协作容器 Node.js 22.16.0：与远端候选源码和测试片段逐字校验一致的纯计划/投影局部套件，原逻辑 2/4 退出 1，修复后 4/4、零失败零跳过退出 0；局部 node --check 两文件通过。候选前缀、纯函数和测试片段 UTF-16 FNV-1a 为 0c3027a5、aba47955、a1ce9aa3；逆向还原旧前缀与纯函数为 ef1705cb、fca363e7，均与远端对应片段一致。候选完整模块/测试 Blob 为 9ec1af5eef6c1bbcc42f1b56987bccf35bb4212e / 68d1bafa1f3e3894684f3f61cf8d849af7f56ecd。真实四个索引名称不在合成夹具中。没有完整仓库依赖及 Vite+/pnpm，GitHub DNS 不可达，未执行完整文件套件、中文、Vite+、docs、真实 PostgreSQL 或完整 ready。E-179 待维护者 Windows 执行 Keycloak 完整专项及全 Docker 专项（相较此前 222 项增加三项）、代码/中文/文档检查，并重新运行 B4 双库只读计划与后置 B3.3、OIDC、Docker 复验。没有 K 指纹，不批准 B4 演练、持久化、服务切换或合并。

### 2026-11-28 · PR #262 E-179/E-180 关闭，B4 双库真实只读计划验收通过

维护者 Windows 首次在 1fd5231ca40ca28c8a1c7323eeea79a0a830c4ad 通过定向 28/28、Docker 225/225 后因一处测试格式失败停止。维护者运行 vp check --fix 并提交 d9f05cb411377eec639e24f467333b88035128f2；远端比较确认仅 Object.assign 参数换行、缩进和尾逗号（+4/-1）。固定新 HEAD 完整重跑：Keycloak 28/28、Docker 225/225 均零失败零跳过，Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份、Git 差异检查通过，最终工作区无修改。

PG19.0 原生结构契约 12 表、85 列、36 检查、20 索引、13 外键、119 注释，前后 B3.3 已持久化基线、OIDC Discovery/JWKS 只读、Docker 七服务均通过。I=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37；SCADA S=aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0（3 专用角色、92 语句、36/15 探针候选、hostBoundaryVerified=true、rolledBack=true）；Keycloak K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb，KEYCLOAK_OWNERSHIP_PLAN_READY、101 表及 101 候选语句，完整六类 687 对象（101 表、252 索引、66 TOAST、66 TOAST 索引、101 行类型、101 数组类型）。外层双库对象报告目录审查通过，未知所有者及未知依赖角色计数均为零；计划和后置核验无数据库写入、无所有权转移、无服务切换。E-179、E-180 关闭。第四个特殊索引名及 Keycloak 完整目标对象身份尚待本机人工审阅，不能把目录聚合核验视为人工审阅。

下一步仅在同一固定隔离集群、既有 OIDC 可用、禁止并发管理员权限维护、维护者独立批准合成业务夹具回滚时执行 SCADA B4 真实回滚演练；重新确认 I/S/K，取得实际 SCADA catalogFingerprint（SC），核验 92 目录语句、36 正向、15 精确拒绝、夹具及目录事务回滚、原始独立基线和宿主复验。若真实过期 OIDC 记录或锁阻塞，停止、不清除既有记录、不自动重试。未授权 Keycloak 停止/演练、两库持久化、LOGIN、服务切换或合并。此前完整 ready 证据仍绑定 df3737688f49c6ad9102b6d6c13df29dc7eb6c61；此轮仅追加验收文档，新 HEAD 文档检查待复验。

### 2026-11-28 · PR #262 B4.2 真实演练阻塞与 E-181 字段级诊断修复

维护者 Windows 同步 af5d57732284df753a9e62d6fd81cd67fc51c03b，Markdown 100 份、Git 差异、Docker 七服务、PG19.0 严格原生契约及 OIDC Discovery/JWKS 只读通过；前置 B3.3 I=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37、SCADA S=aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0、Keycloak K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb 与已验收计划一致。维护者输入 REHEARSE；真实事务在安装后组合目录核验的首组“专用角色属性及依赖”拒绝，明确收到目录事务回滚标签，退出非零。无 SC 指纹、无 36/15 真实探针结果、无外部独立后置复验；不认定实际 B4 安装或演练通过，不将可能字段作为已确认根因。

最小修复只增加首组错误的固定角色及固定字段诊断，保留所有 exactRows、SQL、权限矩阵、后续检查、指纹、回滚、持久化、审批门禁；未知值及名称不输出。新增一项参数化回归，原角色属性用例同步诊断期望。协作环境 Node.js 22.16.0 局部两文件语法检查及五项回归 5/5；三个与候选一致的源码片段 FNV-1a 为 766b1975/ca3f5ad8/dc68c0a7。没有执行完整模块专项、全仓 Vite+、中文/文档或真实 PostgreSQL。下一步先只读独立核对原 I/S/K 及服务状态，确认原始角色准备及隔离状态；任何漂移停止。Windows 通过权限目录专项（预期 10 项）、全 Docker（预期 226 项）、Vite+、中文、文档和 Git 差异后，另行明确批准一次相同固定计划的回滚诊断演练；若失败，保留现场并单独只读复验，不自动重试或修复权限。实际字段差异确认前不改变安全规则。未授权 B4 持久化、Keycloak 停止/演练或服务切换。

### 2026-11-28 · PR #262 E-181 诊断关闭，E-182 控制函数权限差异待溯源

维护者 Windows 在 1dcb9234e33234983eb4ccc55b9977c4921beee8 实际通过前置独立原始状态、Keycloak 与 SCADA 计划、原生严格契约、OIDC 只读、Docker 七服务、权限目录 10/10、Docker 226/226、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份及 Git 差异。维护者再次明确输入 REHEARSE，真实事务在安装后组合目录首组精确定位四个角色 adui_scada_keycloak_runtime、adui_scada_lock_owner、adui_scada_project_create_owner、adui_scada_oidc_cleanup_owner 的 clusterFunctionExecute 差异；未报告其他角色或字段，收到目录事务回滚标签，非零退出。未执行真实 36/15 探针，未生成 SC。finally 独立复核 I=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37、S=aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0、K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb 及原存储指纹不变，catalogIsolationPersisted=true，原始 SCADA 计划仍满足三个专用角色不存在的前置，严格契约、OIDC 只读及七服务复验通过，最终 HEAD 不变、工作区无修改。E-181 真实诊断已复验关闭，B4.2 仍失败。

现有 B2 直接 EXECUTE 授权与 B4 有效权限矩阵已核实，92 条候选没有该内置函数公共授权撤销。PUBLIC 来源是待本机只读 ACL 证实的解释；先核对固定 SCADA 库实际函数 ACL 及有效权限，并审阅本库相关维护消费者。若确证该来源并明确收紧范围，才修改固定计划（新增一条局部撤销候选将改变 S 与语句数），补充负向测试和新审批；不改为允许其他四角色执行，不手工调整数据库，不重试旧演练。此提交仅文档，未运行新 HEAD 文档检查或新的数据库查询；没有授权 Keycloak 停止/演练、实际持久化、LOGIN、服务切换或合并。E-182 待确认实际 ACL 及修复。

### 2026-11-28 · PR #262 E-182 实际 ACL 根因确认与最小修复

维护者 Windows 同步 daa1eb9bc0b237663fc4523fd7480e481d1f7517，Markdown 100 份及 Git 差异通过。真实固定集群 SCADA 库 REPEATABLE READ READ ONLY 核对 pg_control_system()：管理者所有权 true、显式 ACL 非默认、PUBLIC/SCADA/Keycloak 有效 EXECUTE 均 true、SCADA grant option=false；OWNER、PUBLIC、SCADA_RUNTIME 各一条所有者授权的非 grantable EXECUTE，其他授权零，残留三个专用角色数量零；ROLLBACK 成功，工作区干净。E-182 根因为实际公共函数授权未纳入 B4 固定安装语句，非角色创建错误。

新增唯一固定本库 REVOKE EXECUTE ON FUNCTION pg_catalog.pg_control_system() FROM PUBLIC RESTRICT，保留 SCADA 直接 EXECUTE。安装前核验三条精确原 ACL，安装后核验两条精确 ACL 和原有效权限矩阵；回滚后独立前置核对原 ACL，安装态沿用后置校验。计划版本 3，93 条固定目录语句，36 正向/15 拒绝探针不变；旧 S=aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0 作废。I/K 仍需保持一致，不预填新 S 或 SC。原事务、所有角色、业务授权、审批、禁止重试及失败关闭边界保留。

实际 Node.js 22.16.0 局部源码片段语法检查和 4/4 模拟回归通过，SQL helper/固定计划片段长度和 FNV-1a 与远端候选分别为 771/322f0589、3109/83c59dfa，未执行真实 SQL、完整定向文件、全 Docker、Vite+、中文或文档检查。更新七代码/测试文件，现有测试注册数不变（Docker 预期 226）。下一步维护者审阅 SCADA 库监控/备份/维护及其他控制函数消费者，完成完整定向及 Docker、Vite+、中文、文档与差异检查，再生成新真实 S，单独批准一次 93 条回滚演练。任何失败独立只读复验并保留现场，不自动重试或手改 ACL。E-182 待真实复验，不执行 Keycloak 演练、双库持久化、LOGIN、服务切换或合并。

### 2026-11-28 · PR #262 E-182 真实复验关闭，SCADA B4.2 通过

维护者 Windows 于 273d34b4715a4272b9c842e4917ca2d2966e9683 实测四组完整定向 37/37（前置 8、权限目录 10、演练 12、宿主 7）、Docker 226/226（零失败零跳过）、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份、Git 差异通过。真实 B3.3 I=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37、新 SCADA S=cbfc3852bc860a6e576c933b5247e028d5b8056d408b42bc426cc038324f3314（版本 3、3 角色、93 语句）、Keycloak K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb（101 表、687 对象）通过；实际输入 REHEARSE。真实 SCADA_B4_ROLLBACK_REHEARSED，SC=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360，statementsExecuted=93，transactionCatalogMatched=true，runtimeProbe.status=SCADA_B4_RUNTIME_STATEMENTS_MATCHED、positiveCount=36、deniedCount=15、fixturesRolledBack=true、runtimeStatementsVerified=true；独立原始基线匹配、rolledBack=true、committed=false、databaseWritten=false、businessDataWritten=false、ownerRolesPersisted=false。外部 finally 复核 I/S/K、原始三项函数 ACL、零残留所有者、严格契约、OIDC Discovery/JWKS 只读及 Docker 七服务通过，工作区干净，E-182 关闭。rowLockConcurrencyVerified、rowAuthorizationVerified、definerSafetyVerified、admissionPassed、serviceSwitched 仍为 false。

B4.3 下一步：保持原镜像与容器，维护者在运行状态核对实际镜像 ID/版本及本机固定对象目录（101 表及其六类 687 对象、所有权、父依赖和 ACL），聚合计数不代替实际对象审阅；另行明确确认维护窗口，手动只停止唯一 Keycloak 容器，核对 exited、restart=no、无其他目标库会话及原 I/K，执行现有固定回滚入口并核对 101 条及真实 KC。成功或失败后均独立只读复核原 I/K 和原目录、严格契约，未知/异常不自动重试或恢复；仅在回滚及独立核验明确成功后另行确认恢复同一既有容器，再验证原 I/S/K、OIDC 及七服务。新提交只更新文档，文档检查尚待执行；不实际停启、不执行任何 apply、不启用 LOGIN、不合并。

### 2026-11-28 · PR #262 B4.3 Keycloak 实机回滚与恢复验收通过

维护者于 77b32f67a163525dc18b2f826691e7f8b2a4ee29 实测 Markdown 100 份、Git 差异、原生严格契约（12 表、85 列、36 检查、20 索引、13 外键、119 注释）、OIDC Discovery/JWKS 只读均通过。实际 Keycloak 26.8.2（JVM 21.0.13.1），image ID sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3，重启策略 no。固定只读对象查询身份通过，101 表、252 索引、66 TOAST、66 TOAST 索引、101 行类型、101 数组类型共 687 项；上传日志逐行复核原所有者、clean=true、类型内 OID 不重复及父对象存在，未查询业务数据。维护者手动停止既有容器，明确输入 REHEARSE，真实 KEYCLOAK_OWNERSHIP_ROLLBACK_REHEARSED，K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb，baselineFingerprint=ad6a85a866cffc738b0b1e1c8d7b467382685a786b5150c2ba43386ff40d8879，projectionFingerprint（KC）=877ba8254960856e364edd816281f74ab24c4f6fa3a815d9a52fea4fe8192ab9，statementsExecuted=101、transactionCatalogMatched=true、independentBaselineMatched=true、operatorObjectReviewConfirmed=true、operatorMaintenanceConfirmed=true、rolledBack=true、committed=false、databaseWritten=false，ownershipTransferAllowed、ownerProjectionVerified、schemaEvolutionVerified、runtimeLoginAllowed、businessAclApproved、admissionPassed、serviceSwitched 均 false。停机窗口内外部独立原 I/K、SCADA 原 ACL/零专用角色和严格契约通过，工作区干净。手动启动原 Keycloak 后前两次 Discovery 连接失败、退出 1，第三次完整严格只读 OIDC、契约、原 I/S/K、双库目录和七服务通过；与启动就绪延迟现象一致，具体原因未采集启动日志，未修改探针、未重复目录演练。B4.3 关闭。

B4.4a 仅推进 SCADA 固定持久化：先确认本机隔离目标、备份/恢复安排、无并发管理或业务夹具冲突、实际 I/S/K 不变且 Keycloak OIDC 正常；维护者单独明确批准后使用现有 --role-b4-apply 入口，以 S=cbfc3852bc860a6e576c933b5247e028d5b8056d408b42bc426cc038324f3314、SC=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360、K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb 绑定本次提交候选。期望 SCADA_B4_PERSISTED_STATE_VERIFIED、93 条、36/15 探针及夹具回滚、committed=true、databaseWritten=true（仅目录）、businessDataWritten=false、ownerRolesPersisted=true、independentInstalledStateMatched=true。再以 I=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37、SC、K 独立运行 --role-b4-status --phase=scada-installed，要求 B4_SCADA_INSTALLED_STATE_VERIFIED、三专用所有者无数据库权限、原 Keycloak 基线仍为 ad6a85a866cffc738b0b1e1c8d7b467382685a786b5150c2ba43386ff40d8879、无运行登录、正式准入或服务切换。成功后只读严格契约、OIDC 和七服务复验；禁止使用原始阶段计划入口作为安装后成功判据。提交未知或独立核验失败禁止重试/逆向修改，保留现场并单独只读核查。Keycloak apply 留待独立批准的 B4.4b。本提交仅更新文档，文档检查待实测；尚未执行任何 B4 持久化。

### 2026-11-28 · PR #262 B4.4a SCADA 实际持久化及独立安装态通过

维护者 Windows 在 1fb8b8e042fa927014b75cc8270968f177c6149c 实测 Markdown 100 份、Git 差异、原生严格契约（PG 19.0、systemIdentifier=7712647207520530475、storageHash=9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表、85 列、36 检查、20 索引、13 外键、119 注释）、原 I/S/K、OIDC 只读和 Docker 七服务通过。明确输入 APPLY-SCADA（确认备份恢复安排、演练审阅、无并发权限维护，日志不证明实际恢复测试），真实 SCADA_B4_PERSISTED_STATE_VERIFIED、S=cbfc3852bc860a6e576c933b5247e028d5b8056d408b42bc426cc038324f3314、SC=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360、statementsExecuted=93、runtimeProbe.status=SCADA_B4_RUNTIME_STATEMENTS_MATCHED、positiveCount=36、deniedCount=15、fixturesRolledBack=true、runtimeStatementsVerified=true、transactionCatalogMatched=true、independentInstalledStateMatched=true、rolledBack=false、committed=true、databaseWritten=true、businessDataWritten=false、ownerRolesPersisted=true。内嵌与独立外部 B4_SCADA_INSTALLED_STATE_VERIFIED 均确认 phase=scada-installed、I=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37、SC 不变、K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb、Keycloak 原始目录 ad6a85a866cffc738b0b1e1c8d7b467382685a786b5150c2ba43386ff40d8879 不变、b4OwnerRoleCount=3、b4OwnerDatabasePermissionsDenied=true、catalogIsolationPersisted=true、scadaCatalogMatched=true、keycloakBaselineMatched=true、keycloakOwnerProjectionMatched=false、keycloakMaintenanceVerified=false、crossDatabaseAtomicSnapshotVerified=false、independentConnectionsClosed=true、只读报告 databaseWritten=false。runtimeLoginAllowed、schemaEvolutionVerified、rowLockConcurrencyVerified、rowAuthorizationVerified、admissionPassed、serviceSwitched 仍 false。外部严格契约、OIDC 只读和七服务复验通过，HEAD 匹配、工作区干净。B4.4a 关闭，禁止重复 SCADA apply、原始 B3.3 或 SCADA/Keycloak 原计划验收入口。

B4.4b 下一步：只读复核 scada-installed、原 Keycloak 目录和此前实际 26.8.2/image ID sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3，维护者重新审阅对象、备份恢复及独立维护窗口，手动停原唯一容器（exited/restart=no），禁止其他目标库会话和并发管理员。另行明确批准 101 条所有权目录持久化，使用现有 --role-keycloak-apply，以 I/SC/K 和已回滚核验 KC=877ba8254960856e364edd816281f74ab24c4f6fa3a815d9a52fea4fe8192ab9 绑定，事务内再次核对固定计划、全部目标表 NOWAIT 排他锁、无其他会话、目录投影及 KC 后才 COMMIT。成功期望 KEYCLOAK_OWNERSHIP_PERSISTED_STATE_VERIFIED、101 条、原始目录与 KC 精确匹配、committed=true、databaseWritten=true、businessDataWritten=false、ownershipPersisted=true、independentInstalledStateMatched=true。提交后独立 --role-b4-status --phase=dual-installed 确认 I/SC/K/KC、三专用所有者数据库权限拒绝、双库目录及实际共享依赖核验通过、独立连接关闭，取得真实 dualCatalogFingerprint 及 KEYCLOAK_SCHEMA_POLICY_REVIEW_ONLY 指纹，后者仅为候选而非 Schema 验收。保持 Keycloak 停止，禁止恢复旧共享管理身份、实际迁移、LOGIN、服务切换或合并；任何提交未知、关闭或复验异常保留现场，不自动重试或逆向转移。此提交仅三份文档，最新 docs:check 和 B4.4b 实测待完成。

### 2026-11-28 · PR #262 B4.4b Keycloak 实际持久化、双库独立安装态通过

维护者 Windows 在 16aa8d548064100ae1fce6e771305406f6ab01c6 实测 Markdown 100 份、Git 差异、PG19.0 固定集群及严格原生契约（12 表、85 列、36 检查、20 索引、13 外键、119 注释）、停机前 OIDC 只读、scada-installed 及原 Keycloak 目录通过。原容器和 image ID sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3 一致，实测 Keycloak 26.8.2、restart=no；手动停止原容器，停机态原目录复核通过，明确输入 APPLY-KEYCLOAK（维护窗口及备份恢复安排确认，不代表实际备份恢复测试）。返回 KEYCLOAK_OWNERSHIP_PERSISTED_STATE_VERIFIED，K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb、原始目录 ad6a85a866cffc738b0b1e1c8d7b467382685a786b5150c2ba43386ff40d8879、KC=877ba8254960856e364edd816281f74ab24c4f6fa3a815d9a52fea4fe8192ab9、statementsExecuted=101、transactionCatalogMatched=true、independentInstalledStateMatched=true、operatorObjectReviewConfirmed=true、operatorMaintenanceConfirmed=true、rolledBack=false、committed=true、databaseWritten=true（所有权目录）、businessDataWritten=false、ownershipPersisted=true。内嵌与外部 B4_DUAL_INSTALLED_STATE_VERIFIED 均确认 phase=dual-installed、I=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37、SC=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360、K/KC 不变、DC=5327e4a3e6c1abefad8824048c6b5e20af29a866dde348d50085091500524862、b4OwnerRoleCount=3、b4OwnerDatabasePermissionsDenied=true、catalogIsolationPersisted=true、scadaCatalogMatched=true、keycloakOwnerProjectionMatched=true、keycloakBaselineMatched=false、keycloakMaintenanceVerified=true、independentConnectionsClosed=true、crossDatabaseAtomicSnapshotVerified=false；两份只读状态均 databaseWritten=false。内嵌及独立 KEYCLOAK_SCHEMA_POLICY_REVIEW_ONLY 均 KP=f4b7ac5a5aac70c21ca38107a1fad8124d11d95992d7a55a5d4309e3aee4097b，绑定原 image ID、validate/manual 候选及 initialize-empty=false、auto-create-missing-indexes=false，禁止自动迁移、保留表所有者 ALTER/DROP 能力。runtimeLoginAllowed、schemaEvolutionVerified、rowLockConcurrencyVerified、rowAuthorizationVerified、admissionPassed、serviceSwitched 仍 false。持久化后严格契约和原容器停止状态通过，工作区干净。B4.4b 关闭，两库目录分别提交，并非跨库原子快照。

B4.5 下一步使用既有 --role-b4-lock-probe，先只读确认 dual-installed 及 DC/KP、固定隔离环境和本机夹具 .local/docker/b4-lock-fixture.json。夹具只含 tenantId、projectId、subjectId、otherSubjectId，两个不同活动主体、第一主体恰有 project:read/version:read/version:append，第二主体对该工程无授权，维护者确认属于隔离测试工程；文件必须未跟踪、忽略、无链接、不含凭据。当前日志不证明夹具存在或数据库非空，允许仅聚合候选计数，不输出真实标识或自动选择业务行；没有已审阅夹具则停止，另行批准准备合成测试数据。独立确认后运行固定探针，期待 B4_IDENTITY_GRANT_LOCK_CONCURRENCY_VERIFIED、sharedLockConflictCount=2（SQLSTATE 55P03）、lockReleaseVerified=true、authorizedGrantRowsMatched=true、otherSubjectGrantRowsEmpty=true、identityGrantLockConcurrencyVerified=true、rowLockConcurrencyVerified=false、rowAuthorizationVerified=false、businessDataWritten=false、databaseWritten=false、admissionPassed=false、serviceSwitched=false；保持两个会话回滚关闭和双库目录前后匹配，外部独立复验 DC/KP、严格契约、原容器停止。异常保留现场，不自动重试、删除或变更权限。真实完整行级授权、Schema 启动兼容性、实际备份恢复、LOGIN 及准入仍待独立验收。此提交仅文档，最新 docs:check 和 B4.5 实测尚未执行。

### 2026-11-28 · PR #262 B4.5a 真实双连接锁前置核查

维护者 Windows 于 7a0c1454b0aa6a30fc8893aebfa32e43cf505fc7 实测 Markdown 100 份、Git 差异检查、两次 B4_DUAL_INSTALLED_STATE_VERIFIED、I/SC/K/KC/DC/KP 精确匹配、原 Keycloak 停止及重启策略 no、PG19.0 严格契约（12 表、85 列、36 检查、20 索引、13 外键、119 注释）通过。既有 docker-db-role-b4-concurrency.cases.mjs 原生 Node 专项 3/3，零失败、零跳过；该结果为模拟会话专项而非真实锁。固定 SCADA 库 REPEATABLE READ READ ONLY 身份验证返回 1；project_count、identity_count、active_identity_count、grant_count、eligible_grant_groups 全部为 0，ROLLBACK 成功。不存在 .local/docker/b4-lock-fixture.json；按门禁停止，未执行双连接探针，未创建夹具或业务写入。外部再次核对 dual-installed、DC/KP、原容器停机成功。当前不得将 rowLockConcurrencyVerified、rowAuthorizationVerified、schemaEvolutionVerified、admissionPassed 或 serviceSwitched 置为 true。

后续需要独立合成夹具候选及完整创建/清理门禁。准备前应只读核对全部原生业务表为空及无其他目标库会话，事务内复核并阻止并发业务写入；使用共享 Core 生成并回读校验真实首版快照，复用已安装 scada_create_project 固定例程，不补授运行角色权限。允许持久化的测试范围仅为 2 身份、1 工程、1 首版、3 授权、1 审计、1 未发布状态，共 9 行；另需本机忽略的四字段夹具与独立清理证据，不提交实际标识或快照。先经离线回归审阅并另行明确批准创建，随后独立只读确认真实数据和目录、单独批准短时锁探针，再核对夹具完整未漂移并单独批准精确清理，清理后独立复核空基线与双库目录。测试写入及清理必须如实报告，不能沿用锁探针的 databaseWritten=false 概括整个生命周期；任何未知提交/回滚/关闭结果、并发或漂移都应保留现场，不自动重试、不清库、不级联删除。此提交仅记录前置证据和候选设计；没有新增可执行数据库写入入口、未复跑文档检查、未验证完整生命周期或真实 B4.5a/B4.5b。保持 NOLOGIN、Keycloak 停止、正式发布安全门禁和 Draft。

### 2026-11-28 · B4.5 专用夹具生命周期候选与局部回归

维护者在 3407ad34e39cc72f03ead7168e975fec5431ffcd 实测 Git 快进与差异、Markdown 100 份、既有并发专项 3/3、原 Keycloak exited/no 维护状态和干净工作区，未进行真实 DML。新增固定 preflight/create/cleanup 入口、六项指纹、真实 Core 依赖接入、12 张业务表名与原生 PSL 的 @@map 静态精确对照、九行创建/清理候选及文件证据门禁；本轮没有实际操作维护者数据库或容器。

协作容器 Node.js 22.16.0 实际执行 scripts/docker-db-role-b4-lock-fixture.cases.mjs 和 scripts/docker-db-role-b4-arguments.cases.mjs：18/18，零失败、零跳过。生命周期模块和测试本地 SHA cf57814a62920f1c47818cb720fbae3e9ee6bb2c / 915f34eceda3a9177cdec2bb632bc03b534b79c9；参数模块和测试 SHA 8360f9309d313c47c50f9b3f5dd27af9a2160a0c / 059e61c3f74ada409a0b4df7542fbb251ea2804b，与远端候选 Blob 精确一致。覆盖文件实际临时目录和模拟事务、六指纹漂移、全部十二表非空拒绝、竞争会话、清单/夹具修改、授权漂移、影响行数、未知 COMMIT、关闭/独立复验与快照失败。真实 SQL、实际共享 Core、宿主 CLI 完整链、Vite+、全仓中文/文档检查、test:docker 全量、ready 和实机均未执行；新增 CLI 分派覆盖已加入既有 test:prisma8:fresh，新增生命周期与参数覆盖加入 test:docker。协作容器没有 pnpm/vp/Docker，GitHub DNS 不可达，不能替代维护者 Windows 验收。实际初次验收只允许 preflight；真实 create/cleanup 必须另行批准，不把预检或模拟报告当成真实写入/行级锁通过。

### 2026-11-28 · B4.5a Windows 真实夹具、并发锁与清理验收关闭

维护者 Windows 在 86d9ed21b781bdc1e05fb8e700d00b5cec473168 实测 B4.5a 完整生命周期：Docker 专项 239/239、Prisma 8 专项 34/34（均零失败、零跳过），Vite+ 566 个格式文件、404 个受检文件零警告错误，中文文案 430 个文件、Markdown 100 份通过。首次真实只读预检由常驻 NestJS 连接拦截，五次只读采样均为维护锁可得、其他业务库会话 1、quiet=false；维护者独立确认停止原 NestJS 后会话为零，预检成功（12 表零行、真实 Core 快照、六指纹一致、无 DML）。原 Keycloak 继续 exited/no。三份逻辑备份 SHA-256 经复验，使用原 PostgreSQL 实际镜像的独立无网络实例与新卷恢复全局角色、SCADA 12 表、Keycloak 101 表及 2 个 NOLOGIN 运行角色，恢复实例已停止并保留；仅为逻辑恢复烟测，不证明完整灾难恢复、角色密码、物理备份或恢复目录指纹等价。维护者分别批准创建、锁探针、清理。创建 B4_LOCK_FIXTURE_CREATED_VERIFIED 确认九行合成记录与真实快照、恢复清单及独立回读；真实 B4_IDENTITY_GRANT_LOCK_CONCURRENCY_VERIFIED 确认身份和工程授权两次 SQLSTATE 55P03、回滚释放、授权主体三项授权及其他主体无授权，无 DML/COMMIT；清理 B4_LOCK_FIXTURE_CLEANUP_VERIFIED 精确删除九行并提交，独立只读连接确认全部十二表零行、维护锁可得、其他会话为零。创建与清理各自 databaseWritten=true，锁探针与状态复验 databaseWritten=false，不能混用。I/SC/K/KC/DC/KP 前后保持一致，独立连接关闭，两个本机夹具证据及备份完整性保持，原 NestJS/Keycloak 停止，工作区干净。

验证边界：identityGrantLockConcurrencyVerified=true 只针对身份和授权两类行锁；rowLockConcurrencyVerified、rowAuthorizationVerified、schemaEvolutionVerified、crossDatabaseAtomicSnapshotVerified、admissionPassed、serviceSwitched 仍为 false。备份与恢复未比较全部原生对象定义、ACL、行内容及密码凭据，不声称完整灾难恢复；不提交本机夹具标识、快照、备份文件、备份路径或实际连接凭据。旧九行清理契约只接受未漂移的原始夹具，不用于 B4.5b 新写入用例。当前提交仅记录真实验收与下一批设计，未新增或执行 B4.5b 测试代码，未复跑本次文档质量链。

## 2026-11-28 · B4.5b-1 工程查询授权复核候选

- 上一文档提交 f64422c0af4c92c1e708486157d4246d1ae4004a 的维护者实测：文档 100、Vite+ 566/404 零警告错误、Git 差异、本机清单摘要及原服务停机检查通过，工作区干净。不重复 B4.5a。
- 当前候选仅修改查询仓储端口、原生适配、既有仓储测试及文档。列表同一参数化 SELECT 增加活动身份联合过滤；四项锁内读按工程、身份、授权顺序取得共享锁，身份缺失、非 active 或重复立即拒绝；权限集合仍完整交由原纯策略判断。复用 lockB4Identity 与 lockB4ProjectGrants，不新增 ACL 或数据库例程。已有列权限候选明确允许读取 scada_identities 的 tenant_id、subject_id、status。新增两个 Vitest 用例后目标 11 项，原九项同步核对新查询顺序与参数，不弱化其他断言。
- 协作容器 Node.js 22.16.0、TypeScript 5.8.3 实际对候选 lockAndAuthorize 与 list 两个提取片段校验 UTF-16 FNV-1a 分别为 5d3972ae、e3090ac7，转译无语法诊断；Node 原生测试 7/7、零失败零跳过，验证锁顺序、身份缺失/禁用/重复/未知拒绝、去除新身份复核的对照片段、跨租户与主体联合参数、工程缺失、未知权限及列表 SQL 形状。测试使用最小模拟事务、权限策略和辅助函数替身，不是完整 Vitest 或真实 SQL；不能据此声称旧系统实际泄漏或新仓储实机安全通过。
- 候选完整代码/测试 Blob 为 b02450c57b9be1313cd4987e899e36cbc55bf0d7、07061a4653bff6d2626acfbef0713c20e45dbd26、9dcdeb42852af29db57ff3fd0767309bdecfb89f。协作容器无 pnpm/vp，GitHub 域名解析失败，不能获取完整工作树和依赖，未执行全仓格式、类型、Vitest、真实 PostgreSQL 或原库复验。Windows 先生成离线契约与 Core、运行定向仓储测试、中文/文档/Vite+ 与全量单测。独立恢复实例的逻辑契约/ACL、测试事务适配及多租户夹具尚待实现与独立批准。保持 rowAuthorizationVerified=false、admissionPassed=false；不执行数据库 DML/DDL、权限变更或服务切换。

### 2026-11-28 · B4.5b-1 原生仓储回归与恢复宿主只读预检

维护者 Windows 在 HEAD 7577793bf9e9242887e6e6afea0c3042fd4633a6 实测三组原生仓储 29/29（查询 11、版本 12、授权 6），全量 82 文件 971/971，中文 430、Markdown 100、Vite+ 566 格式文件/404 受检零警告错误、Core 构建及离线原生契约通过（12 表/85 列/36 CHECK/20 索引/13 外键/119 注释，databaseAccessed=false），原 NestJS 和 Keycloak 停止，工作区干净。该证据只关闭 E-183 的代码质量回归，不代表实际 PostgreSQL 授权验收。

当前新增 `scripts/docker-db-role-b4-restore-host.mjs` 和对应 Node 测试，实际协作容器 Node 22.16.0 对最终两个文件执行 node --check 及 node --test，7/7 通过、零失败零跳过；模块 Blob 865e48506534e80f9ba8d0faf395b28beba0303b，测试 Blob 8dbe3e2c3bdb667329d7f6feede4a47b9ef8dc87。最初两次语法检查分别因生成文件残留字面换行转义、Unicode 正则未转义模板大括号而停止，已修复后执行全部七项。模拟 Docker 返回目录，验证确认参数、目标 ID、镜像、停机、网络/端口、挂载、两次目录一致性及本机端点拒绝边界；不是真实 Docker 输出或数据库验收。当前无 Docker/pnpm/vp，未执行全仓格式、Lint、中文、文档及实机预检。

Windows 先运行 `node --test scripts/docker-db-role-b4-restore-host.cases.mjs`、`pnpm run test:docker`、Vite+、中文与文档检查；再通过 `docker:db:role:b4:restore:host` 传入固定确认参数 `--confirm-readonly-restore-host` 和维护者从实际 `docker ps -a --no-trunc` 输出核实的完整容器 ID `--restore-id=<实际64位ID>`。不得使用此前助手给出的示例 Token/ID，也不得重新创建容器或改为可变名称。成功状态 `B4_RESTORE_HOST_METADATA_VERIFIED` 只代表两次宿主元数据符合限制，不是原子快照或卷内容真实性证明；`restoreCatalogVerified`、`rowAuthorizationVerified`、`databaseAccessed`、`databaseWritten`、`admissionPassed`、`serviceSwitched` 仍为 false。真实恢复目录、角色/ACL 等价性、原生低权限事务适配及多租户夹具待后续开发，任何写入另行审批。

### 2026-11-30 · B4.5b-1 恢复宿主预检诊断修正（待 Windows 复验）

维护者 Windows 在 HEAD 0d6a3ff0b9e30985359787c8a821d3cba7344b32 实测恢复宿主定向 7/7、Docker 全量 246/246，零失败零跳过。普通 `vp check` 首次因新增两个脚本格式不符而停止；执行 `vp check --fix` 后格式化完成，但新测试文件出现 7 条 `typescript(no-floating-promises)` 警告。随后维护者提交 e9e2093a97fe07500e4200db3a669c087b6306d6；日志未提供该提交后的普通 Vite+、中文文案或文档复验，真实宿主预检也未执行。

复核发现上一版预检依赖未经用户 Docker 输出核实的恢复 Token、完整 Container ID、派生容器名/卷名及 `adui.purpose` 标签。此前命令链在 Vite+ 阶段停止，未触发真实 Docker inspect。新候选删除这些计划值，只接收维护者提供的真实完整容器 ID；从原 PostgreSQL 和目标恢复容器的真实挂载中分别读取数据卷名称，核对本地卷、独立挂载点及恢复卷独占引用，并保留原服务状态、镜像、网络、端口和两次目录门禁。此处仍只核验 Docker 宿主元数据，不连接 PostgreSQL，不证明恢复库内容或权限。

修复后的 Node/Vite+、中文、文档和实际 Docker 元数据核验待 Windows 执行。缺少真实恢复容器完整 ID 时不得运行宿主检查；不创建或启动恢复容器、不操作数据库、不更改角色或权限。

### 2026-11-30 · 恢复宿主检查诊断粒度补强

源码复核发现 Docker inspect 的非零退出与 JSON 解析错误被同一 catch 合并。最新候选拆分两个阶段，并新增空输出与畸形 JSON 两种诊断回归。协作容器 Node 22.16.0 实际执行完整恢复宿主测试 **8/8**，零失败零跳过；两文件语法检查通过。此为本地 Node 测试，不是 Windows Vite+ 或 Docker 实机验收。

### 2026-11-30 · B4.5b-1 逻辑目录首次实测及诊断工具候选

维护者在 HEAD bc179adcf3a95ae88e976f71c48f09bbd1253d3f 的 PowerShell 真实日志显示：启动前恢复宿主指纹与原双库六项指纹、两侧十二表空基线和维护锁、独立 PostgreSQL 集群身份（190000）、存储标记、五个专用角色 NOLOGIN 等属性及控制函数权限矩阵 t|f|f|f|f 均通过。逻辑导出 Keycloak 摘要匹配，SCADA 与 Globals 不匹配；恢复容器已停止且后置宿主指纹通过。原库后置复核因隔离指纹变量被 PowerShell 大小写不敏感的循环变量覆盖而失败，最终无成功报告；不声称原库后置指纹已通过，不推断两类摘要差异的 SQL 根因。详见 E-188。

新增 scripts/docker-db-role-b4-restore-compare.mjs、对应 cases.mjs、根 docker:db:role:b4:restore:compare 入口及 test:docker 注册。只允许经既有恢复宿主核验的本机 Windows Linux 引擎和完整容器 ID、固定两库、明确六指纹与干净固定 Git 提交；仅在维护窗口临时启停独立恢复实例，SQL 为只读事务，pg_dump 仅 schema-only、pg_dumpall 仅 globals-only 且 no-role-passwords；导出文本仅在进程内计算 SHA-256 与诊断，不执行 SQL，不落盘。比较原始摘要，额外报告行多重集合、首个差异行号及固定类别计数，原始不匹配始终退出非零。停机、宿主后置与原库后置失败分别记录，不用最后一次错误覆盖此前摘要结果。不代表 PostgreSQL 目录完整契约、角色密码、Keycloak 全部数据或真实业务授权已验证。

协作容器 Node.js 22.16.0 实际对最终完整两文件执行 node --check 和 node --test，8/8 通过，零失败、零跳过；模块 Git Blob a9a200652ed04dab67a98d058a84786ba2e16b6d、测试 Blob 322dabdafb5cd1accbd876cd0fe82a307d613429 与远端候选相同。覆盖参数、摘要和顺序变化、差异计数及脱敏、正常启停和指纹复验、不匹配、导出失败、多个后置失败及错误原容器身份。使用模拟 Docker 和 SQL 响应，不是实机。协作容器无 pnpm/vp/Docker/PowerShell；完整 test:docker、Windows 格式及类型检查、中文、文档与实际 PostgreSQL 尚待执行。此前 247 项历史离线验收不计入本批新测试结果。原库 NOLOGIN、原 NestJS/Keycloak 停止、业务准入及服务切换均保持原边界，未执行真实启停或数据库写入。

### 2026-11-30 · B4.5b-1 逻辑目录差异实机收敛及定向诊断

维护者在 HEAD 183de7810222cb770423aff43d480b59af53eb13 的实际命令报告 B4_RESTORE_LOGICAL_COMPARISON_DIFFERENT，退出码 1，failures=[]；independentClusterVerified、emptyBusinessTablesVerified、storageMarkerMatched、dedicatedRoleAttributesMatched、clusterFunctionPermissionsMatched、originalCatalogUnchanged、restoreStopped、hostReverified 均 true。原库独立后置复核通过，E-188 控制流故障已关闭。本轮日志未给出普通 Vite+、中文、文档或全量 Docker 测试通过证据。

| 逻辑导出 | 原库行数 | 恢复库行数 | 原库独有 / 恢复库独有 | 首差行 | 分类              |
| -------- | -------: | ---------: | --------------------- | -----: | ----------------- |
| SCADA    |     2594 |       2594 | 1 / 1                 |   1863 | comment           |
| Keycloak |     4221 |       4221 | 0 / 0                 |     无 | 原始 SHA-256 相同 |
| Globals  |       46 |         48 | 0 / 2                 |     28 | role              |

SCADA 及 Globals 两侧摘要与此前失败日志一致，所有其他行差异类别为零；不能由多重集合推导语义等价。原脚本将 -- 导出注释与 COMMENT ON 归为一类，角色行也不代表角色个数；恢复实例 bootstrap 身份和控制函数所有者是否不同仍属待验证假设。原库、恢复实例及旧备份不得自动修改或替换。

新增独立定向模块，复用原三类摘要和维护窗口，仅在 SCADA 或 Globals 不匹配时追加两侧固定 SCADA 库只读目录查询。differenceEvidence 区分对象头、SQL 注释语句、其他注释及角色动作，白名单输出已知名称，其余脱敏，最多每侧 12 项；同一对象头配对仅描述字段相等，不改变摘要结果。catalogDifferenceEvidence 对比非 pg_ 角色名称（内部精确比较）、OID 10 初始化身份、七项角色属性、连接上限、成员/设置/共享依赖/数据库所有者计数和控制函数所有者、显式 ACL、授权来源与授权选项。共享依赖计数不能证明 bootstrap 固定对象没有依赖，成员/设置计数不证明内容等价；不读取角色密码或配置值，不回显未知目录正文，不执行 DDL/DML。任何新增查询失败保留三类摘要、失败阶段、独立停机和原库后置复核证据；不因诊断结果自动调整通过条件。

协作容器 Node 22.16.0 实际执行四份完整代码与测试文件的 node --check、两组 node --test 共 16/16（既有对照 9/9，新增差异 7/7），零失败零跳过；本地 Git Blob 对照：对照模块 fa734134513f3879bf86791b7a351eeda81b7db4、测试 d96730abefe1cb533de9d75346205841d0d7228e、差异模块 793b69c34d1a9a9d76090ad2345c624de2ce459b、测试 8dd6b36446a2e296961f7b2bf225d1d4b22844d2。真实 PostgreSQL SQL 语法、目录语义、Windows Vite+、全量测试、文档及中文门禁仍待维护者复验。不得标记 restoreCatalogVerified、rowAuthorizationVerified、admissionPassed 或 serviceSwitched 为 true。

### 2026-11-30 · B4.5b-1 定向诊断 Windows 实测与初始化角色根因

维护者在 e3b9cfbc86e471e97c85b12f0de37718a2b73064 实测定向回归 16/16、零失败零跳过；Vite+ 572 个格式文件、410 个受检文件零警告/Lint/类型错误，中文 436、Markdown 100、Git 差异及工作区检查通过。该提交是维护者在上一候选之上的工具链格式提交，当前远端 HEAD 已核实。本轮未执行全量 ready。

真实逻辑目录对照 B4_RESTORE_LOGICAL_COMPARISON_DIFFERENT、退出码 1、failures=[]。SCADA 2594/2594 行仅 1/1，原摘要 2057442d54d680bf6838e4e9ed6e5687d46accf9c5e41a924b5c2aab045384a8、恢复摘要 ebea132ee6e5d1213445b5dba4e22f83817093d475a7dd142782386892c874d8；该差异是 pg_catalog ACL 对象头，sameObjectName/sameObjectType/sameSchema=true，sameOwner=false；实际对象名仍为脱敏 OTHER，不能断言具体对象即控制函数。Keycloak 4221 行摘要相同 6bd09497ceb41f5fbbe7c15e49b7a45b685a2d60258816b27e478d7e5a297bc2。Globals 46/48 行、原摘要 38b49fc8ae00188d8a057e829e5bbfc3b38adcc7e96fdb4ec640e30e443b09ca、恢复摘要 a309f3cb745977b96727762dbcbab5d884a77489d945578cb1999c9d9e02948b，恢复侧额外 CREATE/ALTER ROLE 两条。真实目录非 pg_ 角色 6/7，原初始化角色 adui_scada，恢复侧唯一额外角色为不同初始化超级用户（脱敏）。adui_scada 的 bootstrap true/false、相关成员记录数 3/0、共享依赖数 0/19、数据库所有者数 5/2。独立控制函数查询确认所有者 adui_scada/OTHER、显式 ACL 均 true，原两条授权来源 adui_scada，恢复两条来源 OTHER；授权对象均为所有者及 adui_scada_runtime，各 EXECUTE、无显式授权选项，ownerMatched=false、aclEntriesMatched=false。独立集群、空基线、存储标记、五专用角色属性、有效控制函数权限、原库六指纹后置复核、恢复停止及宿主复核全部 true；所有写入、目录准入、行授权、Schema 演进及服务切换标志仍 false。E-189 根因确定，B4.5b-1 不通过。

新增纯准备模块 docker-db-role-b4-restore-bootstrap.mjs，要求可信原库以随机 64 位十六进制限制键及 quote-all-identifiers 生成全局无密码导出；仅在摘要投影中将唯一两条 restrict/unrestrict 的随机键替换为历史比较键，核验完整已确认 canonical SHA-256；拒绝额外行首元命令、异常边界、异常编码及缺失/重复/未知角色创建。仅从已验摘要的固定六角色集合中省略同名 adui_scada 的一条 CREATE ROLE，其他内容和实际随机键逐字保留。此函数不是通用 SQL 解析器或消毒器，调用方须绑定可信源、目标新初始化角色、隔离宿主及指纹；不准用任意用户 SQL 或自行算出的未确认摘要作为真实恢复许可。返回的内部 SQL 禁止日志、落盘到仓库或回显，当前没有可执行恢复 CLI 或 Docker 写入入口。禁止改变已验摘要比较规则或忽略所有恢复错误。

协作容器 Node 22.16.0 实际执行两个新增文件 node --check 及 node --test，6/6、零失败零跳过；模块 Blob bb16e40bae6f666fcdbfc798e5a4b618e418ed56、测试 Blob e5037993bd2f6beacd320f7b6805d75af151ffba 与候选远端一致。测试是合成全局导出，不是实际 PostgreSQL 19 导出或恢复。Windows Vite+、中文、文档及全量 Docker 专项待复验。新的隔离实例、原库 fresh 逻辑导出及恢复执行编排未实施；须另行批准新资源与目标库写入，不能以旧烟测或该纯函数测试宣称实机恢复完成。

### 2026-11-30 · B4.5b-1 同名初始化恢复准备 Windows 质量验收

维护者在 67045e07399df152de9ba5e6c1c2f0aa811d953a 实测 Node 6/6；普通 vp check 因两个新增脚本格式问题停止。vp check --fix 完成且 412 个受检文件零警告错误；推送格式修复 d4321834ccfbd2395331c27e03b8320d517fc3d3 后完整增量复验：6/6、零失败零跳过，Vite+ 574 格式文件及 412 受检文件零警告、Lint 或类型错误，中文 438、Markdown 100、Git 差异及工作区干净。远端提交与维护者 HEAD 一致，比较接口确认相对上一候选仅两个脚本修改。准备模块 Windows 代码质量验收完成；未执行新源库导出、真实恢复、容器或卷创建、全量 ready。E-189 与 B4.5b-1 实机仍未关闭。本次后续提交只同步文档，不新增未验证的执行代码；协作环境无法克隆完整仓库且无 Docker、pnpm/vp，未执行新的文档检查。

### 2026-11-30 · B4.5b-1 同名初始化新实例恢复编排候选

维护者已明确授权新独立容器及本地卷创建、原库只读新逻辑导出、仅新实例恢复写入；原数据库、旧恢复实例和已有备份不得修改或清理。新增 scripts/docker-db-role-b4-restore-rebuild.mjs 及对应 cases.mjs、根 docker:db:role:b4:restore:rebuild 命令；宿主模块增加内部 created/running 阶段，默认及原公开 CLI 仍只接受 exited，旧宿主指纹字段与算法不变。

入口严格核对 Git HEAD、干净工作区、本机 Windows Linux Docker 端点、原完整容器 ID、旧完整 ID 和旧宿主指纹、原双库六指纹、三个历史原始逻辑目录 SHA-256、实际源库 PG 19.0、五个数据库及初始超级用户身份、模板库 locale 属性、十二表空基线、存储标记和维护会话边界。仅支持 UTF8、简单可安全传入 initdb 的 locale、固定数据库集合及默认表空间；定制规则或其他不匹配拒绝。每个导出最大 64 MiB；新全局无密码 SQL 使用随机限制键、已确认历史摘要投影及纯准备模块，仅省略一条初始化角色 CREATE ROLE；两库自定义档案仅在内存，记录摘要及长度并在执行前重新核对，禁止输出正文或落盘至仓库。这是新导出证据，不是旧备份复验或跨库原子快照。维护窗口必须独占，禁止并发人工或其他工具操作。

在源导出和再次核验成功后才随机创建新本地卷、新容器，固定原镜像 ID、无网络或发布端口、独占数据卷及独立测试凭据。初始化身份和初始三库属性核验成功后，仅向新完整 ID 执行 psql -X、ON_ERROR_STOP=1 和两次 pg_restore --create --exit-on-error，禁止 --clean、自动重试或删除。恢复后比较三个原始摘要、角色目录属性及 pg_control_system() ACL、数据库目录属性、原生标记和十二表空基线。失败保留新资源及阶段，不继续执行后续写入；正常/异常均尝试停止新实例、独立核验旧宿主和原库六指纹及三类摘要。原应用保持停机。新逻辑摘要及定向目录通过仍不代表完整恢复权限契约、Keycloak 每行数据、真实低权限仓储或正式准入通过。

协作容器 Node.js 22.16.0 已执行新编排两完整文件语法检查及八项 Node 回归，8/8；模块 ae15dafdee19b1ce6c5c60c120ad35be512bcc23、测试 b5e288f676151ad4052942569a6c7d3772bbe966 与上传 Blob 一致。采用此前本地恢复准备和目录诊断辅助模块副本及模拟 Docker/SQL 响应。宿主修改模块 cdc35f235e4a1436d6a83921ee8e0d821b87d9c0 与远端 Blob 一致，针对该完整模块实际执行两项独立补充测试，2/2；合并运行 10/10，零失败零跳过。完整宿主仓库测试候选 9cd310533f553e1cf24d443eee97442ce7a145b9 的传输校验失败，未在协作容器执行其完整套件；不可将两项独立测试计作完整九项宿主回归。协作环境无 Docker、pnpm、Vite+，未真实创建资源、连接数据库、执行恢复 SQL、普通 Vite+、中文和文档检查。Windows 需要先完成新四组定向及完整质量检查，再执行一次真实新恢复；失败保留报告和现场，禁止自动重试。E-189 未关闭。

### 2026-11-30 · B4.5b-1 新恢复初始化失败及字段级诊断

维护者 45ddcd3a66a25f5aff6059495011f900aec62bf8 实际组合回归 39/39，零失败零跳过，Vite+ 576/414 零警告错误，中文 440、Markdown 100、Git 差异及干净工作区全部通过。此前 1bb756a8853809c7b717f2f0a5b566aaa0ea6679 两个新文件格式问题已在该格式提交复验关闭。新真实恢复报告 B4_SAME_BOOTSTRAP_RESTORE_FAILED、退出码 1，唯一错误 initialize 阶段三库初始目录不一致。源新全局及双库档案准备通过（sourceArchivesVerified=true），新容器和卷已创建、初始化尝试发生，但 restoreStepsCompleted=[]；新实例已停止，旧恢复及原库独立后置复核通过，sourceDatabaseWritten=false。三个恢复摘要、目标角色/库契约均未验收。实际差异字段未知，E-189 未关闭；新增 E-190 记录缺少字段诊断。

新增 scripts/docker-db-role-b4-restore-initial-diagnose.mjs 和对应 cases.mjs、根 docker:db:role:b4:restore:diagnose，测试纳入 test:docker。固定 Windows 本机 Docker Linux 引擎，绑定原、旧、新三容器完整 ID 和旧/新停止宿主指纹、原双库六指纹、当前 Git HEAD。仅临时启停已创建的独立新目标，源与目标固定只读目录查询，核验 PG19.0、管理身份、不同集群、独占会话、OID 10、源六角色/五库、目标一角色/三库和两表空间。按原 14 字段保留严格比较结果，额外输出默认展开 ACL 条目及原始 ACL 是否一致；不输出 ACL 或 ICU 规则原文、未知角色名称或凭据。不执行新档案导出、DDL/DML、恢复、容器/卷创建删除；启动和停止仍可能产生 PostgreSQL 内部运行状态写入。停机、旧宿主、原库六指纹及初始三库和展开 ACL 后置独立复核。诊断成功只意味着证据采集完成，不意味着目录一致、有效权限等价或正式恢复验收。

协作环境 Node 22.16.0 实际对新增两文件执行 node --check 及 node --test，7/7 通过，零失败零跳过。模块 8414a493c33250219ce6f6963ed0b69f58641a0b、测试 a64f76c4d0b221fef4cc5f4c5c9cf5d0481c16ce，实际使用宿主模块 cdc35f235e4a1436d6a83921ee8e0d821b87d9c0；本地与远端 Blob 一致。未执行完整 Windows Vite+、中文、文档、真实 Docker/SQL；协作环境无 Vite+，获取格式工具 DNS 失败。新入口必须完成普通质量检查后执行一次诊断；不要重复新建恢复实例。

### 2026-11-30 · B4.5b-1 初始 ACL 根因实测及现有目标续作候选

维护者 3640c1291b2792589f31a9f4f33980f33ac27f58 实测新增定向 7/7、Vite+ 578/416 零警告错误、中文 442、Markdown 100、Git 差异与干净工作区。实际 B4_INITIAL_CATALOG_DIAGNOSED / 0、failures=[]、initialCatalogMatched=false、independentClusterVerified、targetBootstrapIdentityVerified、newRestoreStopped、oldRestoreUnchanged、originalCatalogUnchanged=true，databaseWritten、restoreExecuted、restoreCatalogVerified、admissionPassed、serviceSwitched=false。差异仅 postgres/template0/template1 的 datacl。源三库 owner-only 原始 ACL JSON 摘要 9806a0bb986be8a8442e7058eae6500dfc2ec14186e3dcfe37c86b36be2c967c；目标 postgres NULL，目标两个模板 ACL 摘要 db080ad25195b80ce888c57d492a521c3cfbf087ee7888ba6c160ed10a6c6ee0。目标额外 PUBLIC 分别为 CONNECT/TEMPORARY、CONNECT、CONNECT，所有者权限及授权来源与源相同。E-190 字段诊断问题关闭；E-191 记录初始 ACL 收紧缺失，E-189 完整恢复未通过。

新增 docker:db:role:b4:restore:resume 独立入口，复用 docker-db-role-b4-restore-rebuild.mjs，新增纯模块 docker-db-role-b4-restore-initial-acl.mjs。仅在目标停止指纹、三身份、原六指纹、历史三摘要、随机创建标签与名称、独占卷等既有门禁通过后启停现有新实例。源与目标完整 14 字段重新查询，必须为实测唯一 ACL 差异；单事务 psql -X/ON_ERROR_STOP/--single-transaction 内固定前后身份、初始角色/库/表空间数量、ACL 及独占连接检查，只撤销目标三初始库已有的 PUBLIC 权限（postgres CONNECT/TEMPORARY，两模板 CONNECT）；不直接更新系统目录。事务内校验最终原始 ACL，事务后再次读取 14 字段、严格比较，再恢复全局和双库。原库完整数据库目录额外在撤权前及后置核验。拒绝已经修复或部分恢复的目标，未取得新的审批证据不得再次运行；失败停止后保留报告，不删除资源。仍按原逻辑摘要、角色和函数 ACL、五库目录、空业务基线、存储标记及原/旧目标后置门禁验收，不能等同完整业务权限契约。

协作 Node 22.16.0 实际执行本地上一候选完整副本同样逻辑修改后三文件语法检查与 14/14 模拟回归（原 8 + 新 6，零失败零跳过）。新增 ACL 模块本地和远端 Blob 96bbc24b8bbf28c9ce89bfab0bab80f7c4b3a53e 一致。远端编排与用例基于维护者格式化版本应用同样改动；因 DNS 无法直取完整仓库，尚未实际执行最终两个远端文件的完整组合，不能混作最终 Blob 验收。Windows Vite+、中文、文档、真实 PostgreSQL SQL 与恢复仍待验收。

### B4.5b-1 第八小步实机通过及第九小步候选（2026-11-30）

维护者 0e5f053d54f3aa256eecdad52b0befde49d5dfb2：定向 14/14，Vite+ 579/417 零警告错误，中文 443，Markdown 100，Git 差异及工作区通过；真实续作退出 0，B4_SAME_BOOTSTRAP_RESTORE_LOGICAL_MATCHED，failures=[]。reusedExistingTarget=true、newVolumeCreated=false、initialAclRepairAttempted/Completed=true、restoreStepsCompleted=[Globals,SCADA,Keycloak]，三个历史 SHA-256 全匹配，targetBootstrapVerified、targetRoleCatalogMatched、targetDatabaseCatalogMatched、emptyBusinessTablesVerified、storageMarkerMatched、newRestoreStopped、oldRestoreUnchanged、originalCatalogUnchanged 均为 true，sourceDatabaseWritten=false。目标曾真实写入；restoreCatalogVerified、rowAuthorizationVerified、admissionPassed、serviceSwitched 仍为 false。E-189/E-191 逻辑恢复修复实机闭环。

第九小步只读权限目录核验：根入口 docker:db:role:b4:restore:contract，复用原逻辑比较及原六指纹、三历史摘要，额外绑定已恢复新目标身份与停止宿主指纹、旧恢复独立复核。仅启停现有新目标。原 Keycloak 审批指纹由真实原库目录重新构造并严格校验；目标按自身集群及对象 OID 生成新指纹，比较经既有所有权模块核验的逻辑对象图（TOAST 物理名称/OID 不作为逻辑名，保留父对象、所有者等）。目标复用现有业务目录、全集群隔离、SCADA ACL/例程、Keycloak 角色与所有权/依赖及双库投影门禁。四组只读目录先收集查询计划，再各自在独立 REPEATABLE READ READ ONLY 事务内整批复验，固定身份、独占会话、共享维护锁与证据一致；不声称跨库原子快照。仅在三历史摘要、权限目录、停机及原/旧后置复核均通过时输出 B4_RESTORE_PERMISSION_CATALOG_MATCHED 与 restoreCatalogVerified=true。目标原生严格 CLI 未执行，低权限登录、行授权、Schema 演进、准入及服务切换均未验证；本轮无真实写入或创建资源。

协作 Node 22.16.0 执行新增纯契约模块 6/6 模拟测试、两个文件 Git Blob 与远端候选一致（d765c24c56fc55ce414b86d9cb0af64089712145、0c7edd81843e5bb58b0e65cea2032d15983df334）。比较编排、Keycloak 新增候选读取及其集成测试尚未在协作环境执行；Windows 完整定向、Vite+、中文/文档检查及真实 PostgreSQL 权限目录均待复验。严禁重新运行恢复写入入口或删除现场。

### 2026-11-30 · B4.5b-1 第九小步真实权限目录失败及脱敏差异诊断候选

维护者在 6ca16022e4068034a5e5b6d39de2b66b1ef6115e 完成定向 47/47、Vite+ 581 个格式文件/419 个受检文件零警告错误、中文 445、Markdown 100、Git 差异及工作区检查；上一提交五文件格式问题经该格式提交复验通过。实机权限契约退出 1，B4_RESTORE_LOGICAL_COMPARISON_FAILED，仅 permissionCatalog 阶段目标 Keycloak 逻辑对象图不一致。SCADA 2594、Keycloak 4221、Globals 46 行三历史原始 SHA-256 仍完全一致，独立集群、空基线、存储标记、专用角色、控制函数权限、原库后置、目标停机及宿主复核均通过。databaseWritten=false、restoreCatalogVerified=false、admissionPassed=false，不能宣称完整权限验收。实际差异类别尚未知。

E-192 最小诊断候选保留既有严格对象图、SQL、指纹、ACL 及成功路径。图不匹配时原与目标 Keycloak 两组已采集查询分别在既有只读事务门禁整批复验，均通过才在 failures 的原 permissionCatalog 消息追加 JSON 固定六类对象差异计数。sourceCount/targetCount 为对象数量；graph、names、parents 各为 sourceOnly/targetOnly 多重集合差异计数，后两项仅独立投影，完整父子关系仍由 graph 比较，TOAST 两类 names 及 table 的 parents 为 null。仅输出固定类别与数量，不输出任何目录原值或 OID；任一侧复验失败不输出计数，仍独立尝试另一侧。图差异仍阻断后续权限核验；原/旧后置与目标停机逻辑保持。

协作 Node.js 22.16.0 实际执行最终两个完整文件语法检查和契约专项 9/9（原 6 + 新 3，零失败零跳过），Git Blob 分别为 e3ea10d5fd0173e8a841a0d9749058a81bc7bab4、ee77e617330cc803d536d5745fdcbf5e9121db61，均与 GitHub Blob 一致。模拟夹具覆盖 TOAST 缺失、等数量但对象名称及父依赖差异、任一侧独立复验漂移；未执行真实 PostgreSQL。协作环境无 Vite+/pnpm/Docker 且 DNS 无法直取仓库，Windows 三组定向（预期 50 项）、普通 Vite+、中文、文档和实机待验收。固定同一已有目标及上一实测全部身份、指纹、摘要，只运行原 restore:contract 入口一次以取得实际差异报告；不得重新运行 rebuild/resume，不自动重试，不开放 LOGIN 或业务准入。

### 2026-11-30 · E-192 实际差异与本机低权限业务开发

维护者在 ea68df7916b7fb766ad5feca4d60ac4e8a8facfe 实际运行 50/50、Vite+ 581 格式文件/419 受检文件零警告错误、中文 445、Markdown 100；上一提交一文件格式问题由维护者格式修复并复验。三类逻辑摘要完全一致。Keycloak 两侧表 101、索引 252、行类型及数组类型各 101，名称及父对象一致；TOAST 表与其索引原 66、目标 65，均仅源侧多一项完整关系及父对象。恢复契约退出 1，restoreCatalogVerified=false，独立集群、标记、空基线、角色/控制函数、原库后置、目标停机及宿主复核通过。差异分类已取得，生成原因未证实。停止扩展此专项，保留实际失败证据与原入口，不重新恢复或降低严格标准。

本次代码开发接入默认关闭的本机低权限业务模式。协作环境 Node.js 22.16.0 执行两个完整现有测试文件（启用 Type Stripping）20/20，零失败零跳过：原有 16 项和新增 4 项；模块 Blob 4a347c0445becd17a4e9ad1d1150628a76da9110、f97bdd1eef4740e0d7592c06f2b2650585aed2ff，测试 Blob a602443b3b3e9d2f9538efb28458823c1d220ffc、637a17b6185b577c1a2f3514edce3791f9b60dec，既有辅助模块 f8e52891ffc57646974eecbdb9558caec7fa7bd0，均与实际测试文件一致。覆盖独立角色 URL、集群、身份/属性漂移、开关冲突及绑定拒绝。未执行真实数据库 SQL、NestJS 启动、Prisma SDK 事务、全仓 Vite+、完整类型检查或 ready；协作环境无固定依赖和 Docker，GitHub DNS 不可用。按维护者要求不安排本轮重复人工回归，在业务集成里程碑集中执行适用质量链。尚未生成真实运行角色绑定或授权 LOGIN，不能宣称业务准入完成。

### 2026-11-30 · 独立运行角色登录准备代码

协作环境 Node.js 22.16.0 实际执行新增 `scripts/docker-db-runtime-login.mjs` 的语法检查和完整 `scripts/docker-db-runtime-login.cases.mjs`，3/3 通过，零失败零跳过。两文件 Blob 分别为 3bdfd50a5cd3e5fea2b7f7106bc5242e8f595005、1ca28d43ecff24b1ec5a3545f776b50aa9008f0d，与实测本地一致。覆盖两个随机凭据分别写入、只在提交后连接、不回显密码、重复文件拒绝、未确认/安装证据失败不写文件，以及第二个角色变更失败时模拟整体回滚。既有两组运行边界与凭据绑定 20/20 亦通过。模拟不证明实际 SCRAM 验证器兼容、SQL 命令标签、真实事务或数据库登录成功；新入口与参数测试、固定 Prisma/NestJS 依赖、Vite+ 及真实 PostgreSQL/Docker 尚未运行。当前不安排无关人工回归，不执行真实 LOGIN、DML/DDL、重建恢复或服务切换。正式角色准备须另行明确授权。

### 2026-11-30 · MVP 业务仓储回滚与 Keycloak 独立启动候选

协作环境实际 Node.js 22.16.0 对新 `apps/server/prisma8-business-smoke.mjs` 执行 node --check，退出 0，Git Blob 8d92888a97b8f4f5d5b06a5e23c3dd15de1b20cc 与 GitHub Blob 一致；真实执行缺少确认、非法主体标识和生产环境三组参数反例，均返回 LOCAL_RUNTIME_BUSINESS_SMOKE_FAILED/PARAMETERS、退出 1，未加载数据库依赖。未执行成功路径、固定 SDK、实际业务事务、完整 Vite+ 或 Docker。新增 Keycloak 仅启动既有低权限服务的定向模拟用例，尚未执行；Compose 解析和实际 PostgreSQL/Keycloak 启动未验证。仓储烟测仅在真实原生事务内共享连接执行实际仓储，不是每项业务独立提交、HTTP 或并发测试；只有实际执行后才可能取得回滚/越权证据。保留真实权限启用及服务切换授权边界。

### 2026-11-30 · Docker 本机低权限业务装配

协作环境 Node.js 22.16.0 使用 Type Stripping，完整复制并以 git hash-object 确认两个模块与远端 Git Blob 64b8eeb9848168dc72312ce9a2da4acb50e7b002、7e4a166654f071ec5ea9e1e1f80112495ad801db 一致。另行编写并实际执行 4/4 定向 Node 测试，零失败零跳过，覆盖业务模式冲突、容器固定低权限 URL、身份/角色属性/标记及集群漂移、既有只读与宿主模式保持。此为两个完整模块的局部独立测试，并非完整仓库 test:docker 或 Prisma/NestJS 编译。已新增仓库绑定及业务启动模拟用例，尚未执行。环境无 pnpm、Vite+、Docker，GitHub DNS 不可用；真实 Compose 合并、Nginx、Keycloak 及 NestJS 尚未启动。未执行实际角色准备、业务写入、身份映射、既有 Realm 回调配置或服务切换。

### 2026-11-30 · Docker 业务联调地址与身份目标

协作环境 Node.js 22.16.0 对新增完整 `scripts/docker-business-host.mjs` 与 `scripts/docker-business-host.cases.mjs` 实际运行 node --test：3/3、零失败零跳过。Git Blob 分别为 cf039e82f7ac88c8e995bdd56dc51064bf052d25 与 3bc22b3443de19ca99dc0da32448226fd2a019ec，均与本地实测文件一致。覆盖 Docker 自定义/默认端口、拒绝冲突与非法端口、独立运行绑定与管理凭据/集群/存储标记漂移拒绝。新增身份事务集群断言、现有脚本接线和根命令静态校验尚未在完整仓库执行；当前容器无法解析 GitHub 域名、无固定 pnpm/Vite+/Docker，未运行真实数据库、业务容器、Keycloak 或浏览器。专用工程往返仅在明确确认时产生一份测试工程和第二版，使用现有已审阅的 API 夹具；不视为编辑器 UI 保存或发布验收。真实角色、身份与业务数据尚未变更，保持 PR Draft，后续一次本机集中执行。

### 2026-12-01 · MVP 完整质量验收与运行角色启动阻塞

维护者已完成 bff1b0ac9e8017ac1493faadbfbc5810fbf2e3e7 的完整 ready：Vite+ 589/425 零警告错误、971/971 单测、317/317 Docker 模拟、71/71 HTTP E2E、中文 453、Markdown 100、React/Vue/NestJS 构建成功；React 构建大分包警告不阻断。第二次独立数据库状态返回 FRESH_DATABASE_VERIFIED、PG190000、原集群 7712647207520530475、原存储哈希。角色准备连续失败，现场保留且 Keycloak 已退出、NestJS 仍运行；未取得成功的 LOGIN/业务启动证据。E-193 修复最终模块和测试在 Node.js 22.16.0 实测 6/6，包含原三项与空闲/角色拒绝、原凭据续作、残缺及跨集群拒绝三项。未执行真实 PostgreSQL、Windows Vite+ 或全仓 ready；后续仅验证此次启动修复，不重复无关全量质量链。

### 2026-12-01 · E-193 实际续作成功，E-194 原生标记读取阻塞

维护者在 e98bf41206baef35abe03d28fb4517057fe92f2d 实际返回 LOCAL_RUNTIME_LOGINS_READY，runtimeLoginAllowed=true，businessDataWritten=false、rowAuthorizationVerified=false、admissionPassed=false、serviceSwitched=false。Keycloak 启动后 NestJS 已注册全部业务和身份路由，但退出 1，双端 Created；PostgreSQL 连续报告 marker 表权限拒绝。修复仅低权限业务模式 SDK 重复首次 marker 校验，启动及事务强制身份和存储哈希检查不变。官方运行时参考支持 verifyMarker: false；仓库锁定版本实际编译和真实运行仍待验证。协作环境 Node.js 22.16.0 对与实现相同的核心函数独立执行三组定向检查 3/3（旧模式默认、宿主业务、容器业务），不等同执行仓库完整用例或真实 SDK。新增仓库定向用例未运行。只需重新构建并启动业务模式，不重复登录准备或 ready。

### 2026-12-01 · E-194 本机业务启动实际复验

维护者同步 bf42376c45d4b3fc0df26efac0a55a4ccb4e27d4 后执行 `pnpm run docker:business:up --confirm-start-local-business`，实机终端明确报告“ADui SCADA 本机业务服务启动、OIDC 发现与双端未登录接口验证通过；真实用户登录与工程互通待验收”。据此记录该入口的启动、Discovery 和双端未登录验证通过，E-194 启动阻塞解除；未提供独立退出码、具体 SDK 拒绝 SQL 或完整质量链新日志，不补造证据。不据此确认实际用户登录、工程持久化写入、跨端 UI 保存、越权拒绝、完整权限矩阵、生产准入或恢复库严格物理目录。当前本轮仅文档修订，未重新执行 pnpm/Vite+/Docker/PostgreSQL 或浏览器测试。下一阶段使用现有业务身份与浏览器入口，保留本机凭据、容器、数据及发布安全门禁。

### 2026-12-01 · 真实登录与工程往返通过，Studio 首页待复验

维护者本机 `pnpm run docker:business:browser --confirm-lab adui_scada` 实际完成真实 OIDC 登录、React Origin 创建首版、Vue Origin 追加第二版、React Origin 回读两版及摘要核对。一份专用测试工程已持久化。React 工程管理菜单与首页摘要阶段返回通用脱敏断言失败，退出码 1；后续草稿、CAS 保护、Vue Studio 未获通过证据。未提供该轮本地 HEAD，不补造证据。

E-195 候选仅修改共享浏览器测试及定向用例：直接状态节点页码、五类原有严格首页断言与固定诊断。协作环境从候选实际 Git Blob 提取函数和新增用例，以 V8 模拟断言实际执行两项均通过；未执行完整 Node 套件、Vite+、中文/文档检查或真实 Chrome。下一轮复用原已授权测试工程，不带 `--confirm-lab adui_scada` 执行业务浏览器；不得将 HTTP 夹具往返当作 Studio 编辑保存或完整 MVP 验收。

### 2026-12-01 · E-195 首页实机通过与 E-196 载入保护候选

维护者再次运行 `pnpm run docker:business:browser`，拉取显示 Already up to date，真实 OIDC 会话、React 授权列表与首页摘要通过，分页和临时 IndexedDB 草稿保存/自动保存阶段后进入取消载入与画布保护，通用断言失败，退出码 1。未提供本地完整 HEAD 或实际失败断言。尚未确认有效第二页已覆盖，Vue 未取得完整 Studio 结果。

E-196 只调整共享浏览器测试与模拟用例：视口网格四个几何属性规范化（其他 SVG 内容不变）、隔离本轮 Dialog、取消关闭等待、工程弹层超时拒绝、外部点击关闭文件菜单及四个载入阶段脱敏诊断。候选两份实际 Blob 的相关函数及八项测试（四项既有测试适配、四项新增）在 V8 模拟执行 8/8，完整文件去除 ESM 声明并替换 import.meta 后 V8 解析通过，不等同 Node 仓库测试、vp check 或真实浏览器；协作环境 GitHub DNS 不可用，缺 pnpm/vp。继续保留全部原业务断言、原草稿和专用工程，下一轮不带创建确认参数。

### 2026-12-01 · E-196 双端真实 OIDC 工程管理通过

维护者日志明确 fast-forward e85486dc..8d467be3，随后 `pnpm run docker:business:browser` 实际完成 React、Vue 首页及组态入口、真实 BFF 会话及授权列表、首页摘要、临时 IndexedDB 草稿保存和自动保存、取消载入保护、模拟远端修订水位冲突、模拟确认后远端版本变化阻断、确认载入和 CAS 基线。两端分别输出通过总结，最终输出“双框架 OIDC 工程管理专项通过；服务端工程未新增、未覆盖、未发布”。此前 E-195/E-196 实机阻塞均已解除。两端均未覆盖有效第二页，未独立记录退出码、上轮唯一失败断言或 DOM 差异，不能补造。此轮结果为维护者实机证据，当前协作环境仅补录文档，未重跑 Node、Vite+、完整 ready、真实浏览器或数据库。

既有同一主体 HTTP 夹具真实创建与追加、跨端回读已验证；本次模拟水位变化不是实际并发写入，也不验证不同主体/租户行授权。下一步按专用工程两次真实 UI 内容修改与跨端回读步骤验收；未执行前不标记 Studio 保存、真实行权限、正式发布或完整 MVP 通过。

### 2026-12-01 · 双端 Docker Studio 真实编辑保存候选

新增 `scripts/docker-business-studio-save.mjs` 和 `scripts/docker-business-studio-save.cases.mjs`，实际将最终 Git Blob a9cfe47f27241d7845f924b7919c819b87d94b92、2b6f673b45e36f71cd46275bab18dfebc20582e4 解码至本地并独立验证 Git Blob SHA 完全一致。在 Node.js 22.16.0 下两份完整文件 node --check 退出 0，node --test **7/7 通过**（零失败、零跳过）；覆盖互斥确认、唯一两版夹具、包含元数据的 SHA-256、未武装及重复武装拒绝、React/Vue 预期追加、重复/其他工程/创建/发布/错误 Origin/CAS/CSRF/设备绑定/旧内容变化拒绝，以及真实响应与独立快照不一致拒绝。HTTP 响应为测试 Mock，并非真实数据库写入。主脚本 Blob 0bee03979df43274c6827a74620966b8ed894e0c 去除 ESM 声明与替换 import.meta 后 V8 解析通过，并对其实际固定诊断函数执行四组合法及附加敏感文本反例，均符合预期；未实际运行完整主脚本 Node 入口。根 `test:projects:oidc:config` 已接入新用例，既有 ready 调用路径保持。

协作环境无法解析 GitHub DNS、无 pnpm/Vite+ 或本机业务 Docker，尚未运行全仓格式/Lint、完整离线套件、中文/文档、真实 Chrome/Keycloak/NestJS/PostgreSQL 或最终 ready。仅维护者明确使用新确认参数后才可在现有授权专用工程追加两版；执行失败或部分成功不自动重试、不新建、不覆盖历史、不发布。以真实 HTTP 201、双端界面 CAS、实际持久化内容及四版回读结果为验收依据。

### 2026-12-02 · E-197 原生 Node 断言诊断复验候选

维护者 d5da2f98 的 `pnpm run test:projects:oidc:config` 50 项：48 通过、2 失败、零跳过，新增模块七项全部通过。两个旧用例在真正的 node:assert/strict AssertionError 中收到自动追加的 actual/expected 差异文案，未命中固定诊断。由于 && 的失败停止行为，后续真实 Studio 编辑保存入口未执行。本轮无新增版本 3/4 的执行证据；不声称整个数据库绝无外部变更。维护者随后 vp check --fix 报 427 受检文件零警告/Lint/类型错误，提交并推送 dca812b3。

本次基于 dca812b3 仅将相关 Node 严格断言的固定字符串消息改为 Error 对象，保持相同操作数、业务条件、诊断分类器及精确白名单，强化已有回归。协作环境 Node.js 22.16.0 实际从最终候选 f39e6d5a23ffa38b2c15cdc2e38219583bc7aeee 和 7105a6e0e1b2ef7799976f76a5a19e331faa88af 提取首页、载入保护、快照、初始夹具及已保存结果校验五函数和依赖，原文 UTF-16 FNV-1a 指纹 e2006b7a 一致；独立 node --check 及 node --test 5/5、零失败零跳过。覆盖原生字符串断言差异、首页五类双框架、取消/冲突/确认载入的严格保护、真实快照/夹具比较、保存文档与额外写入拒绝，验证固定 Error 不含 actual/expected。四份候选完整源码经剥离 ESM 声明后 V8 解析通过。未运行仓库完整 50 项、最新 vp check、中文文档检查、真实浏览器和 Docker/数据库。复验顺序为原离线专项全部通过后再进入既有专用工程明确确认的保存模式；中途写入失败仍先核对版本，不自动重试。

### 2026-12-02 · E-197 关闭与双端真实 Studio 保存实机验收

维护者日志明确 fast-forward dca812b3..a3134903，`pnpm run test:projects:oidc:config` 全部 50 项通过、零失败零跳过（新增模块 7/7，原浏览器专项 43/43，耗时 1328.2373ms）。E-197 两项原生脱敏回归均通过。随后 `pnpm run docker:business:browser --verify-studio-save --confirm-lab adui_scada` 在既有 Docker 业务服务及预绑定普通 Keycloak 用户下完成唯一既有原两版夹具预检、React 正式图元库编辑与 UI 保存 HTTP 201（第 3 版）、Vue 正式编辑与保存 HTTP 201（第 4 版），两端内容、界面 CAS、真实持久化快照 SHA-256 核验通过；React 重新载入版本 4 并回读四版历史，最终报告“双端真实 Studio 编辑保存通过；仅原专用工程追加版本 3 和 4，四版快照均已核对，未创建或发布工程。”以上为维护者实机证据，未独立提供最后命令的数字退出码，不补造；本轮协作仅补录文档，未重新执行 Node、Vite+、Docker 或 ready。

下一步独立运行现有本机低权限仓储主动回滚烟测，须由维护者确认实际活动测试主体及目标并构建当前宿主服务端，真实回滚与越权检查尚无通过证据。既有真实保存不验证不同活动 OIDC 用户间的真实并发、全部授权矩阵或正式发布/Runtime；不足十一项的有效第二页仍未覆盖。保留原四版工程，不再次运行只能从版本 2 起步的保存模式，不初始化、重建或切换现有容器及数据库。

### 2026-12-02 · 真实低权限业务仓储主动回滚实机通过

维护者提供的同步日志显示 Already up to date；未单独打印本地完整 HEAD。随后执行 `pnpm run build:server` 与显式确认的 `docker:db:runtime:smoke`，使用既有预绑定活动测试主体。Core tsc、Prisma 8 runtime-emit、NestJS build 后成功进入真实业务烟测。FRESH_RUNTIME_CONTRACT_EMITTED 报 storageHash 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、tables=12、columns=85、checks=36、indexes=20、foreignKeys=13、comments=119、databaseAccessed=false。最终报告 LOCAL_RUNTIME_BUSINESS_ROLLBACK_VERIFIED，projectVersionsVerified、revisionConflictVerified、projectAuthorizationVerified、cookieSessionVerified、rollbackVerified、providerClosed 均为 true；businessDataCommitted、oidcLoginVerified、admissionPassed 均为 false。依据现有烟测源码，独立回读确认本次随机夹具的工程、版本、授权、审计、发布初态和会话六类记录均不存在。未单独记录数字退出码，不补造。此为维护者真实低权限仓储证据，本轮仅补录文档，未重跑数据库、Vite+ 或 ready。

此专项验证随机其他主体/租户读取拒绝及过期修订拒绝，不等同两个已登录活动主体的实际 HTTP 权限拒绝、真实并发竞争或全部权限矩阵。此前四版工程保存证据保留，不重复运行原写入专项；发布/Runtime 和生产准入尚待独立验收。

### 2026-12-02 · Docker 双主体授权与真实 CAS 验收候选

维护者确认两个普通测试用户已完成预绑定，未提供本轮实际双登录输出，不视为真实双主体通过。新增 Docker 业务入口，复用现有正式同源 API、隔离浏览器和专用工程 ACL/审计逻辑。原四版工程仅只读核验四版 SHA-256、两版空白夹具与水箱/水泵内容，第二主体必须收到三条真实 404；显式确认后另建随机空白夹具，在授权前检查读取/追加 404，随后仅给第二主体该新工程三项固定 ACL，授权事务前后核验真实数据库、角色、PG19、存储哈希及集群。竞争成功必须取得 HTTP 201+409、最终水位 2、成功版本与审计一致、首版及原四版保持不变。只读预检不连接管理授权客户端，不创建工程或授予 ACL。

协作环境 Node.js 22.16.0 实际运行从候选 Blob df2f9133a748ef8490a63cc540b1aa8c3d203a1c、d980d036616f75e13beea2950e7c709211ee68b4 提取的六个相关函数、常量和六项原样测试，复核组合文本 UTF-8 长度 14370、FNV-1a ff88d244 后 `node --check`、`node --test` **6/6 通过**（五新增、一既有，零失败零跳过）。覆盖互斥参数/TLS、唯一四版夹具、404 严格拒绝、集群标记校验、授权事务前后失败回滚和既有固定 ACL 条件。数据库与浏览器响应为 Mock，不等同真实 PostgreSQL/HTTP 验收。GitHub DNS 不可用，无法克隆完整仓库；本轮未运行完整 21 项、Vite+、中文/文档检查、真实 Docker 或完整 ready。按新命令显式确认才会创建测试夹具与授权；失败保留现场，不自动重试或授予原工程权限。

### 2026-12-02 · Docker 双主体离线通过与租户诊断候选

维护者实机 364c0cc3 的 `test:oidc:dual:config` 21/21、真实专项退出 1（同租户前置拒绝）；尚无真实三条 404 或 201+409 证据，未到工程/ACL 写入。E-198 候选先核对第二主体跨端会话，增加独立跨租户只读验收及意外跨租户的零写入分流。现有绑定和四版原工程保持；CAS 同租户硬门禁不变。完整 24 项、Vite+、真实跨租户及同租户 CAS 尚待实机，不登记为通过。

### 2026-12-02 · 真实跨租户读取隔离实机通过

维护者在 6f9aa29e 实际执行完整双主体离线测试，24/24、零失败、零跳过，随后 `docker:business:dual --verify-cross-tenant` 明确报告跨租户真实 BFF 会话、原四版工程三条 GET 均返回 404、原历史保持不变、未创建工程或修改 ACL。按该版本控制流，第二主体 React/Vue 一致性、两会话前后检查、原四版摘要和工程水位均已通过；未单独打印最终数值退出码。确认真实跨租户读取拒绝，不等于跨租户追加拒绝、同租户授权/CAS、发布、最新 Vite+ 或完整 ready。E-198 诊断实机复验闭环。后续使用同第一主体租户的另一普通活动用户，复用现有身份预览与显式绑定，不覆盖现有两位跨租户用户映射。

### 2026-12-02 · Docker 同租户真实双主体授权与 HTTP CAS 通过

维护者 fast-forward 至 22ccacd3（相对 6f9aa29e 仅验收文档变更），通过既有身份工具对新普通测试主体执行只读预览及显式绑定，输出未发现冲突、绑定提交且未授予工程权限；不记录实际 Keycloak UUID 或凭据。随后真实执行 `docker:business:dual --run-cas --confirm-lab adui_scada`，两个独立 Keycloak 会话不同主体同租户，原四版工程三条 GET 404；实际管理连接目标通过核验，新建独立随机 CAS 工程，在授予第二主体固定三项 ACL 前详情/历史/首版读取及追加均返回 404。授权后两主体读取首版一致、并发竞争取得一个 HTTP 201 与一个 409，最终修订号 2，成功版本与审计主体及双端回读摘要一致；原首版、原四版工程水位和历史及第二主体读取拒绝复验通过。脚本最终明确输出真实专项通过并保留测试工程，未单独打印数值退出码。此为真实 Docker/OIDC/HTTP/PostgreSQL 证据，区别于先前 24 项离线测试，不宣称跨租户 POST、正式发布、已发布 Runtime 成功读取、最新 Vite+ 或完整 ready 已通过。不得重复执行已完成的创建与 CAS 命令。

### 2026-12-02 · Docker 发布与 Runtime 只读验收候选

新增三个业务入口，共用严格 Docker 宿主 Origin 与可信 TLS 解析，拒绝生产、不安全 TLS 和附加写入/目标参数；复用已经实机验证的唯一四版专用工程选择与全部 SHA-256 复核，明确避开新增两版 CAS 夹具。发布预检仍严格检查真实 GET、报告结构、无缓存、400/409、摘要及水位；Studio 复用现有真实按钮和本地未保存编辑/模拟 401/404/409 保护，保持工程写入守卫；已发布 Runtime 使用实际存在的原四版工程而非随机不存在工程来验证独立读取拒绝、HTTP 404、无 SVG 与 UNAVAILABLE，并核验历史不变。既有开发 Lab 无参数模式保留。未修改正式服务端、Web 产品代码、权限或发布门禁。

协作环境 Node.js 22.16.0 从最终候选 Blob d8b7239a67ca8af579250f44dc8a0aa3f8accc28 提取被测预检模块的真实函数（补齐 Node assert 导入），完整候选测试 Blob 904853a3a1c8a0f5fa8a57c47c8db90fa2291476 原样运行；局部文件字节数及 FNV-1a 为 9844/d844e889、11872/e8f83b76。实际 node --check 两文件通过，Node 专项 15/15、零失败零跳过，包括四项新增回归。另对七个完整 JS 候选去除 ESM 声明、替换 import.meta 后进行 V8 语法解析成功；package.json 已解析。此证据仅覆盖提取的真实函数及完整预检用例，不代表完整仓库导入、Docker 宿主编排或实际浏览器。Studio 14 项和已发布 Runtime 15 项、完整 44 项、Vite+、中文/文档门禁、真实 HTTP/UI、完整 ready 仍待 Windows；协作容器 GitHub DNS 不通且无 pnpm/Vite+。

### 2026-12-02 · Docker 三项真实发布只读专项通过

维护者在 c5b07ed5 上执行三组完整 Node 配置专项：服务端发布预检 15/15、Studio 发布预检 14/14、已发布 Runtime 15/15，合计 44/44，零失败零跳过。首次真实 HTTP 预检双端通过后，Studio 在原四版夹具识别处退出 1；随后同一提交（git pull 显示已最新）重新运行完整命令链，三组离线及三项真实专项均输出通过。未取得首次失败具体身份、列表或 HTTP 分类，不能确认唯一根因，未因此放宽选择或租户、ACL、TLS 门禁。

React/Vue 真实 HTTP 预检核验版本、摘要、400/409、no-store 及四版历史；真实 Studio 通过工程载入、手工按钮、未保存画布不继承通过状态、模拟 409/迟到 401/404 的本地保护及仅 GET；已发布 Runtime 使用真实存在的原四版工程，两端真实 BFF、默认零工程请求、单次发布指针 GET 404、无未授权 SVG、UNAVAILABLE、零工程写入及四版完整性通过。未单独打印最后数值退出码，不扩大为正式发布、已授权发布读取成功、真实跨租户 POST 或生产资格通过。最新完整 ready、模拟运行页面与浏览器集中验收仍待执行。

### 2026-12-02 · MVP 集中质量链与 Docker 双框架浏览器通过

维护者首次在 1b9a6c56 执行 ready，七个 Node 脚本存在 Vite+ 格式问题，退出 1；随后本机 vp check --fix，零警告、零 Lint/类型错误，将七文件格式整理提交并推送 b687fe46。回读该提交的七份差异仅为调用换行、缩进及格式调整。该提交第二次完整 ready 日志执行至 NestJS 构建末尾，无失败；所有已输出的测试统计均通过，未单独打印最终数值退出码。

- 依赖目录 13 个清单、54 项 Catalog 依赖；10 个 TSConfig 消费端；根环境与 LF 检查通过；455 个自有代码或配置文件中文文案通过。
- Vite+ 格式 591 文件、427 文件无警告/Lint/类型错误；React、Vue、草稿存储、API Client 和 NestJS 类型检查通过。
- Vitest 单元 82 文件、971/971（含本地导入模拟源与趋势 CSV 3/3）；30 组 Node 专项合计 720/720（含 Docker 门禁 320/320）；NestJS HTTP E2E 7 文件、71/71。完整 ready 测试合计 1762/1762。E2E 中预期负向 401/403/404/503 与健康检查错误日志不构成实际失败。
- Markdown 100 份检查通过；React/Vue 构建成功，NestJS 构建执行至结束无报错。React 入口 index-9dR4MOUE.js 为 591.62 kB、gzip 172.10 kB，触发 500 kB 分包提示，非阻断；保留为后续实际性能测量与按需分包优化项，不调高阈值掩盖。
- 在实际 Docker 可信 HTTPS 18480/18481 上，Studio 两框架两分辨率每项 78/78，共 312/312；UI 两框架、两分辨率、两主题、四工作区共 32 个场景通过；Tag 管理、跨框架 JSON 往返与非法导入保护、SSE 心跳、Tag 过期、静默重连及退出资源释放均输出双端通过。最终浏览器链未独立打印数值退出码。

本地模拟工程导入 UI、各类型实时合成样本、趋势切换、CSV 实际下载和非法导入保留会话尚须双端人工复核。已有 unit/SSE 成功不能替代该专项。保持正式发布安全门禁，未验收真实跨租户 POST、正式发布及已授权发布成功路径、业务 HTTPS TCP 故障专项、生产灾备和真实工业现场。

### 2026-12-02 · 本地模拟 MVP 最终人工验收 20/20

维护者在同步 ee2bc59a 后按既有验收步骤生成临时 simulation.json 和 invalid.json。演示工程经本机 HTTPS GET 获取，Schema 0.3.0，独立工程 ID，1 页、5 个图元、5 个 Tag（2 数值、1 布尔、1 文本、1 未知类型），图元引用均指向现有 Tag；非法文件为截断 JSON。维护者在对话中明确确认 React/Vue 本地模拟运行人工验收全部通过，20/20（每端十项）。确认范围如下：

| 人工检查                   | React | Vue  |
| -------------------------- | ----- | ---- |
| 工程导入与 SVG 显示        | 通过  | 通过 |
| 本地模拟及未正式发布提示   | 通过  | 通过 |
| 数值、布尔、文本 Tag 变化  | 通过  | 通过 |
| 未知类型 BAD、值为 --      | 通过  | 通过 |
| 数值 Tag 趋势              | 通过  | 通过 |
| 切换 Tag 后采样隔离        | 通过  | 通过 |
| 未知类型不绘制正常数值曲线 | 通过  | 通过 |
| CSV 下载及内容             | 通过  | 通过 |
| 非法 JSON 保留运行会话     | 通过  | 通过 |
| 返回内置示例及页面切换     | 通过  | 通过 |

该结果为维护者人工验收确认，不是 Agent 代跑浏览器、独立 CSV 字节复核、网络写入监测或定时器计数证据。定时器释放及 SSE 恢复另有既有单测和浏览器专项。未向正式工程、ACL、发布记录或工业设备写入是本轮验收约束，不扩大为数据库审计实测结论。

汇总：b687fe46 完整 ready 的 1762 项测试及双端 Studio 312/312、UI 32 场景、Tag、Interop、SSE 通过；此前真实 Keycloak、低权限数据库、四版工程保存、跨租户读取 404、同租户 ACL 与 CAS 201+409、三项真实发布只读专项通过；本次人工 20/20 补齐既定本地模拟第一闭环。最终数值退出码未独立打印。最新文档提交尚未执行 docs:check，不重复计算已通过测试，不宣称生产或正式发布准入。

PR #262 最终阶段审阅基于 ee2bc59a：目标 feat/mvp-first-integration（非 main），相对目标 113 个提交、128 个变更文件、behind 0，GitHub 报告可合并；未见远端提交状态/Check Runs 或已有审阅线程。重点复核原生工程追加同事务身份/ACL/CAS、事务前后数据库边界、正式发布切换固定拒绝、Docker 回环和 HTTPS 业务入口、独立运行角色及配置占位符；本次不是对所有变更逐行独立审计。按本地模拟范围未发现新的明确阻断性问题；最终文档检查、维护者合并授权及合并时基线再核验仍待完成。

### 2026-12-02 · 最终文档检查通过与 #262 合并证据

维护者 fast-forward ee2bc59a..bf9ea933，执行 pnpm run docs:check，实际 100 份 Markdown 检查通过，明确打印“最终文档检查退出码：0”，随后明确同意合并。GitHub 先核对 PR #262 指派 adui-dev、head bf9ea933、目标 feat/mvp-first-integration 及 base d8363fb4（behind 0），解除 Draft 后以 expected head 约束执行 Merge commit；返回 merged=true，合并提交 4eac6f4afd57eea935639977433b4de5274094ba，目标分支回读一致。其 tree 与 bf9ea933 一致；对比实测 b687fe46 仅六份文档变化。既有自动化与人工证据不重复执行。

已定位现有 #198，目标 main（4aabaa8a49e944daa3fe3c4232edc3f22cc7dd0c），审阅时 212 个提交、391 个文件、ahead 212/behind 0；GitHub 回读可合并，暂无远端状态/Check Runs 或审阅线程。此为关键阶段及配置审阅，不是对全部差异逐行独立安全审计。相较已验收代码未发现新代码漂移。本轮更新当前阶段、端口及 Docker 操作说明等文档，不修改代码、权限和运行环境。新的文档变更须按实际 docs:check 验证；不写为已通过。预发布 Prisma、可变 latest 镜像、未选定项目许可证、远端 CI 缺失及既有生产安全事项均须保留，不宣称正式发布或生产资格。

### 2026-12-02 · #198 合并 main 与 V0.4 A1 设计候选

维护者提交最终主分支集成文档检查日志：同步至 9e9917dd 后 100 份 Markdown 通过，明确退出码 0，并授权 #198 合并 main。GitHub 核对 head、base、可合并状态和 adui-dev 指派后完成 Merge commit 19671051cad40e33588d88f6d6eff0e5c6f9668b；回读 merged=true，比较 9e9917dd 至该合并提交无文件差异。后续维护者提交 1de3108c 仅调整本文件人工验收表格格式，作为 V0.4 A1 基线。此前 1762 项测试和双端人工 20/20 仅为已验收 MVP 的证据，不重复计数为 V0.4 结果。

A1 提交 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md) 及相关阶段文档，复核实际 TagStore 质量序列、Core 类型/历史、Runtime 数据源与现有发布安全门禁。没有业务代码、配置、依赖或数据库改动。协作容器无法解析 GitHub 主机且无项目 pnpm 工具链；本批通过 GitHub 文件树进行变更文档链接、ADR 状态和需求编号的局部静态核对，不代表完整 docs:check 或 Vite+ 检查。真实网关、A2 至 A8 自动化及运行验收均待后续实施；不放宽发布门禁，不执行设备操作。

### 2026-12-02 · V0.4 A2 局部验证（PR #263）

基于 A1 fc4ee7d52bcb7d022f3a7dc9615ee876f4f2fbd2，读取完整 AI_MISTAKES 文档并筛查相关约束，重点核对 E-003、E-006、E-013、E-038、E-085 至 E-102、E-129、E-133、E-169 与 E-199；以现有 TagDefinitionCatalog、TagStore、Core ES2022 无 DOM 配置和 vite-plus/test 规范为准。新增源码、测试的 Git Blob SHA 与协作容器中执行文件完全一致，分别为 3faa28aacdc2c57c60c78899806bcd27889adf04、3543ff47290f8f055fd38894e3a5b7657e9c1528。依赖的原仓库 Tag 定义与 TagStore 源码也核对 Git Blob SHA 73789f9c765bd971244e9f5ba947ca2cb61fcb24、78e22557523275fecb9e6172cc6b02230c60c58b。

实际局部验证：

- Node 22.16.0，临时隔离目录通过 node --experimental-strip-types --test 执行原 gateway-acquisition.test.ts；只在临时 node_modules 中提供基于 Node 内置 test/assert 的最小 vite-plus/test 适配，未修改实际生产或测试源码。27/27 通过，退出码 0，无跳过。此为相同测试定义的局部运行，不是正式 Vitest。
- TypeScript 5.8.3，实际 Core 新文件及原依赖以 strict、ES2022 lib、NodeNext、noUnusedLocals/Parameters、noFallthroughCasesInSwitch、erasableSyntaxOnly 与 noEmit 检查，退出码 0；测试文件使用临时适配类型声明亦通过，不代表仓库固定 TypeScript 6/Vite+ 全量类型检查。
- 原仓库 check-chinese-messages.mjs（Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9）在隔离目录扫描新增源码/测试和两份原依赖，根必需文件以空占位构成局部夹具，退出码 0；不登记全仓 messages:check 通过。
- 变更文档相对链接、ADR 编号及状态、需求编号唯一性和 LF 局部静态核对；不登记完整 docs:check 通过。

GitHub 直连在协作容器 DNS 失败，无 pnpm、Vite+ 与 Oxfmt 项目环境。正式 vp check（含格式、Lint、类型）、vp test run packages/core/test/gateway-acquisition.test.ts、完整 messages:check、docs:check 和 ready 待阶段集中执行。现有业务代码仅新增 Core 模块和导出，无网关进程、生产接口、数据持久化、真实工业协议、机器身份认证或发布安全门禁变更。本批 27 项局部测试不能代替真实双端、网络或工业安全验收。

### 2026-12-02 · V0.4 A3 局部验证（PR #263）

基于 A2 ce2ce47ef70b376a70c2d52f7ba2261bc1772488，重新获取 AI_MISTAKES 全文并筛查 E-003、E-006、E-013 至 E-015、E-022、E-038、E-085 至 E-102、E-133、E-138、E-169、E-186、E-199 等相关约束；读取实际根脚本、pnpm workspace、共享 TSConfig、配置检查、现有本地报警 Lab 与 ADR-0074。新增独立有限合成进程，不启动网络或真实设备，不读取用户业务配置，不新增第三方依赖、工作区清单或锁文件。

实测于隔离协作目录，Node 22.16.0：

- `node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/synthetic-gateway.cases.mjs`：原生 Node 14/14、退出码 0、无跳过，不使用 Vitest 适配。测试实际启动四次独立子进程，其中三次正常输出三批后退出，另一次额外参数拒绝且无采样。重启随机会话不同、旧会话报文拒绝；不代表真实机器认证。
- 直接运行 main.ts 实际输出三行 SIMULATION NDJSON，序列 1/2/3、snapshot/delta/delta；数值 40/42/44，布尔与文本交替，未知类型 BAD/null，源时间 null。每批通过 A2 契约校验，不写入业务数据。
- TypeScript 5.8.3 与容器已有 @types/node 25.1.0，使用与共享 Node 配置对应的 strict、ES2023、NodeNext、verbatimModuleSyntax、erasableSyntaxOnly、noEmit 与未使用项检查，实际入口及传递依赖通过，退出码 0。与仓库固定 TypeScript 6.0.3/Node 类型版本不同，不代表正式 typecheck:gateway 通过。
- 原仓库中文文案检查器在隔离夹具扫描 13 个自有代码或配置文件，退出码 0；部分根文件为空占位，未运行全仓 messages:check。测试文件 node --check 退出码 0。
- 本地文件及远端候选 Blob SHA 对照：main.ts 06325e16ae03ded6cdf82e29f34c916157931a9f；synthetic-driver.ts c6f8a748d329e43a8ee5b8ecc923ce81f28d0362；synthetic-gateway.ts 98a0dc22c4ec1f79ad22ab0c85cfb1ae74e29478；tsconfig.json 3fbb5667a002278d7e4435db1b31da370e7b76a9；synthetic-gateway.cases.mjs 60a054a05b6993871d2abbb7c8003a5970deae72。A2 Core 三个依赖 Blob 与前批一致。
- 根脚本仅新增三个入口并将 typecheck:gateway、test:gateway 接入 ready；静态 JSON/脚本锚点与变更文档链接检查。完整共享配置、依赖、格式、Lint、文档和正式质量链仍待验收。

当前 CLI 固定有限采样，输出写入可能阻塞，真实背压超时、信号退出、持续调度及断线恢复属于 A4；实际传输字节上限、可信机器登记、平台投影和生产准入尚未实现。协作容器无法直连 GitHub、缺少固定 pnpm、Vite+、Oxfmt，不冒称正式验收通过。

### 2026-12-02 · V0.4 A4 局部验证（PR #263）

基于 A3 c7473608a23da1b434c5ebe5263b759d98245870，重新获取 AI_MISTAKES 全文并筛查异步取消、资源重入、超时、错误保留、Node 进程、中文/格式、工具链和证据边界条目，读取实际 A3 源码、测试、根脚本、共享配置及 ADR-0074。A4 新增一次性有界合成调度，重连预算固定总数；只有旧连接/读取操作结束且驱动关闭成功才允许重连，迟到结果不输出；输出失败/超时及非法批次不重试，未释放资源要求隔离退出。CLI 默认仍三批，显式持续模式每次确认输出后间隔 1000ms。所有预设均为本地实验参数，不是生产 SLA。

实际验证于隔离协作目录，Node 22.16.0：

- `node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/*.cases.mjs`：31/31，退出码 0，无跳过（原 A3 14 项与新增 A4 17 项），含实际独立进程持续输出四批后 SIGTERM 正常退出、原有限入口及重启。覆盖可取消超时、迟到拒绝、不合作读取、重连前关闭、退避停止、输出挂起、关闭失败/超时、固定映射及启动/停止边界。真实信号用例 Windows 明确跳过，仍须实际控制台验证。
- Linux 真实管道探针：预填满 65536 字节的 OS stdout 管道并保持读取端不消费，进程退出 1（约 0.211 秒），固定诊断 OUTPUT_FAILED，预填充内容完全不变；关闭读取端的真实管道同样退出 1、OUTPUT_FAILED。首次探针错误地只预期 OUTPUT_TIMEOUT，实际非阻塞写入立即失败；随后按不允许成功/重发的语义复验两种真实故障，均通过。该结果不证明 OS 写入必定等待超时，模拟挂起测试独立覆盖截止及隔离。
- TypeScript 5.8.3、@types/node 25.1.0 局部严格检查（ES2023、NodeNext、verbatimModuleSyntax、erasableSyntaxOnly、noEmit、noUnusedLocals/Parameters、noFallthroughCasesInSwitch）退出码 0；原仓库中文文案检查器扫描隔离夹具 15 个文件通过；新增 Node 测试语法检查通过。非正式固定工具链或全仓检查。
- 已执行文件与远端候选 Blob 完全一致：main.ts ad91ef6d7c95c471384d7467178c0d583e7af1b1；scheduled-gateway.ts b212c1570768f9d6bf24f9d9e7d61eeb8063f836；scheduled-gateway.cases.mjs 8cbe72c2a7e330ed71ec2ae841b0794a3163279c。保留 A3 驱动、有限测试辅助函数、原测试及 A2 Core。
- 根脚本新增 lab:gateway:continuous、test:gateway 扩展两份测试；ready 原命令不变，config:check 同步约束。静态文档链接和 ADR/LF/需求编号另行核对。

当前计数为已确认输出而非服务端接收/持久化，未确认输出或进程退出可能留下截断帧；接收方须丢弃并处理 EOF，A5 尚未实现。Node 事件循环中的超时无法强制中断阻塞 JavaScript；真实协议库及外部监督进程、Windows 控制台、正式 Node 24.18.0/pnpm 12.23.0/TypeScript 6/Vite+、完整 ready 及现场安全证据仍待对应验收。不修改生产权限、业务数据或正式发布固定拒绝。

### 2026-12-02 · V0.4 A5 局部验证（PR #263）

基于 A4 7d5a07f47c17d22061f7bf8aa42af1dd90c7dacb，重新获取 AI_MISTAKES.md 全文并筛查相关错误条目，结合 ADR-0074、现有 NestJS 配置、Core TagStore、A2 会话门禁、A4 子进程输出契约和共享脚本实现本机接收候选。选择固定子进程私有 stdout 而非公开采集路由；实验作用域和 SIMULATION 均不作为正式认证证据。

隔离协作目录实测：

- Node 22.16.0 原生 Node 三份网关/接收测试合计 48/48，退出码 0、无跳过：原 A3 14 项、A4 17 项、新增 A5 17 项。包含分片及中文多字节、单批原始字节限制、非法 UTF-8/JSON/重复键、固定作用域、新旧管道及会话、重放/序列缺口、平台序列不复用、超时及倒退时钟、冻结通知、订阅异常/重入/上限与真实子进程接收。测试的是本机隔离候选，不是生产 ACL、机器认证、真实工业网络或 NestJS HTTP。
- 实际有限子进程 CLI 输出三批；接收端观察 snapshot/delta/delta，液位最终 44，EOF 使三个正常 Tag 为 STALE，未知类型 BAD/null；三份实际采样与派生失效的序列、接收时间和 lastSampleAt 分离。实际来源明确 SIMULATION，machineIdentityAuthenticated=false。
- TypeScript 5.8.3、@types/node 25.1.0，以实际 A2 和 TagStore 相关源码、A5 共享目录、临时 Core 局部编译产物及实际接收器/网关源码执行严格类型检查通过；首次手工编译验证命令遗漏相应 TS 扩展名配置，补齐 allowImportingTsExtensions 后通过，不修改生产配置。未执行仓库完整 Core 构建或正式 Node 24.18.0/pnpm 12.23.0/TypeScript 6/Vite+。
- 仓库原中文文案检查器在隔离夹具中检查 22 个自有代码或配置文件通过；新增两个 MJS 文件语法检查通过。隔离 NestJS module 及 spec 已编写但依赖不可用，装配、销毁测试与正式 NestJS 编译未执行。
- 本地实际文件与远端候选 Blob 核对：gateway-lab-catalog.ts f789941fece8bef3d719d496b4ecff2bcad66c16；synthetic-driver.ts 50374a755cd51678d4f159ba51c1de35b9db1d6a；local-gateway-receiver.ts 0191213700d756a69e2bf066447806203ecf3cdf；lab-gateway-receiver.mjs 7331c6d073b41fe88080718b88e5ca109cbf8ecf；gateway-lab-receiver.cases.mjs 0a65546d3a4dda05fc137aec1ca1e5ed9152e70d。未执行的 Nest 模块及 spec Blob 分别为 12f36cbc0b7f20312c27c72d8f1304cfc5b91345、5fcd463beae10f4a01c1fb6ba9db066ed396803c。
- 根脚本、Core 根导出及共享检查按实际仓库入口更新；ready 原命令不变。实际根工具链与完整 docs:check 尚未运行。

A5 不新增公开路由、不连接设备、不继承业务凭据、不访问数据库、不启动生产服务，不改变已有 AppModule 或发布安全门禁。当前 freshness 没有独立后台定时器，持续监督、周期失效、SSE 与双端订阅属于 A6；真实身份、工程 ACL、Windows、正式工具链及完整生产证据另行验收。

### 2026-12-02 · V0.4 A6a 局部验证（PR #263）

基于 A5 c8026b8f67876fb3cd6899ab42519526b9054f31，重新获取 AI_MISTAKES.md 并检索过程监督、SSE、关闭、背压及质量相关经验，核对现有 NestJS HTTP 安全策略、隔离模块、Core 作用域、网关 CLI 与共享配置。A6 拆分服务端 A6a 与后续双端 A6b；本批固定实验服务仅回环，不连接正式业务环境。

- 隔离协作目录实际 Node 22.16.0 执行四份原生测试共 58/58、退出码 0、无跳过（A3 14 + A4 17 + A5 17 + A6a 10）。新增十项覆盖实际 SIGKILL 后先失效再重启、平台序列递增、实际 SIGSTOP/SIGCONT 在无客户端读取时自动过期及恢复、短命进程固定重启预算、退避停止与启动前停止、同步订阅停止不重入、两条真实回环 SSE 一致、HTTP 主机/跨站/方法/请求体/路径拒绝、16 路容量及释放、同步首帧背压、未确认退出禁止重启。最后两项分别使用故障夹具，不声称真实 TCP 饱和或不可杀死进程。
- 真实子进程正常停止的单独探针观察液位 42、GOOD、sequence=2，停止后为 STALE、sequence=3，lastSampleAt 不变；实际重启和双 SSE 另有回归。原生 HTTP 测试直接装配 LocalGatewayHttp，不是 NestJS 或双浏览器测试。
- TypeScript 5.8.3 与容器 Node 类型，使用实际 Core 相关源码子集及局部编译产物检查接收器、监督器与 HTTP 类通过；原中文检查器隔离目录 26 个自有代码/配置文件通过；新增 MJS 语法通过。未运行正式 Core 完整构建、NestJS 入口类型检查/装配、Vite+、Windows 或完整 ready。
- 实测文件 Git Blob：gateway-lab-catalog.ts a69f19060c64effeadf9e03b3db0324ba66cade6、local-gateway-receiver.ts d38051997e4b524e7c6393b6932aa2b21b123c49、local-gateway-supervisor.ts 9fc56ca9885154da2d32638c2bf74853c8fa30f8、local-gateway-http.ts 7bc2d26b46a45e957e40847af2bc79858d037103、gateway-lab-supervisor.cases.mjs 94be0e53f5cee13e486a5bf001b40631d9613740；未执行的 NestJS 独立入口候选 54d596e3ab2574715b1e3d1a409d767821d5d5e2。根脚本/共享配置按原入口接线，正式工具链尚待执行。

A6a 阶段结束仍不宣告 A6 整体完成。Windows POSIX 暂停用例明确跳过；实际 Windows 停止确认、NestJS 启动与关闭、共享 Runtime、React/Vue 浏览器、生产认证及现场网络须独立验收。没有修改默认 AppModule、业务数据库或正式发布拒绝策略。

### 2026-12-02 · V0.4 A6b 候选验证（PR #263）

基于 A6a 6655e1e93287be418577e4f7878e299fd80883c6；重新获取 AGENTS.md 和 AI_MISTAKES.md，重点核对 E-002/003/006/007/008/014/022/031/038/085/087/088/089/091/093/095/099–103/128/131/133/165/169/199/200。错误复盘文档体积超出单次输出预算，完整文件已获取，但未逐段完整审阅，不能声称完成全文人工审阅。

- 协作环境 Node 22.16.0 实际运行与 GitHub Blob 6d3ab39b3fbaa13989b032f1678f5803b8b884c9 一致的代理源码：node --check 退出 0，独立 Node assert 探针核验默认关闭、生产/构建/预览拒绝、固定回环端口、固定路径、禁用跨域/WebSocket 与凭据头移除，退出 0。这是代理函数和回调夹具验证，不代表实际 Vite 代理或网络已经验收。
- 本批九项原生回归定义覆盖固定工程、空/完整快照、平台连续重启快照、STALE 与采样时间、重连水位、非法来源与序列、自动过期、同步首帧关闭及代理门禁；当前未执行完整测试文件。前序 A6a 的 58/58 仍是旧批次证据。
- 新增真实 Chromium/CDP 双端逐一 TCP 静默专项候选，尚未运行。不能将浏览器脚本存在视为通过。GitHub 直接克隆 DNS 失败，固定 pnpm/Vite+、正式 TypeScript、Windows、NestJS 装配、完整 ready、正式文档与中文检查均待实机。
- 无依赖、锁文件、数据库、现场设备、机器认证、业务 ACL 或正式发布门禁变更。PR 保持 Draft，A6 未整体通过，A7/A8 尚待执行。

### 2026-12-02 · V0.4 A7 发布安全准入评审（PR #263）

基于 A6b 6c14151f04f2a8ac61c00c87fd59953c32b714c1；重新读取 AGENTS.md、获取 AI_MISTAKES.md 全文并重点审阅 E-038/047/085/087–089/091/093/095/099–102/139/157/163–165/169/183/197–200。全文体积超过单次输出预算，未逐段完整审阅；A7 按 ADR-0074 仅修改文档，不修改代码、测试、配置或锁文件。

- 完整非截断 Git tree 比对 main 1de3108c91302ee91db6b344594aa78fef17d901，累计 47 个变化路径；默认 AppModule、正式 main、工程控制器/过滤器、发布门禁、原生发布仓储、工程 Guard、PublishedRuntime/视图、Core 预检、pnpm 锁文件共 11 个关键文件 Blob 一致。未发现非 gateway-lab 既有服务端源码、数据库 Schema/部署/compose 及正式发布、报警、历史相关核心文件变更。
- 真实协作容器 Node 22.16.0：复制 project-release-safety-gate.ts，git hash-object 等于远端 Blob beae664dac4c68871fb63efcb0203cd59fd71dc3；临时预检夹具模拟通过、失败和抛错，实际 node --experimental-strip-types --test 执行 7/7、失败/跳过 0、退出码 0。覆盖静态工程、预检失败、异常脱敏、缺失上下文/工程不符、隐藏规则及未知绑定、破损目录和 getter、伪造放行字段；检查固定异常、冻结阻塞、脱敏与未修改静态工程。临时探针不提交，不计入 67 项网关或正式 Vitest 统计；不是实际 Core、NestJS、PostgreSQL 测试。
- 源码核对新发布与内部回滚调用 switchRelease，固定 gate 先于事件 INSERT/指针 UPDATE；既有合法历史幂等回执在当前授权和请求语义核对后返回，零新写入。既有仓储与 HTTP 测试定义分别覆盖拒绝零 DML 与固定 503/no-store；未重新执行正式测试。A6a 前序 58/58 和 A6b 局部证据范围不变。
- 新增 [网关发布安全准入评审](GATEWAY_RELEASE_ADMISSION_REVIEW.md)，记录 11 个生产证据缺口、7 组 A8 验收门禁及新增实验路由隔离的待实测项。当前 git ls-remote DNS 失败，容器无 pnpm/Vite+，未运行全仓检查、正式 Windows、NestJS、浏览器及真实业务/工业专项。正式发布和回滚新状态切换继续固定拒绝，不操作数据库、授权、设备或部署。A7 是评审交付，不是生产安全通过，A8 尚待执行。

### 2026-12-02 · V0.4 A8 第一轮集中验收（部分实测，PR #263）

验收基线 23747e9f2c6743d133edfc7348c01a71b248029e。协作容器无法解析 github.com（git ls-remote 退出码 128），仅有 Node 22.16.0 和 TypeScript 5.8.3，未取得仓库固定 Node 24.18.0、pnpm/Vite+ 及完整依赖；本次没有新增代码、测试、配置、依赖或数据库操作。

- 从该 HEAD 取回实际 Core document.ts、gateway-lab-catalog.ts、tag-definition.ts、tag-store.ts，Runtime gateway-lab-document.ts、gateway-lab-runtime.ts、tag-source.ts，gateway-lab-runtime.cases.mjs 和 gateway-lab-dev-proxy.mjs，共九份源码/测试；逐一 git hash-object 与该 HEAD 的 Blob 比对一致。仅在临时目录用最小包入口直接重导出上述真实 Core 源码，不替换 Core 校验逻辑、不改测试文件。实际执行 `node --experimental-strip-types --test packages/runtime/test/gateway-lab-runtime.cases.mjs`，9/9 通过、失败 0、跳过 0、退出码 0。覆盖固定工程、空快照、连续序列、质量/采样时间、重连、伪造来源和非法字段、自动过期、同步失败清理及代理配置。该运行不是完整工作区 Core 构建、pnpm run test:gateway 或 Vitest。
- 对上述真实 TypeScript Core/Runtime 子集执行 tsc 5.8.3 strict/noEmit、ES2023、Bundler、DOM、verbatimModuleSyntax、noUnusedLocals/noUnusedParameters/noFallthroughCasesInSwitch，退出码 0；另实际转译同一子集供隔离浏览器探针加载。正式 TypeScript 版本、Vite+、React/Vue 和 NestJS 编译未执行。
- 实际启动 Chromium 144.0.7559.96 的隔离浏览器探针，使用上述 Runtime 转译产物、真实本机 HTTP/SSE 夹具及哈希一致的仓库 sse-fault-proxy.mjs（2aba7c25f89e87127cdb9e177bae275dffc8dd69）。页面首次导航被协作环境管理策略拒绝（net::ERR_BLOCKED_BY_ADMINISTRATOR，探针退出码 1），未建立浏览器 SSE，未执行 TCP 静默、恢复及卸载断言；已清理本次探针进程，不绕过管理策略。此探针不等于正式 test:gateway:browser，后者仍待维护者双端真实执行。
- A6a 基线 6655e1e93287be418577e4f7878e299fd80883c6 至本次 HEAD，19 个相关网关/Core 源码、配置和测试路径 Git Blob 未变化；前序 58/58 是历史实际结果，不算本轮重新运行。正式 test:gateway 预期 67 个定义，须以同一 HEAD 的真实完整测试统计确认通过、失败和平台跳过；不把 58 与 9 的不同执行批次宣传为本轮 67/67。
- Git tree 静态核对 11 个关键正式根模块、发布仓储/门禁、工程 Guard、发布 Runtime、Core 预检及锁文件与 main 1de3108c91302ee91db6b344594aa78fef17d901 一致；当前 HEAD 无 GitHub Actions PR 工作流或 combined status 记录，不能声称 CI 已通过。A7 的固定安全门禁局部证据保持原范围。

A8-01、A8-02 部分实测，A8-04 浏览器环境阻塞，A8-07 部分静态核对；A8-03/05/06 待实际执行。详见 [网关发布安全准入评审](GATEWAY_RELEASE_ADMISSION_REVIEW.md) 和 [HARNESS](HARNESS.md)。A8 尚未验收完成，PR 保持 Draft，正式发布与内部回滚新状态切换继续固定拒绝，不新增真实设备、生产权限或数据库操作。

### 2026-12-02 · V0.4 A8 Windows 首轮失败与 E-201 修复候选（PR #263）

维护者在 25dd78b17120a9c8d4c78cf02802106672e164e8 实际完成快进同步、pnpm 12.23.0 冻结锁文件安装、依赖目录（13 清单/54 Catalog）、共享配置（11 TSConfig）、环境与 LF、中文文案（479 文件）、离线测试 2/2、37/37、4/4 和 Core 构建；代码生成报告 databaseAccessed=false。首次 ready 在 vp check 的 22 个格式文件处退出 1。vp check --fix 完成格式化，但 451 受检文件仍有两处 TS7016 与两处 unicorn(no-useless-spread)，后续测试未运行，详见 [AI_MISTAKES](AI_MISTAKES.md) 中 E-201。

本轮仅补网关代理同名 d.mts，接收器和 HTTP 两处展开改为显式 Array.from 具名快照；保持原代理 MJS、回环门禁、认证头清理、通知成员资格检查、异常隔离及订阅关闭语义。不改依赖、TSConfig、Lint、锁文件、数据库及发布拒绝策略。协作环境重新获取错误复盘全文并审阅相关条目（E-003/006/008/013/038/085/087/169/199 等），未逐段人工复阅全部长文。实际原代理 Blob 6d3ab39b3fbaa13989b032f1678f5803b8b884c9 一致；TypeScript 5.8.3 严格 NodeNext 导入缺声明复现 TS7016、退出 2，加入声明后 NodeNext 与 Bundler 各退出 0（本地结构化类型夹具，不是 Vite 真实依赖）；Node 22.16.0 原代理实测和两个独立集合语义夹具合计 3/3、零失败/跳过、退出 0。新增声明 Blob b6bd8f18dbf92a04550b98db69fd468910bafc5e 与局部实测一致。协作环境仍无固定 Vite+、pnpm 与完整仓库，不能宣告 22 个文件已经在远端完成格式化或正式 Lint 通过。

维护者本机格式化未推送；先保留本机 diff，再仅快进同步远端候选并重新执行实际 vp check --fix，核对格式化差异及 vp check 零错误/警告，再执行完整 ready，记录实际统计和退出码。A8 未整体通过，PR 保持 Draft。

### 2026-12-02 · V0.4 A8 Windows 完整质量链及双端真实浏览器验收（PR #263）

维护者 Windows 在提交 `8d0d6969c9b7f72ed9066bf60f05065829b6575e` 实际运行。PowerShell 7.6.10、pnpm 12.23.0；先 `vp check --fix`，随后以 Git 提交 `8d0d6969` 推送 22 个文件的格式整理（930 insertions / 457 deletions），冻结锁文件安装通过且未修改锁文件。

- `vp check --fix`：619 个文件格式化通过；紧接的正式 `vp check`：452 个受检文件，0 警告、0 Lint 错误、0 TypeScript 错误。
- `pnpm run ready` 最终退出码 **0**。依赖目录 13 清单/54 Catalog、共享配置 11 个 TSConfig、环境/LF、中文文案 479 文件均通过；离线 Prisma 原生契约及 CLI 测试 37/37、4/4；Core、Web React/Vue、Server、Gateway 类型检查和构建均通过。生成步骤明确报告 `databaseAccessed=false`，本轮未执行数据库迁移、重置或业务写入。
- Vitest 单元测试 84 文件、999/999；服务端 E2E 7 文件、71/71；文档检查 102 份通过。Docker/OIDC/发布只读等 ready 中配置与原生安全回归均按日志执行通过。
- 网关原生专项 67 项：65 通过、0 失败、2 项 Windows 平台跳过。两项跳过分别为 POSIX `SIGTERM` 进程信号用例（明确提示 Windows 须做控制台验收）和使用 `SIGSTOP` 暂停子进程的 freshness 用例；不能将其写成 67/67 无跳过。
- React 与 Vue 构建均成功。React 主 JS chunk 591.62 kB，Vite 给出超过 500 kB 的分包建议；这是非致命构建提示，不影响本次 ready 退出码。
- 维护者随后执行 `pnpm run test:gateway:browser`，最终退出码 0。脚本实际检查 4182/4183 两端页面及固定 `/gateway-lab/tags` 快照，然后逐端使用 Chromium、真实同源 SSE 与 TCP 故障代理；React 和 Vue 均报告真实 SSE、TCP 静默、采样时间保护、快照恢复及卸载通过。该结果覆盖 A8-04 的自动浏览器专项，不等于人工视觉验收，也不证明 Windows Ctrl+C 清理已完成。

A8 当前边界：

- A8-01 完整质量链：通过（基线为 `8d0d6969`）。
- A8-02 单测、网关原生和服务端 E2E：通过，保留两项 Windows 平台跳过。
- A8-03 独立实验 HTTP/SSE 在浏览器专项期间可用，固定模拟快照和双端数据链通过；另补默认 AppModule 与 OIDC 根模块对 `/gateway-lab` 路由均返回 404 的 E2E 回归候选，待本次新增 E2E 复验。服务启动来源及独立 Ctrl+C/子进程退出、端口释放证据仍待确认。
- A8-04 React/Vue 真实浏览器 TCP 故障恢复：通过；人工 SVG/Tag 视觉验收未单独提供记录。
- A8-05 Windows Ctrl+C、子进程退出确认和 4181/4182/4183 端口释放：待维护者实际核验。POSIX 暂停用例按平台跳过保留。
- A8-06 真实 PostgreSQL、真实 IdP/OIDC 网络、现场机器身份/工业只读及发布安全专项：未执行；ready 中离线/Mock 安全测试不替代真实服务证据。
- A8-07 11 个关键正式发布/根模块/Runtime/锁文件与 main 的 Git Blob 仍一致；发布与内部回滚固定拒绝，PR 保持 Draft。生产准入不因本机模拟通过而放宽。

本次新增默认根模块和 OIDC 根模块的网关实验路由隔离 E2E 测试定义尚未运行；在更新后的 PR HEAD 上执行 `pnpm run test:e2e:server`、`vp check` 和 `pnpm run docs:check` 复验后，才能关闭该项。A8 尚未整体完成。

### 2026-12-02 · V0.4 A8 最新 HEAD 增量复验与端口释放检查（b612c47b）

维护者 Windows 在 `b612c47b3c5b0614169c46e5ac4eb1a35e1ca46b` 执行增量复验：

- `vp check`：619 个文件格式正确，452 个受检文件零警告、零 Lint 错误、零 TypeScript 错误。
- `pnpm run test:e2e:server`：7 个测试文件、73/73 通过。默认 AppModule 与 OIDC 根模块分别验证 GET `/gateway-lab/tags`、HEAD `/gateway-lab/events`、POST `/gateway-lab/tags` 均返回 404。
- `pnpm run docs:check`：102 个 Markdown 文件通过，退出码 0。该结果对应本次文档提交之前的 b612c47b；文档再次更新后须重跑。
- `Get-NetTCPConnection -State Listen -LocalPort 4181, 4182, 4183` 无输出，确认检查时三个实验端口均无监听。终端 Ctrl+C/网关子进程最终退出码未单独留档，因此只确认端口释放，不推断完整进程树退出。

完整 `pnpm run ready`、单测 999/999、网关原生 65 通过/2 个 Windows 平台跳过/0 失败及 React/Vue/Server 构建仍引用 `8d0d6969` 基线；未在 b612c47b 重跑完整 ready。

A8 状态：A8-01 完整 ready 基线及最新增量检查通过；A8-02 最新服务端 E2E 73/73，单测与网关统计保留原基线及两项平台跳过；A8-03 根模块隔离 E2E 通过但进程退出码未留档；A8-04 React/Vue 自动浏览器专项通过，人工视觉检查未单独记录；A8-05 端口释放通过但进程退出码未留档；A8-06 真实 PostgreSQL、IdP/OIDC HTTPS 和工业现场专项未执行；A8-07 main 与候选分支比较为 15 ahead/0 behind，11 个关键正式路径未进入 PR 变更，固定发布/回滚拒绝保持。本次文档提交后的 docs:check 待复验。

本机模拟闭环不构成真实设备认证、生产发布或现场安全准入。PR #263 保持 Draft、指派 `adui-dev`；不合并、不发布、不连接真实设备、不执行数据库迁移或业务写入。

### 2026-12-02 · V0.4 A8 最终收口评审（本机模拟闭环范围）

**评审 HEAD：** `3860b383fa15bd0ea678f60bc0e22522b38d537b`。本节结论依据维护者 Windows 实际日志、既有提交绑定的测试结果及当前 PR 差异；不将不同提交的结果合并成同一 HEAD 的完整 ready。

#### 1. 已取得的本机模拟闭环证据

- `8d0d6969`：完整 `pnpm run ready` 退出码 0；Vite+ 619 个文件格式正确、452 个受检文件零警告/Lint/TypeScript 错误；单测 999/999；网关原生 65 通过、2 个 Windows 平台跳过、0 失败；服务端 E2E 71/71；文档 102 份；React/Vue/Server 构建通过。
- `8d0d6969`：`pnpm run test:gateway:browser` 退出码 0。React/Vue 逐端真实 SSE、TCP 下行静默、Tag STALE、采样时间保护、完整快照恢复及页面卸载释放通过。
- `b612c47b3c5b0614169c46e5ac4eb1a35e1ca46b`：增量 `vp check` 619/452 零警告错误；`pnpm run test:e2e:server` 7 文件、73/73 通过。默认 AppModule 与 OIDC 根模块下 GET `/gateway-lab/tags`、HEAD `/gateway-lab/events`、POST `/gateway-lab/tags` 均返回 404。
- `b612c47b`：Windows 对 4181、4182、4183 的 LISTEN 检查无输出，确认三个实验端口均已释放；没有单独留存终端 Ctrl+C 或网关子进程最终退出码。
- `3860b383`：维护者随后在该 HEAD 实际执行 `pnpm run docs:check`，102 个 Markdown 文件通过，退出码 0。当前 HEAD 相对 `b612c47b` 仅为五份文档变更。

#### 2. A8 门禁结论

| 门禁                             | 最终结论                     | 证据边界                                                                                                                                                                  |
| -------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A8-01 完整质量链                 | 通过（分提交证据）           | 完整 ready 绑定 `8d0d6969`；`b612c47b` 的 vp check/E2E 增量复验通过；`3860b383` 的 docs:check 通过。未在最新 HEAD 重跑完整 ready。                                        |
| A8-02 自动化回归                 | 通过（保留平台跳过）         | 单测 999/999、网关 65 通过/2 跳过/0 失败绑定 `8d0d6969`；最新代码 HEAD 服务端 E2E 73/73。                                                                                 |
| A8-03 NestJS 实验隔离与生命周期  | 部分通过                     | 默认/OIDC 根模块的路由隔离 E2E 通过，独立服务在浏览器专项期间实际可用；独立停止和子进程最终退出码未留档。                                                                 |
| A8-04 React/Vue 真实浏览器联调   | 自动专项通过                 | SSE、TCP 静默、STALE、采样时间保护、快照恢复和卸载释放通过；人工 SVG/Tag 视觉验收未单独留档。                                                                             |
| A8-05 Windows 进程停止与资源回收 | 部分通过                     | 4181/4182/4183 均无 LISTEN 记录；Ctrl+C 和网关子进程最终退出码未留档，不推断完整进程树退出。                                                                              |
| A8-06 真实服务及工业安全专项     | 未执行                       | 真实 PostgreSQL、IdP/OIDC HTTPS、跨租户追加拒绝、机器身份、真实工业协议只读和现场安全专项未取得本轮证据。                                                                 |
| A8-07 正式安全边界与文档一致性   | 本机范围通过，生产准入未通过 | 11 个关键正式安全路径未进入本 PR 变更；发布/内部回滚新状态切换继续固定拒绝；当前 HEAD docs:check 102 份通过。GitHub 未提供本提交对应的 Actions workflow run/status 记录。 |

#### 3. 最终评审结论

**本机模拟采集功能闭环的核心验收通过，按已取得证据完成阶段性验收。A8 全部子门禁不宣告全部通过，也不将本机模拟阶段标记为生产准入完成。**

保留以下明确遗留：A8-03/A8-05 的进程最终退出码证据不完整；A8-06 的真实服务、真实身份和工业现场专项未执行；A8-04 的人工视觉验收没有独立记录。上述项目应作为后续独立工作项，不通过降低断言或伪造证据关闭。

#### 4. 后续安全边界

本机实验只使用固定 SIMULATION 数据和本机回环入口。真实机器身份、租户/工程/Tag 授权映射、跨重启防重放、真实设备协议只读、网络隔离、真实数据库与 IdP、审计及现场审批仍须分别取得证据。正式发布和内部回滚新状态切换继续固定拒绝；不连接 PLC/DCS、不开放设备写入、不执行未经授权的数据库迁移或业务写入。

PR #263 保持 Draft，Assignee 为 `adui-dev`。未经 ADui 明确授权，不合并、不发布、不部署。

### 2026-12-02 · c935e24d Windows 格式检查及下一阶段设计准备

维护者在 Windows `c935e24d` 执行 `vp check --fix`，输出格式整理完成；452 个受检文件零警告、零 Lint 错误、零 TypeScript 错误。随后正常提交并推送 `c935e24d`，GitHub 差异仅涉及 `docs/GATEWAY_RELEASE_ADMISSION_REVIEW.md` 与 `docs/VALIDATION.md` 两份文档的 Markdown 表格排版和多余空行删除，没有代码、测试、配置、依赖或锁文件变更。

`pnpm run docs:check` 的 102 份通过结果对应格式整理前的 `33012666`，**不能绑定到 `c935e24d` 或本次新文档 HEAD**；本次新增 ADR/架构文档后，须在新分支最新 HEAD 重新执行 docs:check。`vp check --fix` 是本次格式/Lint/类型实测，不代表完整 ready、测试、生产运行或工业安全验收。

下一阶段文档提案见 [ADR-0075](adr/0075-gateway-machine-identity-and-trusted-uplink.md)。本批仅定义机器身份、登记、授权映射、mTLS 候选上行、持久化会话 fencing/防重放及 OPC UA/Modbus TCP/MQTT 只读准入边界；没有实现真实认证、协议驱动、数据库 Schema 或生产网络。设备型号、部署平台、PKI/证书责任、网络拓扑和第一种 PoC 协议未确认前，不建立真实设备连接。

### 2026-12-02 · PR #264 ADR-0075 设计分支 Windows 验收

**验收 HEAD：** `842501d52f7d2eafe67478a1547425d6cbcaa8c2`（分支 `docs/gateway-trust-design`，PR #264）。

维护者 Windows 实际执行记录：

1. 首次 `vp check` 发现 `docs/ARCHITECTURE.md` 与 `docs/adr/0075-gateway-machine-identity-and-trusted-uplink.md` 格式不符合仓库规范，退出码非零；该次失败未记为通过。
2. 执行 `vp check --fix`，随后提交 `842501d5`，只修改上述两份文档，35 insertions / 35 deletions。
3. 在最新提交上重新执行 `vp check`：620 个文件格式正确，452 个受检文件零警告、零 Lint 错误、零 TypeScript 错误。
4. 在同一提交上执行 `pnpm run docs:check`：103 个 Markdown 文件通过，退出码 0。

本次只验证格式、Lint、TypeScript 与静态文档规则；没有运行完整 `pnpm run ready`、单元测试、E2E、真实 NestJS/数据库或工业现场专项。PR #264 仍为 Draft，Assignee `adui-dev`，base 为 `feat/v0.4-trusted-acquisition`；PR #263 仍为 Draft、未合并。重复执行 `git switch --track` 因本地分支已存在而提示失败，不影响实际检查结果。

**验收结论：** ADR-0075 设计文档分支的格式与静态文档检查通过；不代表 Proposed 设计已 Accepted，不代表生产机器身份、mTLS、协议只读或生产准入已实现/通过。

**下一阶段阻塞：** A9-01/A9-02 需要确认设备品牌、型号、固件、可用协议、Gateway OS、PKI/CA 所有者、网络拓扑和隔离 PoC 条件。未取得这些输入前，不新增生产身份 Schema/API，不创建证书/密钥，不安装真实协议驱动，不连接 PLC/DCS，不开放设备写入。

### 2026-12-02 · A9 Docker 协议模拟实验设计（未实施）

本节记录最初的阶段输入：无真实设备，第一批先使用模拟器；Gateway 环境 Docker；当时协议尚未确定。后续维护者已选择 OPC UA 为首个协议，并新增 ADR-0077 多协议适配架构；当前最新决策以本文件后续“A9 OPC UA 首协议决策与模拟器源码安全审查”记录为准。

本次仅新增文档设计，未创建 Docker Compose、Dockerfile、协议模拟器镜像/容器/网络、协议依赖、驱动代码、测试证书或生产密钥；未执行 Docker 构建、容器启动、网络隔离或协议读写测试。因此本记录不是 Docker 环境验收或协议 PoC 通过。

当时的通用设计要求：模拟器与 Gateway 分离；专用网络默认 internal、无宿主机端口发布和公网/生产网访问；无 Docker socket、业务 .env、生产凭据或宿主敏感目录挂载；运行容器以非 root、只读根文件系统、最小 capabilities、no-new-privileges 和资源限制为目标。该阶段曾列出 OPC UA、Modbus TCP、MQTT 三个候选；当前已选择 OPC UA，具体 SDK 仍待依赖与锁文件审查。

该历史阶段的下一步计划已由后续 OPC UA 选择决策更新。当前待办是核对 node-opcua Server/Client 2.189.0 的实际发布包、依赖树与许可证，完成 Windows Catalog/锁文件更新后，再实施 Compose 实验骨架和只读协议回归。真实 PLC/DCS、生产 PKI、mTLS 和设备写入均不在本阶段范围。

### 2026-12-02 · A9 协议模拟器公开资料初筛（未安装）

初筛了 umati Sample-Server（OPC UA）、PY Modbus Test Suite、Eclipse Mosquitto 官方 Docker Image 和 Cowpoke 多协议模拟器的公开项目说明。资料显示：umati Sample-Server 提供 Docker 镜像、MPL-2.0，客户端只读且写请求被忽略，但模拟值不保证工艺相关；PY Modbus Test Suite 提供 Docker Compose 与故障注入，许可证/镜像来源待核验；Mosquitto 官方镜像由 Eclipse Foundation 维护，支持 MQTT 5.0/3.1.1/3.1，EPL/EDL，但需另配模拟发布端；Cowpoke 提供多协议模拟但采用 AGPL-3.0，且具有写能力，需额外评估许可证与禁写边界。公开来源链接和详细限制见 [ADR-0076](adr/0076-docker-protocol-simulator-lab.md)。

本轮仅浏览公开资料，未下载源码、拉取镜像、启动容器、安装依赖或连接任何设备；不构成许可证法律意见、镜像安全审计或协议只读验证。首个协议仍由维护者决定。

### 2026-12-02 · A9 OPC UA 首协议决策与模拟器源码安全审查（未实施）

维护者已选择 OPC UA 作为首个协议，长期目标为多协议网关。新增 ADR-0077 设计协议适配器与共享运行器分层；更新 ADR-0076 选择项目自有 NodeOPCUA 确定性只读模拟 Server 作为主测试夹具候选，SDK 候选版本 `node-opcua-server@2.189.0` 与 `node-opcua-client@2.189.0`，上游清单声明 MIT、Node.js >=22.13.0。当前仓库 Node 24.18.0 满足其最低 Node 要求；依赖尚未安装，未核验 npm registry 实际发布包、完整依赖树或锁文件。

对 umati Sample-Server 上游源码的只读审查发现：README 声明客户端写请求被忽略，但源码调用 `UA_CertificateVerification_AcceptAll`、启用 SecurityPolicy None、默认匿名 AccessControl；证书加载失败后尝试生成证书，生成/存储失败则回退默认配置；已检查的部分 NodeSet Variable `AccessLevel=3`。因此不把该项目作为只读安全或证书认证测试依据，只考虑在严格隔离网络中进行独立 open62541 Browse/Read 互操作烟测，且需固定镜像 digest 并复核运行配置。

本轮仅审查公开源码与文档、更新设计文档；未安装 SDK、未改 Catalog/Manifest/锁文件、未创建 Docker 资源/证书、未执行协议通信或写入负向测试。不能声称 OPC UA 驱动或 Docker 实验已实现/通过。

### 2026-12-02 · A9-01 设计合并及 A9-02 节点夹具局部实测

- 维护者 Windows 在 `c20cc764c32136076e179871c2c1e916058befbf` 执行 `vp check`：622 文件格式正确，452 文件零警告、Lint/类型错误；`pnpm run docs:check`：105 份 Markdown 通过。GitHub 远端 HEAD 已核对。PR #266 Squash 合入 `docs/gateway-trust-design` 的 `c4febc90df77277598ad24c0b51ee48bfdc4e375`；未直接合入 main，不宣称生产准入。
- 协作环境 Node.js 22.16.0 执行两份新 MJS 文件的 `node --check` 和 `node --test apps/opcua-simulator/test/fixture.cases.mjs`，7/7 通过、0 失败/跳过、退出码 0。源文件 Git Blob `a0465f725e1f16a9e26d0c8d061f3e10bed0a198`、测试 Blob `6cc5218bee141bb013d8c87f1ce16f824fd6a1f1` 与实测文件一致。覆盖固定节点、正常/不确定/坏质量恢复、重复读取、源时间严格校验、步骤边界及冻结元数据。不是 SDK、真实 OPC UA 读取或服务端写入拒绝实测。
- npm 公共索引核对 Server/Client 2.189.0 均已发布且声明 MIT；上游固定清单 Node >=22.13.0。协作容器直接 npm view 因 registry.npmjs.org DNS 失败，未取得真实 dist.integrity/完整解析依赖树或安装证据，Docker、pnpm、Vite+ 不可用。新增精确 Catalog/Manifest 候选，未修改 pnpm-lock.yaml；冻结安装须等待真实锁文件生成并审查新增依赖/许可证/漏洞。不能手工编造锁条目或放宽供应链门禁。
- 根 `test:opcua:fixture` 纳入 ready；本轮未执行全仓 ready、正式 Windows 检查或真实协议/容器专项。A8 与生产安全验收范围不变。

### 2026-12-02 · A9-02 真实锁定与协议候选

- 维护者 Windows：pnpm 12.23.0 的 `pnpm install --lockfile-only --ignore-scripts` 对 14 个工作区生成真实锁文件，供应链 755/755 通过；`pnpm audit --prod` 未发现已知漏洞。后续 `pnpm run test:opcua:fixture` 自动完成依赖安装、Core build 和 7/7 原生测试（0 失败/跳过），`vp check --fix` 454 个受检文件零警告/Lint/TypeScript 错误；提交 `6d4833f8` 已推送。远端锁文件具有 Server/Client 2.189.0 的真实完整性字段；两项弃用为 yuku-core@0.19.0/yuku-parser@0.19.0。未单独完成全部传递许可证审计或重新执行完整 ready。
- 新增本机协议候选：`src/server.mjs` Blob `731cc7b322be00952ae44120debc2365328b6b29`、`test/server-process.mjs` Blob `af8dd8bcca21fd6bf594200b34f6d3088e2a178b`、`test/protocol.cases.mjs` Blob `60204bac7a17f5b9e21588c34b445c55cf86a07d`。以上三份源码实际在 Node.js 22.16.0 执行 node --check 通过，Git Blob 与本地文件一致；原有夹具局部回归 7/7。真实协议专项尝试因 ERR_MODULE_NOT_FOUND（协作环境未安装 node-opcua-client）失败；直接 npm Registry DNS 失败，未执行任何真实 OPC UA Read/Write、子进程运行或权限验收。Vite+、中文文案、文档检查和正式 Windows 协议专项仍待执行。
- 新增 `pnpm run test:opcua:protocol` 独立入口；无 SDK 伪造、无跳过测试冒充成功。固定本机回环 14840、None/匿名、私有 IPC 及临时 PKI 目录不代表生产安全；仅断言四自定义变量只读，标准地址空间、证书信任、SDK 缺失源时间行为、Docker 隔离、真实 Gateway 驱动及生产门禁均未完成验收。

### 2026-12-03 · A9-02b OPC UA 回环专项 Windows 实测

维护者在 `49b38ae3` 上执行：

- `pnpm run test:opcua:protocol`：1/1 通过，0 失败、0 跳过。真实 OPC UA Server/Client TCP 会话、固定 Namespace、四节点 Read、AccessLevel/UserAccessLevel 八项只读属性、四次 Write 返回拒绝、写后数据不变、未知 NodeId、六步质量循环和模拟器子进程正常退出均通过。
- `vp check --fix`：格式化完成；457 个受检文件零警告、Lint 错误和类型错误。
- `pnpm run messages:check`：484 个自有代码/配置文件通过。
- `pnpm run docs:check`：105 份 Markdown 通过。

实际运行曾输出四条 NodeOPCUA W30，原因是模拟 getter 未设置 `minimumSamplingInterval`；后续 Server 候选已显式设置 1000ms，需复验警告消失。

A9-03 候选新增固定端点/NodeId 只读 Gateway Adapter、共享采集会话实验 Runner；Docker 实验候选使用独立 internal Compose、无宿主端口/卷/秘密挂载、非 root/只读文件系统和固定基础镜像摘要。新增 `apps/gateway/package.json` 后须重新生成 pnpm 锁文件；当前未执行新代码 Vite+、Driver 专项或 Docker。PR #267 保持 Draft，未合并。

### 2026-12-03 · A9-03 OPC UA Driver / Docker 候选（待维护者增量验收）

- 已有维护者证据（49b38ae3）：本机真实 OPC UA Server/Client 1/1；四节点 Read、CurrentRead 属性、四次 Write 拒绝、写后数据不变、未知 NodeId、质量循环和进程退出通过。Vite+ 457 个受检文件零警告/Lint/类型错误；messages:check 484 文件、docs:check 105 Markdown 通过。
- 新增 Gateway 只读端口与 OPC UA Adapter 候选：固定 local/docker 端点、固定 Namespace/NodeId/Tag 白名单、CurrentRead 权限核验、StatusCode/Variant/源时间映射、Session/Client 关闭；Docker Runner 通过共享 GatewayAcquisitionSession 校验三批 SIMULATION 快照/增量，不连接平台。此批代码尚未由维护者 Windows 编译或运行，不能记为协议驱动通过。
- 新增 apps/gateway 工作区清单直接依赖 node-opcua-client；pnpm-lock.yaml 尚无该 importer，冻结安装会失败，必须先 lockfile-only 解析、检查仅预期 Gateway importer/链接差异，再冻结安装及 deps:check。
- Docker Server 修复为仅当 OPCUA_LAB_TRANSPORT=docker 时绑定容器内部 0.0.0.0/4840 并通告服务名 opcua-simulator；本机仍绑定 127.0.0.1:14840。显式设置 MinimumSamplingInterval=1000ms，处理此前 W30 警告。Docker Compose/脚本使用固定镜像摘要、internal 网络、无宿主端口/卷/秘密、非 root/只读文件系统/最小权限；脚本拒绝远程 Docker Context，成功后只清理本实验项目的容器和网络，失败保留现场。当前尚未执行 Docker Engine/Compose 构建/运行、容器协议测试、镜像 ID/Engine 版本记录；也未执行新 Driver 的 Windows TypeScript/协议专项。

### 2026-12-03 · PR #267 A9-03 Gateway 类型检查阻塞定位与最小修正

**Windows 验收输入：** 维护者将 feat/a9-opcua-simulator 快进至 66701e5a00b85917d7aaa2a3dccb6340146a943c 后执行 vp check --fix，463 个受检文件报告 9 个 TypeScript 错误、2 条类型感知 Lint 警告。两个直接模块解析错误分别为 node-opcua-client 和 packages/core/src/gateway-acquisition.ts；其余隐式 any 与冗余类型告警不能在模块缺失时单独定性。

**已核实与本次修正：**

- apps/gateway/package.json 声明了 node-opcua-client: catalog:，但该远端 HEAD 的 pnpm-lock.yaml importer 列表缺少 apps/gateway。同版本客户端已由 OPC UA Simulator workspace 使用，不代表 Gateway importer 已生成。
- opcua-driver.ts 位于 apps/gateway/src/drivers/opcua，原 Core 相对路径少回退一级。本次仅修正为 ../../../../../packages/core/src/gateway-acquisition.ts。
- 固定上游 NodeOPCUA 2.189.0 的客户端入口导出 ClientSession、DataValue 和 OPCUAClient，当前没有证据要求改写这些类型或降低 TypeScript 严格性。

**尚待 Windows 实测的顺序：**

1. 在本次修正提交及新增 Gateway Manifest 均已拉取的最新工作树运行 pnpm install --lockfile-only --ignore-scripts，检查锁文件仅包含预期的 Gateway importer/依赖链接变化及必要的锁文件解析结果。
2. 执行 pnpm install --frozen-lockfile、pnpm run deps:check、pnpm run typecheck:gateway。
3. 类型检查通过后再运行 pnpm run test:opcua:protocol、node --test scripts/docker-opcua-lab.cases.mjs、不带 --fix 的 vp check、pnpm run messages:check 和 pnpm run docs:check。
4. 上述代码门禁通过后，另行执行 pnpm run docker:opcua:lab；容器构建/互通结果独立记录，不从本机 OPC UA 1/1 推导。

**验证边界：** 本次协作环境没有 GitHub/npm DNS，也没有仓库固定 pnpm 12.23.0/Vite+，因此只完成源码/锁文件结构核对与最小路径修正，未运行 Gateway TypeScript、Vite+、NodeOPCUA Driver 或 Docker。当前仍不宣称 A9-03 代码验收或 Docker 验收通过。PR #267 保持 Draft、Assignee adui-dev；不合并、不接入 NestJS/数据库/生产可信上行、不连接真实 PLC/DCS、不开放设备写入。

### 2026-12-03 · PR #267 A9-03 Gateway 类型与 Docker 契约增量验收

**维护者 Windows 已执行（修复前后提交需区分）：**

- `pnpm install --lockfile-only --ignore-scripts`：pnpm 12.23.0，15 个 workspace，供应链策略 888/888 通过。
- `pnpm install --frozen-lockfile`：通过。
- `pnpm run deps:check`：15 个清单、56 项 Catalog 依赖通过。
- `pnpm run typecheck:gateway`：通过。
- `pnpm run test:opcua:protocol`：真实 OPC UA Server/Client 专项 1/1 通过，零失败/跳过。
- `node --test scripts/docker-opcua-lab.cases.mjs`：修复前 4/6；两项失败为静态断言与当前 runner argv 数组及 Dockerfile 两阶段构建不一致。该命令以非零退出，PowerShell 脚本块立即停止，因此同一命令块中的 `vp check`、`messages:check`、`docs:check` 未执行。

**本批修正：**

- OPC UA Server 传输模式改为固定 `local` / `docker` 参数；本机入口显式 `local`，Docker 入口显式 `docker`，拒绝未知模式，不再读取 `OPCUA_LAB_TRANSPORT`。Dockerfile 删除该环境变量，避免环境继承改变监听地址。
- 协议真实测试将 `OPCUA_LAB_TRANSPORT=docker` 故意放入隔离子进程环境，验证入口显式 `local` 仍通过 127.0.0.1:14840 连接，并增加未知 profile 拒绝。
- Docker 静态测试改为核对 Runner 实际 argv 数组、固定 build/runtime 两阶段、生产依赖筛选与复制，以及两个入口的显式 profile。原 internal 网络、无端口/卷、非 root、只读根文件系统、最小权限和镜像 digest 断言保持不变。
- ADR-0076 已同步为显式 profile 的最新实现事实；历史环境变量记录只作为旧候选的时间点，不代表当前实现。

**后续 Windows 验收顺序：**

1. `pnpm run test:opcua:protocol`
2. `node --test scripts/docker-opcua-lab.cases.mjs`
3. `vp check`（不带 `--fix`，必须零警告/错误）
4. `pnpm run messages:check`
5. `pnpm run docs:check`
6. 以上通过后再运行 `pnpm run docker:opcua:lab`，记录 Docker Engine/Compose、镜像 ID、容器退出码与资源回收结果。

**锁文件说明：** 本次维护者 Windows 已生成并冻结安装包含 Gateway importer 的本地锁文件，但该 `pnpm-lock.yaml` 尚未由本轮 GitHub 远端提交纳入 PR；需维护者在本地确认 `git diff -- pnpm-lock.yaml` 后与本批代码修正一并提交，不能手工重建或由助手覆盖本地锁文件。

**验证边界：** 本批协作修改尚未由维护者 Windows 复验；本机真实 OPC UA 1/1 是修复前已有证据，不能代替显式 profile 改造后的复验。Docker 实际构建/容器互通、Vite+、中文与文档检查均保持待验收。PR #267 继续 Draft，Assignee `adui-dev`；不合并、不连接真实 PLC/DCS、不开放设备写入或生产上行。

### 2026-12-03 · PR #267 A9-03 代码质量门禁通过与 Docker 预检阻塞

**维护者 Windows 实测（提交 `31bc70a3`）：**

- Gateway importer 存在；`pnpm install --frozen-lockfile` 通过；`deps:check` 为 15 个清单、56 项 Catalog 依赖；`typecheck:gateway` 通过。
- `test:opcua:protocol`：1/1 通过；`scripts/docker-opcua-lab.cases.mjs`：6/6 通过。
- 首次 `vp check` 仅有 16 个文件格式问题，维护者执行 `vp check --fix` 并提交推送 `31bc70a3`；随后重新运行完整增量门禁，Vite+ 637 个文件格式正确、463 个受检文件零警告/Lint/TypeScript 错误，中文文案 492 文件、Markdown 105 份、`git diff --check` 均通过。
- `pnpm run docker:opcua:lab`、`:status`、`:logs` 均返回相同通用错误。随后 `docker ps -a` 成功列出本机现有容器，输出中未显示 `adui-scada-opcua-lab` 实验容器。没有 Docker Engine/Compose 版本、Context endpoint 或 Runner 具体失败阶段证据；不得推断容器已启动或 OPC UA 容器间通信失败。

**本批修正：**

- Docker Runner 不再把 `DOCKER_CONTEXT`/`DOCKER_CONFIG` 一概视为远程覆盖；按 Docker CLI 优先级解析 Context，允许配置目录参与 Context 查询，但仅接受精确的本机 Docker Desktop Linux 命名管道。显式 `DOCKER_HOST` 只接受相同的两个本机命名管道；远程 TCP/SSH 端点仍拒绝。
- Context 查询阶段保留 Context 选择和配置目录，剥离直接 Host/TLS 覆盖；实际操作使用已核验的显式 `--host`，移除连接覆盖环境变量，避免二次覆盖端点。
- 预检与 Compose 各阶段输出固定脱敏诊断，包含失败阶段、退出码和白名单系统错误码，不回显原始 Docker 输出、凭据或配置路径。
- 新增 Context/Host 选择及诊断脱敏测试；不修改 Compose 网络、容器权限、镜像摘要、资源清理范围或 OPC UA 只读逻辑。

**后续 Windows 验收顺序：**

1. `node --test scripts/docker-opcua-lab.cases.mjs`
2. `vp check`（不带 `--fix`，零警告/错误）
3. `pnpm run messages:check`
4. `pnpm run docs:check`
5. `pnpm run docker:opcua:lab:status`：先确认 Context 预检阶段及实验项目状态；若无残留资源，再运行 `pnpm run docker:opcua:lab`。
6. 若 `status` 仍失败，只提供新增的固定阶段诊断；不要清理 `docker ps -a` 中的业务容器，不运行 `down -v`，不删除卷或镜像。

**验证边界：** 本批代码尚未由 Windows 或 Docker Engine 实测。先前的 OPC UA 1/1、Docker 静态 6/6 和 31bc70a3 质量门禁只绑定各自实际提交；本次不宣称 Docker 镜像构建或容器互通通过。PR #267 保持 Draft，Assignee `adui-dev`；不合并、不连接真实 PLC/DCS、不开放设备写入或生产上行。

### 2026-12-03 · PR #267 A9-03 Docker Compose V2/V5 版本兼容修正

**维护者 Windows 实测（HEAD `4ab4caa1`）：**

- Docker Runner Node 专项 10/10；`vp check --fix` 后再次执行普通 `vp check`，637 个文件格式正确、463 个受检文件零警告/Lint/TypeScript 错误；中文文案 492 文件、Markdown 105 份、`git diff --check` 通过。
- `pnpm run docker:opcua:lab:status` 的明确错误为“Docker Compose 版本检查失败：需要 Docker Compose V2”。旧 Runner 的 `docker compose version` 子进程退出检查已通过，随后硬编码的 v2 文本正则拒绝。维护者没有提供原始版本输出，实际安装版本未确认。

**本批修正：**

- Docker 官方 Compose V5 与 V2 使用相同 `docker compose` CLI 和 Compose Specification，功能等价；官方版本命令支持 `--short`。Runner 改为执行 `docker compose version --short`，仅接受 V2/V5 的有效 SemVer 主版本。
- 新增版本测试，覆盖 V2/V5、带/不带 `v`、Desktop 后缀、预发布和构建元数据，并拒绝 V1/V3/V4/V6、缺失及非版本文本。
- 协作容器 Node.js 22.16.0 对最终版本解析表达式执行独立回归 17/17 通过。首版生成正则曾重复转义，已在维护者验收前通过源码回读发现并修正，记录于 E-206。

**后续 Windows 验收：**

1. `node --test scripts/docker-opcua-lab.cases.mjs`（预计 11/11）。
2. `vp check`（零警告/错误）、`pnpm run messages:check`、`pnpm run docs:check`、`git diff --check`。
3. `pnpm run docker:opcua:lab:status`；若预检通过且本实验项目无残留资源，再执行 `pnpm run docker:opcua:lab`。

**验证边界：** 本批修复尚未由维护者 Windows 或真实 Docker Engine 复验；17/17 仅是协作容器的版本解析隔离测试，不代表 Docker 版本查询、Compose 配置、镜像构建或 OPC UA 容器互通通过。不得清理业务容器、卷或网络。PR #267 继续 Draft，Assignee `adui-dev`。

### 2026-12-03 · A9-03 Docker 首轮运行与 18 次采样证据门禁

**维护者 Windows 实测（HEAD `782a2f34`）：** Docker Runner Node 专项 11/11；Vite+ 637 个文件格式正确、463 个受检文件零警告/Lint/TypeScript 错误；中文文案 492 文件、Markdown 105 份、`git diff --check` 通过。Docker Compose 5.8.1、Engine 29.10.1。两个镜像构建、internal 网络/容器启动、模拟器健康、Gateway 真实 OPC UA 连接、退出码 0、实验容器/网络回收成功，未创建持久化卷。

**证据判断：** Gateway 日志实际只有 batchSequence 1/2/3 三批且数据相同；Server 输出 W27，提示固定主机名 `opcua-simulator` 不在证书 SAN。源码调用 `createOpcUaLabGatewayDriver("docker")`，SIMULATION 是实验来源标记，不代表合成驱动。首轮仅证明容器连接和进程回收，不证明 18 次读取、数据帧推进或三种质量覆盖，不能宣告 A9-03 Docker 验收通过。

**本批候选修正：** Docker Server 将固定服务名纳入 `alternateHostname`，初始化后仅检查 Docker endpoint 服务名是否缺失；Gateway 执行 18 次只读 Read、间隔 1100ms，每次四个固定 Tag，共 72 个样本，液位必须覆盖 GOOD/UNCERTAIN/BAD。Gateway 在成功关闭 Session/Client 后输出 PASS 汇总。Docker Runner 在清理前读取 Gateway 日志，核对唯一会话、连续序列、Tag/类型/质量、GOOD/UNCERTAIN 源时间递增、BAD/null 和汇总；失败保留现场，只有证据通过才清理实验容器/网络。

新增 5 项 Node 回归，预期总数 16/16，尚未执行。下一轮 Windows：先运行 `node --test scripts/docker-opcua-lab.cases.mjs`、`pnpm run test:opcua:protocol`、`pnpm run typecheck:gateway`、`vp check`、`pnpm run messages:check`、`pnpm run docs:check`、`git diff --check`；再检查 `docker:opcua:lab:status`，仅在预检通过且无实验残留时运行 `docker:opcua:lab`。核对 18 批/72 样本/三种质量/源时间递增/SAN 无 W27/正常关闭/资源回收/镜像 ID。SecurityPolicy None/匿名不变；SAN 覆盖不等于证书链信任。PR #267 保持 Draft、Assignee `adui-dev`，不连接真实设备、不开放写入或生产上行。

### 2026-12-03 · A9-03 E-209 质量缺口回归与排序警告修正

**维护者 Windows 实测（HEAD `bd87393b`）：** `vp check --fix` 完成格式化但仍有两条 `typescript(require-array-sort-compare)` 警告；Docker Runner Node 测试 15/16，唯一失败为质量缺口测试预期质量覆盖错误、实际得到汇总不一致错误。测试循环每六批包含一次 UNCERTAIN，18 批共有三处；旧测试只修改索引 2，索引 8、14 仍保留 UNCERTAIN。命令链在首项失败后短路，协议、类型、正式 Vite+、中文、文档和 Git 检查均未运行；未执行 Docker。

**本批修正：** 负向测试遍历 18 批并断言完整替换三处 UNCERTAIN；另验证仅替换一处时仍保留质量覆盖、汇总非字符串元素被拒绝。Runner 的字段键及质量集合排序统一使用显式 UTF-16 码元比较器，先验证汇总数组元素均为字符串；Gateway PASS 汇总也使用同一排序规则。修复不放宽采样、质量、源时间或清理门禁。

**待 Windows 复验：** `node --test scripts/docker-opcua-lab.cases.mjs`（仍为 16 项）、`pnpm run test:opcua:protocol`、`pnpm run typecheck:gateway`、`vp check`（零警告/错误）、`pnpm run messages:check`、`pnpm run docs:check`、`git diff --check`。以上通过且 Docker 状态预检无本实验残留后，才执行真实 Docker OPC UA 实验。PR #267 保持 Draft、Assignee `adui-dev`；本轮没有运行或清理 Docker 资源。

### 2026-12-03 · A9-03 Windows Docker OPC UA 最终验收

**代码质量与协议专项（维护者 Windows，PR #267 HEAD `4f23b0ea05eae1766be9b7a02cbf34b67b5974dd`）：**

| 验收项                                      | 实测结果                                 |
| ------------------------------------------- | ---------------------------------------- |
| Docker Runner Node 测试                     | 16/16 通过                               |
| OPC UA Server/Client + Gateway 真实协议专项 | 1/1 通过                                 |
| Gateway TypeScript                          | `tsc -p apps/gateway/tsconfig.json` 通过 |
| Vite+ 格式                                  | 637 个文件全部正确                       |
| Vite+ Lint / TypeScript                     | 463 个受检文件，零警告、零错误           |
| 中文文案                                    | 492 个自有代码/配置文件通过              |
| Markdown                                    | 105 份通过                               |
| `git diff --check`                          | 通过                                     |

维护者先执行 `vp check --fix`，随后正式 `vp check` 无警告/错误。提交 `4f23b0ea` 仅格式化/修复三个既有代码与测试文件（Gateway 实验入口、Docker Runner 测试、Docker Runner）；没有更改依赖或锁文件。

**Docker 实际运行（非生产隔离实验）：**

- Docker Engine：29.10.1；Docker Compose：5.8.1。
- `docker:opcua:lab:status` 在运行前显示无实验容器/服务残留。
- Simulator 与 Gateway 两镜像均构建成功；独立 internal 网络和两个容器创建成功，Simulator 健康检查通过。
- Gateway 通过固定 Docker profile 连接 `opcua-simulator:4840`，真实执行 18 次 OPC UA 只读 Read；每次读取四个固定 Tag，共 72 个样本。
- 液位 Tag 实际覆盖 GOOD、UNCERTAIN、BAD；未知节点保持 BAD/null；BAD 液位样本值和 SourceTimestamp 均为 null；GOOD/UNCERTAIN SourceTimestamp 严格递增。最终汇总为 `status=PASS`、`readCount=18`、`sampleCount=72`、`levelQualities=["BAD","GOOD","UNCERTAIN"]`。
- Gateway 与 Simulator 均以退出码 0 正常退出；Runner 在核验日志证据后移除两个容器和 internal 网络，保留两个镜像，不创建持久化卷。
- Docker profile SAN 启动检查通过；采集日志未出现先前的 W27 服务名 SAN 警告。

**镜像摘要：**

- Simulator：`sha256:ba76d6449070686cc49ce6c040d5ab084b4c158bcbae3cf181d3e99bdff67f7f`
- Gateway：`sha256:10eee737411ffd5f2fb2e7447eca6f6c1ad1c47609eb8eb0499eab5a40e34cc7`

**结论与边界：** A9-03 本机非生产 OPC UA Docker 端到端实验按证据通过；PR #267 仍保持 Draft，未合并。SecurityPolicy None/匿名仅用于 internal 隔离模拟网络；SAN 覆盖不等于证书链信任或客户端身份认证。未连接真实 PLC/DCS，未开放设备写入、生产机器身份、mTLS 上行、NestJS/数据库接入或现场控制。ADR-0076/0077 保持 Proposed；A9-04 通用运行器与 Modbus TCP/MQTT 后续单独开发验收。

## 2026-12-03 · A9-04 通用运行器候选验证（待 Windows 执行）

本轮新增运行器和适配器测试，当前仅记录待执行门禁，不代表验证通过：

1. pnpm run test:gateway：包含原 A8 合成/调度、A9-04 Runner、Host、Registry，以及既有接收器和 Runtime 回归。
2. pnpm run typecheck:gateway：检查 Gateway 全部 TypeScript 源码。
3. pnpm run test:opcua:protocol：回归真实 OPC UA Server / Client 与固定只读 Driver 专项。
4. node --test scripts/docker-opcua-lab.cases.mjs：验证 Docker Runner 证据门禁及新的 Host / Registry 静态装配断言。
5. pnpm run messages:check、vp check、pnpm run docs:check、git diff --check：执行中文文案、格式/Lint/类型、文档和差异门禁。
6. pnpm run docker:opcua:lab：在 Windows Docker internal 网络中复验新的 Host → Runner → OPC UA Adapter 路径，必须继续得到 18 批、72 样本、三种液位质量、两个容器退出码 0 和实验容器/网络回收证据。

上述命令尚未在维护者 Windows 环境执行。未取得日志前不得宣称 A9-04 通过；Docker 实验仍仅为项目自有模拟器上的非生产协议验证。

### 2026-12-03 · A9-04 Windows 首轮功能与 Docker 实测（零警告门禁待修）

维护者 Windows 日志中的推送记录将 feat/a9-multiprotocol-runner 从 e6d33c1f 更新至 a4282d84；日志未单独打印 git rev-parse HEAD，因此这里只记录日志顺序关联，不将其写成显式本机 HEAD 证明。

- pnpm run test:gateway：82 项，80 通过、0 失败、2 跳过。跳过项包括 Windows 信号退出专项及一项既有周期 freshness 专项。
- pnpm run typecheck:gateway：通过。
- pnpm run test:opcua:protocol：1/1 通过。
- node --test scripts/docker-opcua-lab.cases.mjs：16/16 通过。
- pnpm run messages:check：498 个自有文件通过。
- pnpm run docs:check：105 份 Markdown 通过。
- git diff --check origin/feat/a9-opcua-simulator...HEAD：通过。
- vp check：643 个文件格式正确，469 个受检文件 0 错误，但仍有 1 条 unicorn(no-new-array) 警告，位置为 apps/gateway/src/acquisition-host.ts 的结果数组预分配。vp check --fix 已修复三个文件的格式，但没有消除该警告，不能记录为零警告通过。
- pnpm run docker:opcua:lab：Docker Engine 29.10.1 / Compose 5.8.1，两个镜像构建成功；真实 internal 网络内完成 18 次 OPC UA 只读读取、72 个 Tag 样本，液位质量覆盖 GOOD/UNCERTAIN/BAD，BAD/null 与源时间规则通过，最终 PASS 汇总一致；Gateway 和 Simulator 均以退出码 0 结束，两个容器及 internal 网络均清理，保留镜像、无持久化卷。

本轮已确认 Docker 真实协议运行路径和 A9-04 功能专项通过，但由于 Vite+ 尚有一条警告，不能宣告零警告质量门禁或 A9-04 整体验收完成。随后修复 no-new-array 的提交必须重新执行 Gateway 测试、类型检查、正式 vp check、文档及差异门禁；本节 Docker 实测仍明确绑定上述历史日志，不冒充新提交的 Docker 复验。

### 2026-12-03 · A9-04 最新 HEAD Windows 质量门禁复验

维护者执行 git pull --ff-only，从 a4282d84 快进至 5909d499，随后 vp check --fix 完成格式检查且报告 469 个受检文件零警告/Lint/类型错误；格式化未产生工作区差异，git add . 后提交提示无文件可提交，工作区保持干净。

最新工作区实际执行结果：

- pnpm run test:gateway：82 项，80 通过、0 失败、2 跳过。跳过项为 Windows 信号退出专项与周期 freshness 专项。
- pnpm run typecheck:gateway：通过。
- vp check：643 个文件格式正确；469 个受检文件零警告、Lint 和类型错误。
- pnpm run docs:check：105 份 Markdown 通过。
- git diff --check origin/feat/a9-opcua-simulator...HEAD：通过。

E-210 的 unicorn(no-new-array) 警告在 5909d499 最新工作区复验关闭。此轮没有重新执行 Docker OPC UA 实验；18 次读取/72 样本的真实 Docker 证据仍来自此前 A9-04 Windows 运行记录，且本次提交只调整结果数组初始化及测试断言。不得将其描述为 5909d499 上再次运行 Docker。PR #268 保持 Draft，未合并。

### 2026-12-03 · A9-05 Modbus TCP 候选实现（待 Windows 验收）

PR #269 分支已新增 Modbus TCP 固定 Driver、独立 ServerTCP 模拟器、FC01–FC04 读取、FC05/06/15/16/22/23 写入拒绝、非法地址、错误 Unit ID、质量码与取消用例；Gateway Registry 和 Host 异常隔离也已扩展。Docker internal 双容器 Compose、固定镜像和证据 Runner 已加入候选。

当前 pnpm-lock.yaml 已有 modbus-serial@8.0.25 的两个 importer，但仍含 optional serialport@13 依赖图。根 workspace 已新增 optional override，必须由维护者使用 pnpm 12.23.0 重新生成锁文件，再执行 frozen install 与 deps:check。Windows Gateway、真实本机 TCP、Vite+、中文/文档及 Docker internal 运行尚无本轮执行日志，不得记为通过。

目标验收命令见 [HARNESS](HARNESS.md) 的 A9-05 章节。PR #269 保持 Draft，ADR-0078 保持 Proposed；不接入真实 PLC/DCS、不开放写入或可信上行。

### 2026-12-05 · A9-05 首轮 Windows 验收阻塞（E-211）

2026-12-05 维护者 Windows 已在 73b5dbb4 工作区使用 pnpm 12.23.0 完成正式锁文件生成、冻结安装及供应链检查；依赖目录检查 16 个清单、57 项 Catalog 通过。安装新增 1 个包、移除 19 个包；两项废弃依赖警告暂不处理。本地锁文件差异未提供，尚待审阅并提交，不能据此认定 serialport 依赖图已全部移除。ready 在共享配置检查器的旧 test:gateway 断言处退出 1，git diff --check 通过；后续质量门禁和 Docker 未执行。

首次仅 fetch 时的 526445d3 运行不计入 A9-05 最新候选验收。修复提交 b9cb7b5d 保留 Gateway 九个测试文件严格断言，新增 Modbus fixture/protocol、Docker 测试及 ready 调用门禁。协作容器 Node.js 22.16.0 独立断言片段探针 17/17、语法检查通过，使用 Gateway 完整命令及相关专项脚本子链夹具；另核对实际远端 package.json。未执行全仓 config:check、Vite+ 或 ready，E-211 待维护者 Windows 复验。PR #269 保持 Draft，未合并，ADR-0078 保持 Proposed。

### 2026-12-05 · A9-05 第二轮 Windows 验收（E-211 关闭，E-212 待复验）

维护者从 73b5dbb4 快进到 0a577882。独立及 ready 内 config:check 均通过（11 个 TSConfig 消费端），E-211 旧断言阻塞关闭。依赖目录 16 个清单/57 项 Catalog、环境及 LF、中文 512 个文件、中文检查回归 2/2、Prisma 8 离线生成（未访问数据库）、专项 37/37、CLI 4/4 与 Core Node 构建已通过。

ready 在 vp check 的 11 个格式问题处退出 1。维护者随后执行 vp check --fix，格式化完成，但 481 个受检文件报告两个 TypeScript 错误（TS2709、TS2351）及两条警告（no-redundant-type-constituents、unbound-method），完整质量链未通过。修复候选采用 modbus-serial@8.0.25 的 default 构造器及 InstanceType、类型化原型属性描述符和显式接收者调用，保留原测试及安全边界。协作环境仅执行等价最小 NodeNext/Node 构造探针和原型调用恢复探针，非项目固定工具链验收。未执行真实 Modbus TCP、Docker、完整 ready；本地格式化与正式生成锁文件仍需审阅提交，远端未手工修改锁文件。PR #269 保持 Draft。

### 2026-12-05 · A9-05 第三轮 Windows 验收（E-212 关闭，E-213 待诊断）

维护者从 0a577882 快进至 b04c22ae，vp check --fix 481 个受检文件零警告、Lint、类型错误；随后 pnpm 12.23.0 安装 16 个 workspace，锁文件供应链策略通过，无新增安装包。ready 中依赖目录 16 个清单/57 项 Catalog、共享配置 11 个消费端、环境/LF、中文 512 个文件、中文检查回归 2/2、Prisma 8 离线生成（未访问数据库）、专项 37/37、CLI 4/4、Core 构建均通过。正式 vp check 658 个文件格式正确、481 个受检文件零警告错误；Web、Server、Gateway 类型检查通过，E-212 的格式和类型阻塞关闭。

Vitest 5.1.1 全量 84 个文件：83 通过、1 失败；999 项：998 通过、1 失败。唯一失败为隔离网关 NestJS 模块装配及关闭撤销接收测试，默认 5000ms 超时，用例报告耗时 11244ms，全量 23.91s，ready 退出码 1。后续 Gateway、真实 Modbus TCP、Docker 静态/实际实验、E2E、文档及最终构建未运行。没有阶段计时证明超时根因；不提高超时或跳过测试，先单独复验该用例，再进行完整 ready。

维护者随后将格式化结果及正式生成的 pnpm-lock.yaml 一并提交并推送至 8db99f21，共 10 个文件、63 行新增、263 行删除。锁文件自身新增 1 行、删除 183 行；远端两个 Modbus importer 均解析为 8.0.25，新增 serialport optional override，旧 serialport 和 @serialport 原生依赖图已不存在，仅保留该 override 文字；Modbus 运行时快照仅依赖 debug。提交中没有改动失败测试、NestJS 模块、接收器或根 Vitest 配置。上述全量日志发生于提交前本地工作区，不冒称 8db99f21 或后续文档提交再次执行了 ready。PR #269 保持 Draft，未合并；ADR-0078 保持 Proposed。

### 2026-12-05 · A9-05 第四轮 Windows 验收（E-213 解除，E-214 待复验）

维护者快进至 bc56e960；原超时用例定向 1/1（193ms），全量同一用例 437ms，Vitest 84 文件/999 项全部通过，E-213 验收阻塞解除，具体瞬时超时根因未确定。正式 Vite+ 658 格式文件/481 受检零警告错误、Web/Server/Gateway TypeScript、依赖与共享配置、中文、Prisma 离线专项均通过。报警 Lab 5/5，Gateway 原生测试 87 项（85 通过、0 失败、2 跳过；Modbus Driver 3/3），OPC UA fixture 7/7、真实协议 1/1、Modbus fixture 2/2。

独立 Modbus 协议首项 544.1112ms 报 TCP Connection Timed Out，第二项 2.5561ms 报模拟器启动失败；文件运行 858218ms 后被维护者中断，两项失败、一项取消。没有完成 ready、Docker 静态门禁、真实 Docker 及后续专项。本轮核对固定上游 v8.0.25，确认空 FC08 请求小于解析长度、提前设置事务超时会影响 Socket 超时，以及清理顺序风险；没有逐功能码失败证据或端口占用诊断，不能确认唯一根因。E-214 修复候选仅调整协议测试，保留异常码和读后状态检查，新增 FC43 拒绝、错误 ID 后正确 ID 恢复、异常后端口重用。Node 22.16.0 语法通过，真实回环 Socket 搭配替身客户端的生命周期探针 4/4；不是实际 Modbus 或正式工具链复验。PR #269 保持 Draft；ADR-0078 保持 Proposed。

### 2026-12-05 · A9-05 最终 Windows 验收

维护者 Windows 从 bc56e960 快进至 a08af853，Modbus 真实回环协议独立及 ready 内均 3/3（612.0363ms、634.8103ms），无失败、取消或跳过。Vite+ 658 格式文件、481 受检零警告错误，各端类型检查通过；Vitest 84 文件/999 项、Gateway 85 通过/2 个既有平台跳过、Modbus Driver 3/3、OPC UA fixture 7/7 与真实协议 1/1、Modbus fixture 2/2、Docker 静态 345/345、Server E2E 7 文件/73 项、Markdown 106 份、React/Vue/Server 构建、完整 ready 和 git diff --check 均通过。React 591.62 kB chunk 体积警告保留。

Docker Engine 29.10.1 / Compose 5.8.1 真实 internal 实验：同一会话连续 1–18 批，首批 snapshot、后续 delta，72 个固定 Tag 样本全部 sourceTimestamp=null；液位 GOOD 13、UNCERTAIN 3、BAD 2，BAD/null。PASS 汇总、证据检查及两容器退出码 0 均通过。清理阶段出现 Docker Jobs 扩展管道关闭警告，但两个容器及网络确实移除，前后独立 status 均无容器、网络或卷。模拟器镜像 sha256:144df7a42f554559ce450cae8aeda9d79176ff1ec24672826b90eb7307efd8ea，Gateway 镜像 sha256:63c29ae56f934a99fe4caf200bacab932628226b24d0e13bc21b9da6ff794ec1。

E-214 验收阻塞关闭；原失败的唯一根因仍未证实。经维护者同意，PR #269 已 Squash 合入 feat/a9-multiprotocol-runner 的 8c069b45f8f4d3473ab0723d268fe840bf51129e，文件树与验收 HEAD 完全一致。#268 仍 Draft，未合并 main，无额外远端 CI 证据。 仅本机非生产模拟专项通过，ADR-0078 保持 Proposed。

### A9-06a 候选

A9-06a 按 ADR-0079 声明固定 mqtt@5.17.0 候选；新增独立模拟发布端 Manifest，正式锁文件、冻结安装与供应链审阅待完成。尚无 Broker、发布程序或 MQTT Driver。联合模拟归 A9-06 后续子阶段；A9-07 按 ADR-0077 为生产可信身份及准入，另行授权。 固定上游 Manifest 与发行记录已核对；未运行新提交的 Vite+ 或依赖安装。

### 2026-12-05 · A9-06a 首轮依赖验收（E-215 待复验）

维护者 Windows 使用 pnpm 12.23.0 正式生成锁文件，供应链策略检查 889/889，冻结安装成功；新增 32 个包，保留两项既有废弃依赖警告。随后 `pnpm audit --prod` 报告 1 个高危漏洞 GHSA-37g9-w4hg-h9qr（CVE-2026-140009），两条生产路径为 Gateway / MQTT Simulator → mqtt → ws，命令链中断。维护者另行执行 `vp check --fix`，481 个受检文件零警告、Lint、类型错误，将正式锁文件和 REQUIREMENTS 格式化提交并推送至 `4295c7857c6a1abba29773f47e7dce8b8122dca8`。本次日志未证明独立 deps:check、config:check、docs:check 或 git diff --check 已完成。

远端锁文件确认 mqtt@5.17.0 及其他工具链路径解析为 ws@8.22.1。上游 MQTT.js 固定 Manifest 声明 ws 为 ^8.18.3；官方安全公告确认 8.x 修复下限为 8.23.0，ws 8.23.1 已于 2026-11-27 发布并包含后续补丁。根 workspace 新增 `"ws@8": "8.23.1"` 精确覆盖，范围限 8.x，不改变 MQTT Catalog、消费端 Manifest 或其他主版本；不新增审计忽略、不调整发布年龄、信任策略、构建许可。原锁文件保留，必须由维护者使用固定 pnpm 12.23.0 正式重生并审阅所有 ws 路径，确认旧受影响版本不再解析，再执行冻结安装、生产及全量审计、依赖与共享配置、Vite+、文档及 Git 差异门禁。覆盖项待上游安全依赖及锁文件收敛后再评估移除。

当前仅修复候选配置，未执行修复后真实安装、审计或正式 Vite+，E-215 待 Windows 复验；PR #270 保持 Draft、Assignee adui-dev，未授权合并。未实现 Broker、发布端或 Driver，暂不推进 A9-06b；不修改 main、不连接真实 PLC/DCS、不开放设备写入或生产可信上行。

### 2026-12-05 · A9-06a 第二轮 Windows 依赖验收

维护者 Windows 从 687039c3 快进后，pnpm 12.23.0 正式更新锁文件（23 行新增、22 行删除），供应链策略和冻结安装通过；pnpm -r why ws 显示仅 ws@8.23.1，生产依赖审计未发现已知漏洞。全量审计报告 24 项（1 critical、21 high、1 moderate、1 low），中断后续检查；维护者独立执行 vp check --fix，481 个受检文件零警告、Lint、类型错误，并推送仅含正式锁文件的 3086a75ab87726e30451e843393b2bad97b8a1d5。远端锁文件确认 ws@8.22.1 不再解析，E-215 的原 ws 漏洞关闭；A9-06a 全量门禁未通过，deps:check、config:check、docs:check 和 git diff --check 未取得本轮证据。

E-216：全量审计集中于 cross-spawn@7.0.6（3 项，修复下限 7.1.1）、minimatch@11.0.9（1 项，修复下限 11.0.10）及 tar@7.5.23（20 项，全部修复下限至少 8.0.2）。根 workspace 仅新增 `"cross-spawn@7": "7.1.2"` 与 `"minimatch@11": "11.0.10"` 固定同主版本覆盖，保留 ws 覆盖。cross-spawn 7.1.2 包含 7.1.1 安全修复及 Windows PATH 批处理回归修复，符合 execa 的 ^7.0.6；minimatch 11.0.10 为补丁版本，Nest CLI 原精确 11.0.9 也会受覆盖影响，须实际验证 CLI。正式锁文件保留由固定 pnpm 重生，不降低发布年龄、安装许可、审计或信任策略。

tar 独立阻塞：远端解析链为 prisma@8.0.0-rc.35 → @prisma/compute-sdk@0.43.0 → @vercel/nft@1.11.12 → @mapbox/node-pre-gyp@2.0.3 → tar@7.5.23。已核对固定上游 node-pre-gyp Manifest（tar ^7.4.0）、install.js 的 Node 流 pipe/close/error 和 package.js 的 tar.create 回调；tar 8.1.2 的 CHANGELOG 明确移除 Node 流、回调，改用 Promise 与 Web Stream。已核查 node-pre-gyp 最新稳定 GitHub 发行仍为 2.0.3、其 master 2.0.4-pre.0 仍声明 tar 7，nft 最新 1.11.20 及主分支仍引用 node-pre-gyp 2.x（主分支 Manifest）。因此不得将 tar 7 强制覆盖为 8，不删除必要依赖或伪造安全审计结果。后续独立评审可兼容的上游版本或经过真实安装/归档回归的受控补丁，并验证 Prisma 离线生成、CLI、服务端构建与全量审计；本轮未解决 tar 风险。

E-216 保持开放；两项覆盖仅为候选，未执行修复后实际安装或审计，不推断剩余漏洞数为实测。PR #270 保持 Draft、Assignee adui-dev，暂不进入 A9-06b，不修改 main、数据库、工业写入、真实设备或生产可信上行。

### 2026-12-05 · A9-06a 第三轮验收与 tar 兼容候选

维护者 Windows 从 b467b62a 快进，pnpm 12.23.0 正式重生锁文件（12 行新增、10 行删除），供应链策略和冻结安装通过。递归依赖路径各仅一个版本：ws 8.23.1、cross-spawn 7.1.2、minimatch 11.0.10、tar 7.5.23；生产审计无已知漏洞。依赖目录 17 个清单/58 项 Catalog、共享配置 11 个消费端、Prisma 离线契约生成（存储指纹不变，databaseAccessed=false）、CLI 4/4、Vite+ 481 个受检文件零警告错误、NestJS 构建、107 份 Markdown、Git 差异均通过。全量审计仍有 tar 20 项（19 high、1 moderate），cross-spawn 与 minimatch 公告不再出现；维护者推送仅含正式锁文件的 490afb4050c920238e4273afe288c67fd78d12ae，远端解析图核对一致。

在未找到兼容 tar 8 的 node-pre-gyp 正式版本时，选择受控临时补丁，而非无条件跨主版本覆盖。固定仅 @mapbox/node-pre-gyp@2.0.3 的 tar 边为 8.1.2（官方 2026-12-03 发行，Node >=22，项目固定 Node 24.18.0），不改变 Prisma、NestJS、MQTT 或数据库依赖版本。根 patchedDependencies 绑定精确 node-pre-gyp 2.0.3，补丁只迁移 lib/install.js、lib/package.js：本地/HTTP/认证 S3 输入流改用 tar 8 input 与 Promise，保留 strip:1、启用严格提取、finally 销毁输入，等待解包完成后回调；本地 file URL 使用 fileURLToPath，支持 Windows 路径及空格；打包移除旧回调参数，等待 tar.create Promise。原 testpackage.js 的 file 形式和 onentry 别名符合 tar 8 文档，保持不变。不修改默认路径安全规则，不启用 preservePaths、构建回退、依赖审计忽略或发布年龄豁免；补丁源代码许可证 BSD-3-Clause，随官方兼容版本到来重新审查并移除。

新增 test:deps:archive，沿实际 Prisma/compute/nft/node-pre-gyp/tar 依赖解析路径核对精确版本，使用临时目录、文本占位 .node 文件（不加载或执行）、本地 file URL 与仅 127.0.0.1 动态端口 HTTP，验证实际 package/install、内容一致、坏归档拒绝与资源回收；子进程仅继承基础环境，不继承代理、数据库或凭据。并入 ready 及共享配置检查。Docker 现有安装阶段均 COPY . .，dockerignore 未排除该补丁，仍须在阶段集成时实际核对过滤安装和镜像构建。

当前补丁基于固定上游 Git Blob 51839cc88eb07eaf57b484f52032f65abe0a50f9 / 5a8a759affc327d8aa3db9bdbe2a19b004e14939 的精确行锚点生成，6 个修改块重建一致；协作容器无法解析 npm Registry 且无固定 pnpm，不声称已应用实际 npm 包补丁、完成真实归档、审计或 Vite+。保留维护者正式锁文件，由 pnpm 12.23.0 重新生成；新版本和补丁必须共同通过实际安装。S3 认证分支及真实原生二进制加载未实测。E-216 待完整安全复验，PR #270 Draft、Assignee adui-dev，暂不进入 A9-06b，不合并、不修改 main、不连接真实设备、不开放设备写入或生产可信上行。

### 2026-12-05 · A9-06a Windows 最终验收与 A9-06b1 协作专项

维护者 Windows 正式复验：pnpm 12.23.0 锁文件生成和冻结安装、供应链检查通过，tar 仅 8.1.2，真实归档 2/2（1119.3938ms），生产与全量审计均无已知漏洞；17 个清单、58 项 Catalog、11 个 TSConfig 消费端、513 个中文文案检查文件、Prisma 离线契约生成（未访问数据库、存储指纹不变）、CLI 4/4、Vite+ 482 个受检文件零警告错误、NestJS 构建、107 份 Markdown 和 Git 差异检查通过。验收 HEAD 70e74dfb；维护者授权后 PR #270 Squash 合入多协议开发分支 282aa65f，文件树一致。E-216 在上述证据范围内关闭；S3 认证、真实原生二进制加载、Docker 过滤安装仍未实测。

协作容器 Node 22.16.0 中，按 Git Blob SHA 逐一核对候选文件后，执行 `node --test apps/mqtt-simulator/test/fixture.cases.mjs`，4/4 通过（18 帧/72 样本、质量/类型/空源时间、非法输入及固定连接配置、Broker 静态权限与 tmpfs 约束）。发布端与入口 `node --check`、Broker 启动脚本 `sh -n` 均通过。容器无固定 pnpm、Vite+、Docker；未实际加载 MQTT.js 或启动 Broker。

本批为 A9-06b1 候选，不是 MQTT 真实协议验收。Broker 镜像安全扫描/风险处置、实际启动、MQTT 5 发布订阅、ACL 拒绝和三容器编排均未执行；不接入生产，不修改 main、不连接真实设备、不开放设备写入或可信上行。

### 2026-12-05 · A9-06b1 Windows 增量验收及 E-217 回归候选

维护者 Windows 在 PR #271 初始 HEAD e06fed32 执行 MQTT fixture 4/4（78.0713ms）、共享配置 11 个 TSConfig 消费端、中文文案 518 个文件、文档 107 份及 Git 差异检查均通过；Vite+ 486 个受检文件，0 错误但 1 条 eslint(no-unsafe-finally) 警告，格式化完成，提交 2f119b25d01764de2a92dad826ab965b33c119b3 包含两份 MQTT fixture 与 REQUIREMENTS 格式修改。命令退出码 0 不能视为零警告验收通过。

E-217（E-087/E-107/E-152 同类复发）：原 publisher.mjs 在 finally 内抛出关闭异常，可能覆盖原始发布故障。保留原公开入口、固定 profile、MQTT 配置、遥测帧、序号与三秒门限，分离内部 publisher-session.mjs 以便在无网络环境测试实际生命周期；分别记录运行、关闭、强制释放的固定中文脱敏故障，先尝试关闭和必要的强制销毁，finally 只移除事件与取消监听，最后在普通控制流抛出单项故障或按发生顺序聚合为 AggregateError；主动停止且关闭正常时不报错。不得通过关闭 Lint 规则消除警告，不回显第三方原始异常。

协作容器 Node.js 22.16.0：候选 publisher.mjs、publisher-session.mjs、publisher.cases.mjs 与既有 fixture.mjs 的本地 Git Blob SHA 分别为 8ea4ac03a50aa317857cdc192b6a1cc365a592fe、d594e81428f9b1fe24bdc7415ac0f7db96ef7331、11083847b00f0c3675c0c993587135e495a82bb1、f45797c63d226f6db8b7670ec8e4957a5be963f3，与远端候选一致。三份修改或新增代码 node --check 通过；实际执行 node --test apps/mqtt-simulator/test/publisher.cases.mjs，8/8、0 失败/取消/跳过，总计 3064.129316ms，包含等待连接取消、发布取消、断开、发布失败、单独关闭失败、双重失败、三重失败及关闭挂起 3000ms 门限，逐项检查关闭调用和监听移除。新增 test:mqtt:publisher 接入 ready 与共享配置。替身不建立真实 MQTT 连接，未运行固定 pnpm/Vite+ 或真实 Broker，E-217 待维护者 Windows 复验；不修改依赖或锁文件，不合并 PR #271，不接入真实设备及生产。

### 2026-12-05 · A9-06b1 Windows 最终验收与 A9-06b2a 候选

维护者 Windows 从 2f119b25 快进至 41d74350，MQTT fixture 4/4（75.3783ms）、发布端生命周期 8/8（3083.7367ms，其中关闭挂起门限 3001.9776ms）、共享配置 11 个 TSConfig 消费端、中文文案 520 个文件、Vite+ 488 个受检文件零警告错误、107 份 Markdown 与 Git 差异检查均通过。维护者最终提交 e07a8ad233cbfc9390abc2e6fd0a1c2b09dcef5f，仅发布端测试文件格式变化；按明确授权，PR #271 已 Squash 合入 feat/a9-multiprotocol-runner，提交 4ae4e2ca58ace37adacfe659142c7860ace67fe6，验收与合并文件树一致。E-217 关闭，A9-06b1 静态及替身生命周期验收完成；真实 MQTT、Broker 镜像风险、ACL 与容器尚未验收，PR #268 仍 Draft，main 未修改。

A9-06b2a 先核查 Broker 镜像，不直接启动。保留 Mosquitto 2.1.4-alpine 固定索引 sha256:fa12172a051310efe5bcb7a6a11b77bd5faacb82cbacd7742aa758bf024fd8e4；本批仅 Linux AMD64，目标平台清单 sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984。Docker Hub 对该平台页面检索摘要显示 8 项高危、3 项中危提示，尚未取得逐项 CVE 与修复版本，不能替代真实扫描。复用现有 Windows 本机 Docker Desktop 连接预检；新增 docker:mqtt:image:review，先检查引擎架构及固定索引唯一平台摘要，再使用 Docker Scout registry:// 固定平台清单扫描，不设置严重性、仅已修复、忽略基础镜像或漏洞排除参数。扫描器退出 2 表示发现漏洞，其他非零、超时、架构或摘要不符均阻断；退出 0 仅记录扫描器未报告漏洞，不能自动批准启动。真实扫描单独执行，不进入 ready；不主动拉取至本地引擎、不构建、不创建容器或网络，扫描器可能联网读取公开镜像及缓存数据。镜像及锁文件均不改变。

协作环境 Node 22.16.0 实际执行两份新增 MJS 的 node --check 及 node --test scripts/docker-mqtt-image-review.cases.mjs，8/8、0 失败/取消/跳过（64.536494ms）；本地脚本 Blob 23fb32750b4086d91fdcd84ff6afd43018e1a3ce、b8cbc1760ce0ba74736258431a7688c36e902bb5 与 GitHub 候选一致，原 Dockerfile Blob 12253972cc3ac180773a69bafa510672c77ab79c 一致。仅使用命令返回值替身测试，未执行真实 Docker、Scout、镜像构建、协议通信或 Windows Vite+。本批不修改 Broker 配置、依赖、数据库、工业写入或生产准入。

### 2026-12-05 · A9-06b2a 实测与 A9-06c1 局部回归

维护者 Windows 在 963738ef 对应格式化工作区实测镜像替身 8/8（72.6313ms）、共享配置 11 个消费端、中文 522 文件、Vite+ 490 个受检文件零警告错误、文档 107 份及 Git 差异检查；Docker Scout v1.28.0 对固定 AMD64 清单报告 22 项（14 high、7 medium、1 unspecified），退出码 2。审核机制验证通过，但镜像安全未通过，禁止启动。

协作容器 Node.js 22.16.0 使用实际模拟发布端 fixture 执行 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-frame.cases.mjs`：9/9、0 失败/取消/跳过，229.498663ms；新增源码及测试语法检查通过。源码 Blob 2ec3b2fd2960cbe20a864dd279b010e6d0cd87a3、测试 Blob 1e85fabe0f7123a5403c07a613a1537868087138、既有 fixture Blob f45797c63d226f6db8b7670ec8e4957a5be963f3 与远端一致。TypeScript 5.8.3 最小契约类型夹具局部检查通过，不代表正式 Gateway TypeScript 6、Vite+ 或 Windows 全仓检查通过。协作容器无固定 pnpm/Vite+/Docker 且无法直接访问 GitHub 域名；未执行真实 MQTT、正式 docs:check、config:check 或 ready。

实验 Broker 与生产 Gateway 安全准入分离；无网络驱动开发不再等待第三方镜像漏洞清零，现有镜像及扫描退出码不变。新增接收帧解析与单连接水位门禁，未接入 SDK、Registry 或实际 Socket。真实 ACL、许可证、容器及生产准入独立待验收。 详细 CVE 登记见 [镜像风险评审](MQTT_LAB_IMAGE_RISK_REVIEW.md)。

### 2026-12-05 · A9-06c2 接收驱动局部回归

协作 Node.js 22.16.0 实测 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-receive-driver.cases.mjs` 12/12，0 失败/取消/跳过（9134.15497ms）。源与测试语法检查及 TypeScript 5.8.3 最小采集契约类型夹具严格检查通过；源 Blob 3cdccaeddd025e29dd60dfe54e3bb613990a0f8a、测试 558bb164e187bbcf984aeac0d67fd3c2209d77f7 与远端一致。协作容器无法解析 GitHub/npm DNS，无固定 pnpm/Vite+/Docker；未加载 MQTT.js 或完成正式 Windows 类型、格式、文档、真实 ACL 和全量 ready。

覆盖订阅确认、FIFO、重复帧、超龄/溢出、取消监听、断线/非法 Topic/序号缺口、迟到回调、关闭幂等、启动及关闭异常、真实连接/读取/关闭本地等待门限（传输替身）。维护者明确要求暂缓不涉及实际部署的漏洞治理。仅开发测试且不进入生产、不影响开发主机或正式构建的第三方组件保留风险登记、不安排专项修复或重复扫描；现有实验 Broker 22 项仍开放，禁止冒称安全通过或未经授权启动。生产依赖、部署镜像、工业只读权限及可信上行不降低门禁。

### 2026-12-05 · A9-06c1/c2 Windows 验收及 A9-06c3 局部回归

维护者 Windows 在 `9caf5e58` 快进后完成 A9-06c1/c2 增量验收：接收帧 9/9、接收驱动 12/12（9135.9512ms），共享配置 11 个 TSConfig 消费端、中文文案 526 个文件、Gateway 类型检查、Vite+ 494 个受检文件零警告/Lint/类型错误、109 份 Markdown 及 Git 差异检查通过；维护者随后提交两份文件纯格式修改 `6555e533d7e86c8e6ea8cbcc27886bc5d588de1b` 并推送，远端 HEAD 已核实。该证据关闭 A9-06c1/c2 的局部增量门禁，不证明真实协议或完整 ready。

协作环境 Node.js 22.16.0 在本轮复跑 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-subscription.cases.mjs`，7/7、0 失败/取消/跳过（2709.001912ms），测试文件 node --check 退出 0；TypeScript 5.8.3 在最小 Node/MQTT 声明与采集类型夹具上对驱动及依赖进行严格 NodeNext 检查退出 0。实际测试的传输源码 Blob `51b70a8f63eb839ef7dc581b84fd792c5e6edc72`、驱动工厂 `7c6a9859a599125afb9abb270641117e53c0d4f5`、测试 `0f2a380d42f0f98c6500bd8b9579c1ffd86d840c` 与远端候选一致。传输测试使用 SDK 事件替身和 Node 原生 Socket 对象，不连接 Broker。新增 Registry 断言和发布端配置断言待维护者实测；协作容器无正式 pnpm/Vite+/Docker，无法解析 GitHub/npm 域名，未执行正式 Gateway 类型检查、完整 ready、真实 MQTT、ACL 或 Docker。

覆盖固定端点和身份、禁止自动重连与环境代理、QoS 1 SUBACK、提前消息元数据、异常 CONNACK/SUBACK、意外重连、旧会话失效、SDK 提前结束时等待 Socket close、幂等关闭及 2500ms 超时/强制释放。Registry 原测试入口保留，新增传输专项纳入 ready 及共享配置门禁。

不新增依赖、不修改锁文件、Core、Runner/Host 公共契约、数据库、Broker 镜像及既有 22 项漏洞风险登记。不重复真实镜像扫描，不启用已知风险实验 Broker；A9-06d 真实协议、ACL、固定秘密文件入口及三容器隔离验收仍独立实施，A9-06e 三协议联合采集、A9-07 生产可信身份及准入待后续，不连接真实 PLC/DCS、不开放设备写入及生产上行。PR #272 保持 Draft、Assignee adui-dev，未授权合并。

### 2026-12-05 · A9-06c3 Windows 验收及 A9-06d1 采集证据回归

维护者 Windows 从 a7dbedfb 快进后完成 A9-06c3 增量验收：订阅传输 7/7（2636.9781ms）、Adapter Registry 5/5（1587.6726ms）、模拟帧 4/4（74.3742ms）；共享配置 11 个 TSConfig 消费端、中文文案 529 文件、正式 Gateway 类型检查、Vite+ 497 个受检文件零警告/Lint/类型错误、109 份 Markdown 及 Git 差异检查通过。随后六份文件格式化提交 `d58112c057063ff314956f41d764efbd1f3e3625` 已推送，远端 PR #272 HEAD 核对一致。A9-06c3 局部增量门禁通过，真实网络、ACL 和 Docker 尚未验收。

协作容器 Node.js 22.16.0 实际运行 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-evidence.cases.mjs`：8/8、0 失败/取消/跳过（138.263431ms），四份 TypeScript 源与 MJS 测试语法检查退出 0。集成测试使用与基准 Git Blob 一致的真实 Core gateway-acquisition（1d4e02a15c885166884faffca9e99b6f41f7422c）、TagDefinitionCatalog（73789f9c765bd971244e9f5ba947ca2cb61fcb24）、Runner（bc5099b0c596ff7d78bbfc9b1dda767d0b5ec1af）、Host（eb3dd2355b8a2e47b5358bd4f4b17fe7a57e0df5）、接收驱动（3cdccaeddd025e29dd60dfe54e3bb613990a0f8a）及模拟发布 fixture（ac7baa4323b88569bade6acf6c534ad03f000d12），仅替换 MQTT 订阅传输，不伪造 Runner 成功；正常实际交付 18 批、关闭一次，发布缺口仅交付首批、READ_FAILED、关闭一次、零重试。所有候选源码与测试 Git Blob 已与本地测试字节核对一致。TypeScript 5.8.3 严格 NodeNext（含 noUncheckedIndexedAccess 和 exactOptionalPropertyTypes）用实际上述模块及 TagStore/Registry 最小声明夹具局部检查退出 0；不代表正式 Gateway TypeScript 6、Vite+、真实 MQTT.js 或 Docker。

新增 test:mqtt:evidence 纳入 ready 和共享配置门禁；不增加依赖或重生锁文件，不修改 Core/Runner/Host 公共契约、不安排实验镜像漏洞重复扫描或第三方源码修复。当前未新增 Docker 运行编排、未启动 Broker，也未取得真实 ACL；A9-06d2 需准备独立 ACL 与隔离运行验证、外部逐条日志复核及固定镜像启动准入；保留既有 22 项风险登记和未经授权不得启动的门禁。PR #272 维持 Draft、Assignee adui-dev，未合并，不触碰真实 PLC/DCS、生产数据上行、设备写入。

### 2026-12-05 · A9-06d1 Windows 验收及 A9-06d2a 证据复核与 ACL 探针局部回归

维护者 Windows 从 f3df7c7e 快进后完成 A9-06d1 增量验收：采集证据 8/8（136.0903ms）、接收帧 9/9（105.5871ms）、共享配置 11 个 TSConfig 消费端、中文文案 533 文件、正式 Gateway TypeScript 检查、Vite+ 501 个受检文件零警告/Lint/类型错误、109 份 Markdown 和 Git 差异检查通过；第二次 vp check --fix 仍为 501 文件零警告错误。维护者随后提交并推送两份文件的纯格式修改 `6db1765920b6df84afda5fe55bcee5995c34ef72`，远端 PR #272 HEAD 核对一致。A9-06d1 局部增量门禁通过，真实 Broker/ACL/Docker 未验收。

协作容器 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-evidence.cases.mjs apps/mqtt-simulator/test/acl-probe.cases.mjs`，13/13、0 失败/取消/跳过（5097.470433ms），四份 MJS `node --check` 通过。日志复核 6/6（任意首相位、LF/CRLF、缺批/额外日志、会话/序号、值/类型/质量/源时间/周期、虚假汇总和超限/重复键）；ACL SDK 替身 7/7（两种 SUBACK 策略、认证拒绝报文、错误口令被误接受、无 PUBACK、错消息 ID、越权发布/交付、断线、能力声明、无正向交付真实超时、关闭失败及非法凭据）。使用真实 Node Socket 对象验证关闭/监听回收，但未建立网络连接。实际测试字节与候选 Git Blob 一致：日志复核 b8fde16c495ff145d133757446f84434a8aa098d、日志测试 4732515f8e9c636b765091325c8a64e43e78ce4a、探针 28eaa24cda66fb7e67a8614a22b78c40e21d9800、探针测试 5d1500656b6efc829b752a82fc0f565332af29f1；既有发布 fixture ac7baa4323b88569bade6acf6c534ad03f000d12 与远端一致。

新增 test:mqtt:logs 与 test:mqtt:acl:probe 进入 ready 及共享配置门禁，均不联网。不改生产 Gateway/Core/Runtime/Host、依赖、锁文件、镜像或既有 22 项实验漏洞风险登记，不重复扫描，不启动 Broker。ACL 探针仅为受控调用候选，尚未接入真实 SDK 入口或 Docker 编排；能力声明不等于实际 retained/QoS 2 负向请求拒绝，后者仍待真实实验。后续 A9-06d2b 实现独立隔离容器、固定秘密文件、显式启动准入与证据复核/清理编排，再按风险评审和维护者明确实验启动授权执行真实 MQTT/ACL；A9-06e、A9-07 待后续。协作环境无正式 pnpm/Vite+/Docker、无法解析 GitHub/npm DNS，未执行正式共享配置、中文文案、Vite+ 或文档检查，也未加载真实 SDK、运行 Broker、真实 ACL 或完整 ready。PR #272 保持 Draft、Assignee adui-dev，不合并、不连接现场设备、不开放生产写入或可信上行。

### 2026-12-05 · A9-06d2a 远端恢复及 A9-06d2b 局部回归

上一轮对话中断后核对远端：A9-06d2a 提交 `80182df011601983c0ebcec53f3f1770c7ad0075` 已位于 PR #272，父提交 `6db1765920b6df84afda5fe55bcee5995c34ef72`，15 文件、847 行新增/1 行删除；PR 描述已更新、Assignee adui-dev、Draft，未合并。无需恢复或重复提交；维护者尚未提供该批正式 Windows 验收，保持候选状态。

协作容器 Node.js 22.16.0 实际运行 `node --test scripts/docker-mqtt-lab-config.cases.mjs scripts/docker-mqtt-evidence.cases.mjs apps/mqtt-simulator/test/acl-probe.cases.mjs`，22/22、0 失败/取消/跳过（5096.124918ms）：6 项新增编排静态、9 项外部证据（原 6 项 Gateway 日志及新增 3 项 ACL）、7 项原 ACL SDK 替身。4 份新增或修改 MJS 语法检查通过；PyYAML 6.0.3 独立解析实际候选配置、核对四服务、网络、用户和禁止项；本机执行配置所列拒绝入口，实际退出 1，stderr 固定中文、stdout 为空，不执行 Broker。新增/修改 7 个文件的远端 Blob 与本地实际测试文件逐一一致；静态测试读取的既有 Gateway 入口、发布端入口及 .dockerignore 与基准 Blob 80390c48ca0496d9913dfaff1f4f44ac6649e1c9、8be141b8ebe1964015b5a598801f24fdce0d0a19、31111946ef7fbc352e9be3aea64b8ff2a837c907 一致。

新增 test:mqtt:docker:config 纳入 ready 与共享配置门禁，既有 test:mqtt:logs 现包含 9 项。协作环境无固定 pnpm/Vite+/Docker，未执行正式 config:check/messages:check/Vite+/文档检查、Docker Compose config、镜像构建、真实 MQTT.js 加载、真实 ACL、网络和 secret 挂载验证；YAML 解析与 Shell 拒绝探针不能代替 Docker 验收。下一阶段 A9-06d2c 受控本机 Runner、真实 Compose 规范化配置与实际 inspect、秘密生成/回收、分阶段 ACL/采集证据及异常清理；真实启动仍须独立风险准入与明确授权。现有实验 Broker 22 项风险保留，不重复扫描、不自行维护第三方源码、不改变生产准入，不触碰现场设备或生产数据上行。PR #272 维持 Draft、Assignee adui-dev，不合并。

### 2026-12-05 · A9-06d2a/b Windows 验收与 A9-06d2c1 局部回归

维护者 Windows 从 `6db17659` 快进至 `15f7f3ff` 后完成 A9-06d2a/b 累计增量验收：外部证据 9/9（85.5053ms）、ACL 探针替身 7/7（5132.8354ms）、编排静态 6/6（74.9519ms），共享配置 11 个 TSConfig 消费端、中文文案 541 个文件、Vite+ 507 个受检文件零警告/Lint/类型错误、109 份 Markdown 及 Git 差异检查全部通过。五文件纯格式提交 `7e133c5218389f01e82a47616e733ad2f1153898` 已推送，远端 PR #272 HEAD 核对一致。关闭 A9-06d2a/b 局部增量门禁；E-218 的正式 Windows 替身回归通过，不代表真实 SDK/ACL 验收。

协作容器 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-lab-preflight.cases.mjs`：8/8、0 失败/取消/跳过（最终复跑 76.94858ms），两份 MJS node --check 通过；直接传入额外参数实际退出 1，未调用 Docker。测试覆盖固定规范化替身及等价默认表示、未知项目字段/外部网络、端口/挂载/特权/资源限制/构建及执行配置、启动门禁/跨角色秘密、固定五项只读命令、架构/残留早停、查询失败/畸形/超限/脱敏、占位环境文件。另使用 PyYAML 6.0.3 解析与远端一致的实际 Compose YAML（Blob `518f9724a1995bccbc6f7044ad21d561567b983b`），按已核对的上游类型构造规范化模型夹具并通过验证；这不是实际 Docker 输出。最终三份候选 Git Blob 与本地实测字节一致：预检源码 `83e9607389bf45478e985392c49e1fe8d4320bac`、测试 `06b0da3a89c968eb0123b4d1bf348ea53679432c`、环境占位 `46e3773428f8723cea7a9433e082db126134c13b`。

固定版本接口依据：[Compose v5.8.1 config.go](https://github.com/docker/compose/blob/v5.8.1/cmd/compose/config.go)、[compose-go v2.17.0 类型](https://github.com/compose-spec/compose-go/blob/v2.17.0/types/types.go)、[字节序列化](https://github.com/compose-spec/compose-go/blob/v2.17.0/types/bytes.go)、[规范化](https://github.com/compose-spec/compose-go/blob/v2.17.0/loader/normalize.go)。新增 `test:mqtt:docker:preflight` 进入 ready，真实只读 `docker:mqtt:lab:preflight` 不进入 ready。协作环境未安装 Docker、固定 pnpm 或 Vite+，未取得实际 Compose 输出、真实共享配置/中文/文档/Vite+ 检查。预检只证明该时刻的目标模型和项目标签残留查询，不证明容器实际网络隔离、秘密文件权限或不存在未标记同名资源，更不代表启动准入。A9-06d2c2 后续补齐受控运行阶段、实际 inspect、秘密生成/回收及异常清理；真正启动须另行明确风险准入。保留现有 22 项非生产漏洞登记、固定拒绝、生产准入和锁文件，不重复扫描、不构建或启动 Broker，不连接现场设备。PR #272 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-05 · E-219 MQTT 只读预检修复候选

维护者 Windows 从 `7e133c52` 快进至 `88443317`：本机预检 8/8（83.3295ms）、隔离编排 6/6（72.038ms）、共享配置 11 个 TSConfig 消费端、中文文案 543 个文件、109 份 Markdown、Git 差异检查通过；Vite+ 509 个受检文件零错误但三条 typescript(unbound-method) 警告，位置为预检测试中直接传递 fixture.run 的三处。实际 `docker:mqtt:lab:preflight` 到达 mqtt-broker 服务模型校验后报告固定契约不一致并退出 1。格式化提交 `9996af61d59afe51f37d7531edb555a2231bfa3c` 已推送，远端 PR #272 HEAD 核对一致。A9-06d2c1 尚未通过，不以脚本链最终退出码 0 或格式提交说明替代零警告和真实 Docker 证据。

源码复核确认 Docker Compose v5.8.1 使用 compose-go v2.17.0；其 `transform/secrets.go` 的 defaultSecretMount 将短格式 secret 补全为 `{ source, target: "/run/secrets/" + source }`，`transform/defaults.go` 注册该转换，`loader/loader.go` 默认执行 SetDefaultValues。旧预检仅接受 `{ source }`，旧夹具亦缺少明确的默认 target。协作环境以与 9996af61 远端源码一致的旧校验器及基于既有实际 YAML 的规范化夹具复现：四服务加入该默认 target 即首先拒绝 mqtt-broker。该缺陷已确认并与维护者错误吻合，但维护者未提供原始 Compose 模型，不断言它是现场失败的唯一原因。三条未绑定方法警告的原因则由实际 Lint 日志及对象方法声明直接确认。

协作环境 Node.js 22.16.0：复制维护者格式化后两份远端源码并用 Git Blob SHA 核对完全一致（旧预检 `457f83ff87bc1b91062fc89699d52f24ffd9b6c9`、旧测试 `d02f3520cb83a55cbe86f871fd2a622c932addb5`），旧测试 8/8 通过，独立补全默认 target 的旧校验器复现 mqtt-broker 拒绝；修复后实际执行 `node --test scripts/docker-mqtt-lab-preflight.cases.mjs` 11/11、0 失败/取消/跳过（68.659498ms）。新增三项覆盖四服务明确默认 target 及混合旧表示、十二组非法秘密配置、仅允许固定字段名的诊断。两份 MJS 语法检查通过；基于既有 YAML 规范化夹具再次验证默认目标通过、错误目标拒绝且诊断 secrets；CLI 额外参数实际退出 1，无 stdout、固定中文 stderr。修复后实际测试字节与 Git Blob 一致：源码 `0de921f2df294b5552ed65328519741adbd2e4d4`、测试 `394c7ee1f99d335e9b2bd316fbe5885df7d83097`。无 Docker、正式 pnpm/Vite+，尚未运行真实 Compose 或正式质量链，不能宣告现场故障已关闭。

仍须维护者 Windows 复验 11/11、编排 6/6、正式 Vite+ 零警告零错误及真实只读 Docker 预检。若仍失败，保留脱敏差异字段诊断，不自动放宽契约或启动容器。E-219 保持待复验；实验 Broker 22 项风险登记、固定启动拒绝、生产安全准入不变，不重复扫描、不生成凭据、不连接现场设备。PR #272 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-05 · E-219 结案与 A9-06d2c2 会话核心局部验收

维护者 Windows 从 `9996af61` 快进至 `be6c9e76`，MQTT 预检 11/11（81.2527ms）、编排 6/6（73.9537ms）、共享配置 11 个 TSConfig 消费端、中文文案 543 个文件、Vite+ 509 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异检查均通过；实际 Docker 只读预检输出 `PREFLIGHT_PASS`、serviceCount=4、residualResources=false、brokerStarted=false、startupAdmitted=false，退出码 0。单文件纯格式提交 `4868ed468b2f3d5f3b193804302e39e372b15e7f` 已推送，远端 PR #272 HEAD 核对一致。E-219 和 A9-06d2c1 关闭；真实预检证明当时实际 Compose 规范化及项目标签资源查询通过，不代表实际容器隔离、Broker 启动许可或协议验收。

协作容器 Node.js 22.16.0 实际运行 `node --test scripts/docker-mqtt-lab-session.cases.mjs` 最终 10/10、0 失败/取消/跳过（86.780098ms）；两份 MJS node --check 通过。实际创建独立随机秘密文件、POSIX 0700/0600 权限核对、幂等回收、不同租约互不影响、保留未知文件、替换文件身份拒绝及测试临时目录回收通过；流程测试仅使用受控执行端口替身，但直接导入与当前远端一致的外部证据校验器（Blob `aa40647daf8fbfedbf431900c976d08140cdd7cb`）及发布端夹具（Blob `ac7baa4323b88569bade6acf6c534ad03f000d12`），覆盖独立准入/预检早停、部分准备回收、Broker/ACL/探针退出早停、非零退出/OOM/不完整采集拒绝、回收失败以及双重故障脱敏。两份最终源码与本地实测 Git Blob 一致：会话 `468bbc96c932951bde218c1e749e82a6c0deda51`、测试 `ee09d56d5a6b33c23b35e85b3aef253aa931c33d`。本机测试生成的随机秘密仅用于测试，未提交或回显。

新增 `test:mqtt:docker:session` 纳入 ready 和共享配置；本轮无固定 pnpm/Vite+ 或 Docker，尚未执行正式 Vite+、Windows 文件权限与回收、真实运行时 inspect、真实 ACL/采集/容器清理。执行端口的有界命令、取消、实际资源身份核验和 Docker 装配仍待实现；会话核心替身 PASS 不构成真实运行证据。保留现有 Compose Broker 拒绝入口、22 项非生产风险登记及生产准入，不重复扫描、不自行修复第三方 Broker、不连接真实设备。PR #272 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-05 · A9-06d2c2 Docker 运行时身份核验候选

维护者 Windows 在 d96b7e6e 基础上通过会话 10/10、外部日志 9/9、共享配置、中文 545 文件、Markdown 109 份及 Git 差异；Vite+ 511 个受检文件 0 错误、1 条 typescript(no-base-to-string) 警告，随后格式化提交 c9afcb35 已推送。E-220 待零警告复验，不关闭会话质量门禁。

协作 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-lab-runtime.cases.mjs`，12/12、0 失败/取消/跳过（97.196505ms），两份 MJS 语法检查通过。源码 Git Blob f11ad692f8805ae00eead8fe9c42dc0c6acca4b9、测试 e6a755b4681d0f0b2c9c3b91f4117915dd963cab，与协作本地测试文件一致。用例仅模拟 Docker 输出与资源副作用，覆盖准备、归属、镜像、入口、跨角色挂载、额外权限和网络、退出、日志上限、停止、精确回收、残留与命令失败。新增 test:mqtt:docker:runtime 纳入 ready 和共享配置。

本批不调用真实 Docker；未核验固定 pnpm/Vite+、Windows NTFS ACL、Desktop 实际 Mounts/HostConfig 兼容性、镜像构建来源、资源创建台账或超时后 Engine 端状态。独立项目名尚未与现有固定 Compose/预检装配；30/60 秒仅是单次 CLI 期限，不是会话全局取消或 Engine 端终止证明。该模块只接受未来可信创建阶段提供的台账，不能将调用方传入 ID 当作创建归属的证明；不得提供用户输入台账或公开清理入口。现有 Broker 固定拒绝入口、22 项风险登记和生产准入不变，未启动 Broker，不重复扫描、不连接现场设备，PR #272 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-05 · A9-06d2c2 停止态准备局部回归

协作环境 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-lab-prepare.cases.mjs`，7/7、0 失败/取消/跳过（80.743728ms）；两份新 MJS `node --check` 通过。源码 Git Blob `3fac27be94a7c0ef0e01e651fe10a950b59c54d3`、测试 `a0da10f639648adb485819d894cfc8be50f37790` 与本地实测文件一致。实际创建、读取及回收临时路径环境文件；Docker 命令、只读预检、规范化配置验证及运行时核验使用替身。覆盖独立项目、本地镜像、前置失败、配置拒绝、路径语法、部分创建失败、未知/运行中资源保留、删除后残留拒绝。新增两项独立项目规范化预检测试尚待实测，不能宣称 13/13 通过。未安装 Docker、固定 pnpm 或 Vite+，未实际创建容器或网络、未验证 Windows 文件 ACL、镜像来源或真实挂载。新增脚本加入 ready 和共享配置；实际创建与 Broker 启动不加入 ready。现有 22 项风险登记与启动拒绝不变，未合并 PR #272。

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

协作 Linux Node 22.16.0 对恢复的最终两份候选 MJS 实际 node --check 通过，node --test scripts/docker-mqtt-lab-mount.cases.mjs 9/9（238.731491ms），0 失败/取消/跳过；八项 Docker 调用替身及一项真实 Node 子进程文件读取，后者仅替换固定路径为本次临时目录，验证格式/摘要与跨角色拒绝，不是真实 Docker 或 UID 验收。Linux 传确认及缺少确认均实际退出 1。主程序 Blob 8adb900166ed73828ed9f59b9263ad8bd93f1efa，测试 Blob fdcb37e7e7eb89d21499bf822dcd9dbf2a3968a4，与本地实测字节一致。缺少固定 pnpm/Vite+ 和 Docker，正式共享配置/中文/文档检查、Windows 实际容器挂载及启动准入仍待验收。PR #272 保持 Draft，不合并。

```powershell
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw "同步 MQTT 容器挂载候选失败" }
pnpm run test:mqtt:docker:mount &&
pnpm run config:check &&
pnpm run messages:check &&
vp check --fix &&
vp check &&
pnpm run docs:check &&
git diff --check
if ($LASTEXITCODE -ne 0) { throw "MQTT 容器挂载增量验收失败" }
git status --short
```

确认 9/9 和 Vite+ 零警告错误后，单独执行 `pnpm run docker:mqtt:lab:mount --confirm-mount-probe`。预期 DOCKER_MOUNT_PASS、probeCount=4、roleReadsVerified=6、clientImagesVerified=3、brokerUidSimulated=true、roleIsolationVerified=true、resourcesReclaimed=true、secretsReclaimed=true、brokerStarted=false、startupAdmitted=false，退出码 0。失败不得扩大 ACL、强制删除未知资源或自动重试。无需重建镜像、重复扫描或重跑已通过的 NTFS 实机专项。

### 2026-12-05 · A9-06d2c2 容器挂载实机关闭与 Broker 独立准入核查

维护者 Windows 从 15790b5e 快进至 08967140 后，实际挂载专项 9/9（324.2909ms），0 失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 558 文件、Vite+ 706 个格式文件及 524 个受检文件零警告/Lint/类型错误、Markdown 109 份与 Git 差异检查通过。随后格式化提交 0f99c08cb0e9d109f87c74b6eaaf1d68c313ef8f 已推送且核对远端一致，仅涉及挂载源码及测试两文件。实际 docker:mqtt:lab:mount --confirm-mount-probe 输出 DOCKER_MOUNT_PASS、probeCount=4、roleReadsVerified=6、clientImagesVerified=3、brokerUidSimulated=true、roleIsolationVerified=true、resourcesReclaimed=true、secretsReclaimed=true、brokerStarted=false、startupAdmitted=false，退出码 0。关闭 A9-06d2c2 主机随机凭据及实际 Docker 挂载读取专项；Broker 身份模拟不是实际 Mosquitto 读取、风险准入或协议证据。无需重复前序专项。

协作 Linux Node.js 22.16.0 实际恢复固定基准 image-review Blob ea036a405acd78ead03fe91f0b53ef6149f8e0cb，新准入模块 b52c5ff895acf527ff522e7f13a87ba1e6a46d57、测试 f72cf105e4895dc64114e0ffd02b777f20e0fe2f 均与本地 git hash-object 一致；两份新增 MJS node --check 通过，node --test scripts/docker-mqtt-lab-admission.cases.mjs 7/7（68.52144ms），0 失败/取消/跳过。覆盖显式确认、固定只读调用与阻断决策、架构错误、命令异常/超限与脱敏、解析/数量错误、镜像身份/配置/层证据错误、空命令表示及独立拒绝。Linux 无参数、确认参数、额外参数均实际退出 1、stdout 0 字节。以上为命令替身及本机 CLI 拒绝测试；未执行真实 Docker 或固定 pnpm/Vite+、全仓中文/共享配置/文档检查。Windows 实际本地镜像身份待核查；尚未获得单次风险授权、构建来源或许可证证据，不宣告启动门禁通过。PR #272 保持 Draft、不合并。

```powershell
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw "同步 MQTT Broker 准入候选失败" }
pnpm run test:mqtt:docker:admission &&
pnpm run config:check &&
pnpm run messages:check &&
vp check --fix &&
vp check &&
pnpm run docs:check &&
git diff --check
if ($LASTEXITCODE -ne 0) { throw "MQTT Broker 准入增量验收失败" }
git status --short
```

确认 7/7 与 Vite+ 零警告错误后，单独执行 `pnpm run docker:mqtt:lab:admission --confirm-admission-review`，紧接 `Write-Host "Broker 准入核查退出码：$LASTEXITCODE"`。预期 ADMISSION_BLOCKED、localIdentityVerified=true、实际 localImageId、registeredRiskCount=22、buildProvenanceVerified=false、sbomLicenseReviewed=false、scanPerformed=false、brokerStarted=false、startupAdmitted=false，退出码 2 是预期拒绝而非启动许可。退出码 1 表示身份取证未完成。不得修改镜像、伪造授权或绕过固定拒绝；不重建、不重复扫描或已通过的挂载/NTFS 专项。

### 2026-12-05 · Broker 实际身份核查完成与非生产风险接受

维护者 Windows 从 0f99c08c 快进至 776da044，实际准入专项 7/7（119.3562ms），零失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 560 文件、Vite+ 708 个格式文件及 526 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异检查通过。随后格式化提交 17cb457a1d190adec61b033494151f47f7556387 已推送，远端核对一致。实际 `docker:mqtt:lab:admission --confirm-admission-review` 输出 ADMISSION_BLOCKED，localImageId=sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42，localIdentityVerified=true、registeredRiskCount=22、buildProvenanceVerified=false、sbomLicenseReviewed=false、scanPerformed=false、brokerStarted=false、startupAdmitted=false，退出码 2 符合原固定拒绝预期。本地身份取证完成，不是来源或启动证明。

最小修改既有独立准入核查及其测试：匹配接受记录的 Image ID 时输出 riskAccepted=true、acceptedRiskCount=22、riskAcceptanceImageId，不再列出 KNOWN_VULNERABILITIES；其他合法但不同的 Image ID 输出 riskAccepted=false、acceptedRiskCount=0、RISK_ACCEPTANCE_IMAGE_MISMATCH。实际构建来源、SBOM/第三方许可证、独立单次实验启动授权及实际启动门禁仍未通过；保持 ADMISSION_BLOCKED、退出码 2 与无参数固定启动拒绝。不再就已接受的 22 项要求重复风险审批；实际运行仍须受控单次授权并完成独立安全前提，不把风险接受等同启动许可。本次不运行 Broker、不修改 Compose、镜像、依赖或锁文件。

协作 Linux Node.js 22.16.0 实际 `node --check` 两份 MJS 通过，`node --test scripts/docker-mqtt-lab-admission.cases.mjs` 8/8（82.530284ms），零失败/取消/跳过；新增固定镜像风险接受及换镜像不得继承的回归，保留原有拒绝与脱敏检查。实测 Git Blob 与待提交源码一致：模块 e31ea7e6877719b23bf50e6e7620bf8f53240ee1、测试 a2242e3b5c5df8ecc55afef83fab83a5ce6e2682。正式 Vite+、全仓共享配置/中文/文档检查及新输出真实 Docker 核查尚未执行。无需重复已通过的挂载、NTFS 或镜像扫描专项。

### 2026-12-05 · 非生产风险接受实机关闭与镜像来源及许可证集中取证

维护者 Windows 从 17cb457a 快进至 a5e8219a 后，准入 8/8（75.0435ms），零失败、取消、跳过；Vite+ 708 个格式文件/526 个受检文件零警告、Lint 或类型错误，109 份 Markdown 及 Git 差异通过。纯格式提交 c70aa60df90f3e8477b83c9bff2940614db70bcc 已推送且核对一致；本批不重复已接受的 22 项历史漏洞修复、CVEs 扫描或风险审批，不重复前序 NTFS 与挂载实机验收。

协作 Linux Node.js 22.16.0 实际执行两份新增 MJS `node --check` 和 `node --test scripts/docker-mqtt-lab-evidence.cases.mjs`，4/4（68.023672ms），零失败、取消或跳过；Linux 带确认参数实际退出 1。覆盖固定只读调用、层前缀/额外层拒绝、换镜像拒绝、JSON/命令异常/输出超限、SPDX 包及许可证缺失、保持启动拒绝。主程序 Git Blob cf230d4a02adba91f256f2c97615b0dce54e6797、测试 ef948aa58d3343d09b1cd3125b6715e5f0b3c8c8，均与实测本地文件一致。缺少 Docker、固定 pnpm/Vite+，未运行真实 Buildx/Scout、正式共享配置/中文/文档门禁。未修改镜像、Compose、依赖、锁文件、生产安全门禁或 22 项风险接受记录。

Windows 增量：`git pull --ff-only` 后执行 `pnpm run test:mqtt:docker:source && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 4/4、零警告错误。随后独立执行 `pnpm run docker:mqtt:lab:source --confirm-source-evidence`，预期 `SOURCE_EVIDENCE_COLLECTED`、baseLayerPrefixVerified=true、additionalLayerCount=3、实际 packageCount、missingLicenseCount 和 packages、startupAdmitted=false，退出码 0。请保留完整 JSON 汇总以便实际许可证审阅；退出 1 时仅报告固定阶段，不放宽镜像范围或输出上限，不自动重试，不重复扫描 CVE。

### 2026-12-05 · 来源取证关闭及真实 MQTT 单次隔离会话候选

维护者 Windows 在 50977268 上实际镜像取证专项 4/4、共享配置 11 个 TSConfig 消费端、中文 562 文件、Vite+ 710 个格式文件及 528 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异通过；纯格式提交 0771aa88ab2ff03f71ca82404659dfa7f8333ed0 已推送且远端核对一致。真实 `docker:mqtt:lab:source --confirm-source-evidence` 输出 SOURCE_EVIDENCE_COLLECTED、基础层 3/3 一致、额外层 3、SPDX-2.3、53 条软件包记录（名称及版本去重 45）、3 条许可证声明缺失，退出码 0。固定本地镜像仍为 sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42。取证并非完整签名构建证明；22 项已接受的非生产漏洞保持原决策，不重复扫描、修复或审批。

协作 Linux Node 22.16.0 实际执行新增 live 主程序及 cases 的 node --check、五项装配替身测试 5/5（73.152239ms），零失败、取消或跳过；测试实际读取/复制三份 Git Blob 对应配置字节，覆盖确认、镜像拒绝、会话顺序、配置内容篡改及回收失败，未连接真实 Docker；Linux 带确认参数实际退出 1。最终 live 主程序 fb9ca379a43803cf673c495ed6d651cf472a99bf、测试 c48a7900a1ad37065cb1f5962d109937ca53ce66、引用的 admission 4583fc8cc9a5da47a73e8ce34f0fe62136eb8593 与实测 Git Blob 一致。新增实际运行层三项命令替身测试，与原 13 项合计 16 项；该完整运行层回归及修改后预检、准备等集成回归尚未在协作环境执行。真实 Windows Docker、Vite+、全仓中文/配置/文档检查均待维护者验收；Broker 未启动、真实 ACL 和采集尚未通过。

Windows 增量：`git pull --ff-only` 后执行 `pnpm run test:mqtt:docker:live && pnpm run test:mqtt:docker:runtime && pnpm run test:mqtt:docker:prepare && pnpm run test:mqtt:docker:preflight && pnpm run test:mqtt:docker:admission && pnpm run test:mqtt:docker:session && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。全部通过且 Vite+ 零警告错误后，独立执行 `pnpm run docker:mqtt:lab:run --confirm-mqtt-session`。预期 SESSION_PASS、brokerFilesVerified=3、aclVerified=true、readCount=18、sampleCount=72、levelQualities 包含 BAD/GOOD/UNCERTAIN、resourcesReclaimed=true、secretsReclaimed=true、brokerStarted=true、startupAdmitted=true、nonProductionOnly=true、退出 0。预期不是已执行结果；失败不继续后续采集，不放宽安全配置、不自动重试，保留脱敏阶段诊断。不重新构建镜像或重复漏洞、NTFS、挂载、SBOM 实机专项。

### 2026-12-05 · A9-06d3 真实 MQTT 联调通过与 A9-06e 联合采集候选

维护者 Windows 在 45d7318b 上实际通过 live 5/5、runtime 16/16、prepare 10/10、preflight 13/13、admission 8/8、session 12/12，共 64/64，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 564 个文件、Markdown 109 份及 Git 差异通过。Vite+ 712 个格式文件/530 个受检文件零错误，但有一条 typescript(no-useless-default-assignment) 警告。维护者纯格式提交 5ba457db7978cb109353eb219369d4fe7ac18c17 已推送并与远端核对一致。该提交实际执行 `docker:mqtt:lab:run --confirm-mqtt-session`，输出 SESSION_PASS、readCount=18、sampleCount=72、levelQualities=[BAD,GOOD,UNCERTAIN]、resourcesReclaimed=true、secretsReclaimed=true、brokerImageId=sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42、brokerFilesVerified=3、aclVerified=true、brokerStarted=true、startupAdmitted=true、nonProductionOnly=true，退出码 0。A9-06d3 真实协议专项通过；零警告门禁仍待复验。仅删除 prepare 可选参数冗余 undefined 默认赋值，保留可选 JSDoc，不改变执行行为；E-223 记录复发原因。22 项固定非生产风险接受、生产准入及对外分发边界不变，不重复已通过的 MQTT 实机专项。

协作 Linux Node 22.16.0 使用实际固定仓库 Host、Runner、Core、Tag 目录、MQTT 证据模块执行 `node --experimental-strip-types --test apps/gateway/test/multiprotocol-lab.cases.mjs`，中断后复跑 8/8、零失败、取消、跳过（413.654026ms），两个 TS 文件与一个 MJS 测试语法检查通过。六项证据/装配回归及两项实际共享 Host 回归均使用驱动替身，不访问真实 SDK、Broker 或网络；后两项覆盖三来源并发连接及单来源故障不阻断其他来源。测试核验 54 批、216 个样本、57 条来源记录及错误场景。最终三份新增文件 Git Blob 与实际测试字节一致：装配 65e3c6a144c1bf7369bcfe59e64454f38d56b8a5、入口 6e75aa64afcddfeb5b83df37d6f76fa27705cc5c、测试 8220f37c867e5694f5fd55237097b917c011a5cf。新测试纳入 test:gateway 与共享配置精确断言。协作环境没有固定 pnpm/Vite+/完整 SDK/Docker，未执行正式类型检查、完整 Gateway 回归、Windows 零警告门禁或真实联合实验；prepare 单行修改后专项待复验。

Windows 增量：先 `git pull --ff-only`，再执行 `pnpm run test:mqtt:docker:prepare && pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。检查联合采集新增八项、prepare 十项及现有 Gateway 全部适用测试结果、Vite+ 零警告错误。无需重复已成功的 MQTT Docker 实机会话、SBOM、漏洞、NTFS、挂载专项。联合编排尚未接通，不直接运行候选主程序。

### 2026-12-05 · A9-06e1 验收关闭与 A9-06e2 联合隔离编排候选

维护者 Windows 在 77edf4b1 工作区实际完成 MQTT prepare 10/10、Gateway 94 通过/2 个既有 Windows 跳过/0 失败（含三协议装配 8/8）、Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 567 个文件、Vite+ 715 个格式文件/533 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异检查通过。随后纯格式提交 43c14c5a60e73a5903c9fff86e9d68f9e7f6da20 已推送且核对远端一致。关闭 A9-06e1 与 E-223；两项既有 Windows 跳过不计为通过，不重复已经通过的 MQTT 实机、漏洞扫描、NTFS、挂载及 SBOM 取证。

协作 Linux Node.js 22.16.0 实际执行新增两个 MJS 的 node --check 及 `node --test scripts/docker-multiprotocol-lab-preflight.cases.mjs`，10/10（96.541045ms），零失败、取消、跳过；覆盖固定确认、六服务三网等价模型、串线/外部网络/转发、启动覆盖/宿主挂载/特权/拉取、跨角色秘密、超限脱敏、固定查询顺序及残留失败、Broker 风险与镜像漂移、新旧 CMD 区分及构建入口。Linux 实际带确认参数退出 1。PyYAML 6.0.3 对实际 YAML 源文件解析并静态转换为既知 Compose JSON 形状后由新增校验器通过；不是实际 Compose 输出。最终实测主程序 Blob 864ff62f1072eb389431a7e993133ebde4672c04、测试 b7afc0813d68ccd6f1619840ae39d4c4faa246dd、Compose df38a52efde15732134f09a972c54b76e704285b、env dff04d1a1e600df4e73ab0e74fd9f172acce9df9、Dockerfile eeaa36c4d5053453603c349ced6dd882e25394ea 与候选一致；原 Dockerfile 前缀 ac67db5ab98758b6924379abc2ea03a9f6937036 完全保留。协作环境未执行真实 Docker、实际联合镜像构建或正式 Vite+、全仓配置/中文/文档门禁；真实联合 Gateway 构建及预检待维护者 Windows 验收，运行时隔离及三协议联合采集尚未接通。

Windows 增量：`git pull --ff-only` 后运行 `pnpm run test:multiprotocol:docker:preflight && pnpm run test:mqtt:docker:config && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期新增 10/10 及 Vite+ 零警告错误。随后确认使用此前验收的本机 Docker Desktop Linux 引擎及本机构建器，仅构建联合 Gateway：`docker build --platform linux/amd64 --file deploy/docker/Dockerfile.mqtt-lab --target multiprotocol-gateway --tag adui-scada-multiprotocol-lab/gateway:local .`；检查构建退出 0 后执行 `pnpm run docker:multiprotocol:lab:preflight --confirm-multiprotocol-preflight`。预期 MULTIPROTOCOL_PREFLIGHT_PASS、serviceCount=6、networkCount=3、localImageCount=6、forwardingDisabledInConfig=true、residualResources=false、containersCreated=false、brokerStarted=false、startupAdmitted=false 及六镜像实际 ID，退出 0。若失败保留固定阶段诊断，不自动重试或修改已接受的 Broker 镜像；无需重复此前单协议验收。真实联合停止态准备、运行时隔离、ACL、采集证据外部复核及回收端口属于下一步，不使用 Compose up 绕过。

## 2026-12-05 · A9-06e2a 实际只读预检通过与 A9-06e2b 停止态候选

维护者 Windows 在 d07ac166 对应工作区完成联合预检 10/10、MQTT 编排 6/6、共享配置 11 个 TSConfig 消费端、中文 570 文件、Vite+ 718 个格式文件/535 个受检文件零警告错误、Markdown 109 份及 Git 差异检查；纯格式提交 d07ac166 已推送。联合 Gateway 镜像实际构建成功，真实只读预检 MULTIPROTOCOL_PREFLIGHT_PASS、六本地镜像、三网络、转发配置禁用、无实验残留、containersCreated=false、brokerStarted=false、startupAdmitted=false，退出码 0。关闭只读预检子阶段，不重复构建或扫描，不把配置核查当作实际网络隔离。

本轮恢复上次已写入但尚未提交的源码 Blob 4b8cee9c8e3e02081506ac47eb6898715c1c64f3，重新补齐九项 Node 原生替身测试（Blob 917f3f1364cfa58f3d70446547e536912db608c0）及质量入口；测试覆盖确认、规范化路径、六容器三网络台账及真实临时环境文件、预检和残留拒绝、网络/转发/挂载漂移、镜像与运行状态保护、部分创建、回收异常。协作 Linux Node 22.16.0 从远端恢复三份 MJS 并逐份核对 Git Blob（停止态源码 4b8cee9c8e3e02081506ac47eb6898715c1c64f3、测试 917f3f1364cfa58f3d70446547e536912db608c0、预检 63bcfdb59d7718e07eb54ecb316d08cce0041a7e），三份语法检查、九项完整停止态替身回归 9/9（143.352565ms，零失败、取消、跳过）通过；Linux 实际 CLI 带确认参数拒绝、退出 1。正式 Windows Vite+、全仓配置/中文/文档检查及真实 Docker 停止态尚待验收。PR #272 保持 Draft、Assignee adui-dev，不合并。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:stopped && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；预期九项替身通过、零警告零错误。之后确认原六镜像仍在本机、无实验残留，独立执行 `pnpm run docker:multiprotocol:lab:stopped --confirm-multiprotocol-stopped`，预期 MULTIPROTOCOL_STOPPED_PASS、serviceCount=6、networkCount=3、forwardingDisabledInConfig=true、brokerStarted=false、startupAdmitted=false、resourcesReclaimed=true、placeholdersReclaimed=true，退出 0。失败保留固定阶段诊断，禁止自动重试、强制清理或 Compose up。真实三协议运行、ACL 与故障隔离另行验收。

## 2026-12-05 · A9-06e2 验收关闭与 A9-06e3a 联合 ACL 单次实验候选

维护者 Windows 从 d07ac166 快进至 f747fa93：停止态专项 9/9（119.5788ms，零失败、取消、跳过）、共享配置 11 个 TSConfig 消费端、中文 572 文件、Vite+ 720 个格式文件/537 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。纯格式提交 ecd046b9cd17bac407adc9ca7125db9814f818ba 已推送并核实。实际 `docker:multiprotocol:lab:stopped --confirm-multiprotocol-stopped` 输出 MULTIPROTOCOL_STOPPED_PASS、serviceCount=6、networkCount=3、forwardingDisabledInConfig=true、brokerStarted=false、startupAdmitted=false、resourcesReclaimed=true、placeholdersReclaimed=true，退出 0。A9-06e2a/b 关闭；仅实际停止态，不代表运行中的隔离、内核转发或三协议采集验收。

协作 Linux Node 22.16.0 使用实际远端固定源码、原 Broker 三份配置（实际哈希验证）和原 MQTT 外部 ACL 校验器执行 `node --test scripts/docker-multiprotocol-lab-stopped.cases.mjs scripts/docker-mqtt-lab-live.cases.mjs`，最终 23/23（173.006745ms），零失败、取消、跳过；联合专项 18 项（保留原九项并新增九项 ACL），既有 MQTT live 五项回归。新增覆盖唯一显式确认、固定入口、仅两角色启动和探针快速退出、准入与镜像漂移、配置哈希失败、运行时串网/未就绪/启动失败、退出码/越权交付拒绝、未知运行角色保护、停止回收失败及 Broker 消失/异常退出拒绝。四份 MJS 语法通过；Linux 实际 ACL CLI 带确认参数拒绝、退出 1（新增正常退出门禁前的 CLI 检查，入口未变）。最终实测 Git Blob：联合内部实现 05bed9332ec272515eff058fb8725f79a931fc0b、联合测试 a0f956ceff08f0e37a287d19d621438dc2b1831a、ACL CLI 3ec79e723497a1aca7b324df974a33ccc99bf5fb、MQTT live c02b13f904e0be86355495073fbf8d3f04c033d4。测试为 Docker 命令和资源副作用替身，实际临时文件和配置哈希验证，不是实际 Broker/ACL 网络。协作环境未执行正式 Windows Vite+、全仓中文/共享配置/文档检查或真实 Docker；本轮实际 ACL 待维护者验收。PR #272 保持 Draft、Assignee adui-dev、不合并。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:stopped && pnpm run test:mqtt:docker:live && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期联合 18/18、MQTT live 5/5、Vite+ 零警告错误。随后独立执行 `pnpm run docker:multiprotocol:lab:acl --confirm-multiprotocol-acl`，预期 MULTIPROTOCOL_ACL_PASS、serviceCount=6、networkCount=3、brokerFilesVerified=3、aclVerified=true、aclEvidence（授权交付 1、越权交付 0）、probeRemoved=true、brokerExitCode=0、brokerStarted=true、startupAdmitted=true、acquisitionStarted=false、gatewayStarted=false、forwardingDisabledInConfig=true、runningGatewayForwardingVerified=false、resourcesReclaimed=true、secretsReclaimed=true、nonProductionOnly=true，退出 0。使用先前已构建的六镜像；不重复镜像构建或风险扫描，不直接 Compose up，不自动重试或强制清理。仅在本机新实验资源范围执行，不连接实际设备或生产环境。实际 ACL 通过后再开发同会话完整三协议采集和运行中的 Gateway 转发/故障隔离核验。

## 2026-12-05 · A9-06e3a 实机验收关闭与 A9-06e3b 联合采集候选

维护者 Windows 从 0ae12d68 快进，联合专项 18/18（226.8899ms）、MQTT live 5/5（99.5227ms），无失败、取消或跳过；共享配置 11 个 TSConfig 消费端、中文 573 文件、Vite+ 721 个格式文件及 538 个受检文件零警告/Lint/类型错误、109 份 Markdown 和 Git 差异检查通过。六文件格式提交 58db61199a5acc8180e7e8a9e2dbde0380e4833c 已推送并核实。实际 ACL 单次实验 MULTIPROTOCOL_ACL_PASS：六服务三网络，三份 Broker 文件 SHA-256 一致，匿名及错误口令均拒绝 135，Gateway 订阅、Publisher 订阅及通配符订阅确认均为 1，Gateway 发布及 Publisher 越权主题均拒绝 135，授权发布 0、授权交付 1、越权交付 0、观察 1000ms、CLOSED；探针移除，Broker 退出 0，资源和秘密回收，进程退出 0。订阅确认不等于越权交付，按实际交付证据关闭 A9-06e3a；Gateway 未启动，真实联合采集及运行时转发尚未验证。

协作 Linux Node 22.16.0 已将候选联合运行模块及集成测试还原并核对 Git Blob，分别为 ee41ed647008fd117c1f215ea81b1641dbf54b00、a5a0672eebbf14c80e13b999fcecde9660f51104，两份 node --check 通过。协作环境完整依赖还原受限；原 MQTT live 5 项实际回归通过，但新联合测试因缺少还原的本地单协议模块未完成，不能把 24 项联合生命周期及 8 项独立证据候选测试视为已通过。正式 Windows Vite+、全仓配置/中文/文档及真实 Docker 联合采集均待维护者执行。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:evidence && pnpm run test:multiprotocol:docker:stopped && pnpm run test:mqtt:docker:live && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期独立证据 8/8、联合生命周期 24/24、MQTT live 5/5，Vite+ 零警告错误。通过且本机无残留后，独立执行 `pnpm run docker:multiprotocol:lab:run --confirm-multiprotocol-session`，使用之前已构建的六镜像，不重复构建、扫描或单独 ACL 实机验收。该命令必须自行重新完成同会话 ACL；预期 MULTIPROTOCOL_SESSION_PASS、gatewayExitCode=0、brokerExitCode=0、simulatorExitCodes 三个角色均为 0、aclVerified=true、probeRemoved=true、runningGatewayForwardingVerified=true、runningNetworkMembershipVerified=true、acquisitionEvidence.readCount=54、sampleCount=216、tagCount=12、sessionCount=3、resourcesReclaimed=true、secretsReclaimed=true、nonProductionOnly=true、进程退出 0。失败不自动重试、不强制清理、不直接 Compose up。PR #272 保持 Draft、Assignee adui-dev、不合并。

## 2026-12-05 · A9-06e3b 实机日志复核未通过及 E-224 诊断候选

维护者 Windows 从 c26cb9f8 快进：外部联合证据 8/8（122.4038ms）、联合生命周期 24/24（312.7897ms）、原 MQTT live 5/5（101.3451ms），无失败、取消或跳过；共享配置 11 个 TSConfig 消费端、中文 577 文件、Vite+ 725 个格式文件与 542 个受检文件零警告/Lint/类型错误、109 份 Markdown、Git 差异检查通过。纯格式提交 7b608ab46dbce7191b91d452c4268378353381a4 第二次推送成功，远端 HEAD 核对一致。实际 `docker:multiprotocol:lab:run --confirm-multiprotocol-session` 输出“三协议联合采集：联合采集日志复核”，进程退出 1。按当时脚本控制流，同次 ACL、探针移除、模拟器及 Gateway 启动、运行中网络成员和转发快照、Gateway 正常退出证据已经到达通过路径；但没有取得完整外部采集证据或最终成功输出。未报告额外回收故障不等于取得独立成功报告，下一次仍须保留残留门禁。A9-06e3b 未关闭，A9-06e3c 不提前启动。

已确认诊断缺陷：宿主机将 Docker 日志读取、联合校验器拒绝与后置资源快照都归入相同阶段，外层吞掉固定子校验错误，无法区分日志命令失败、额外或缺少日志、JSON 格式、单协议样本、联合汇总或资源漂移。尚无上一次真实日志，不能断言实际根因是第三方 SDK stdout、采样值或 Docker 输出。本轮最小修改仅将日志读取、日志复核、日志后资源复核拆分；联合校验器增加私有错误类型、日志总行数/对象前缀行/空行/其他行分类计数及行号，三协议子错误只传递从固定现有校验器源码审核的精确白名单文本，未知错误统一脱敏；不回显原始日志、实际样本值、未知字段名、命令输出、口令、路径或堆栈。保持原 58 行、54 批、216 样本、12 Tag、3 会话、JSON 紧凑编码、顺序、质量及生命周期严格拒绝；不跳过额外日志、不放宽 ACL、镜像、网络、正常退出及回收门禁，不修改容器镜像或依赖。本轮为诊断修复，不宣告实际采集根因已修复。

协作容器 Linux Node.js 22.16.0：实际还原新联合校验器，git hash-object 确认为 b389786c6138682b7c8f473e8e410811bd3f0780，与候选 Blob 一致，node --check 通过。使用三个单协议验证函数的独立替身实际执行六项临时诊断探针，6/6（114.950646ms），零失败、取消、跳过，覆盖额外/空行、缺行、畸形 JSON 行号、三协议固定错误、未知异常及冒充诊断脱敏、额外字段与错误汇总仍拒绝。该探针不是完整仓库回归，不具备真实协议或 Docker；仓库新增三项外部证据诊断和一项生命周期诊断候选（累计 11 项及 25 项）尚待维护者 Windows 实测。协作容器不能解析 github.com，不能直接克隆完整仓库，无 Docker 和固定 Vite+ 环境。未运行正式质量链、真实联合实验或本轮真实根因复验。

Windows 增量：`git pull --ff-only` 后执行 `pnpm run test:multiprotocol:docker:evidence && pnpm run test:multiprotocol:docker:stopped && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 11/11、25/25 和零警告错误；不重复此前无关已通过专项、不重新构建镜像。无前次残留且质量检查通过后，显式执行同一 `pnpm run docker:multiprotocol:lab:run --confirm-multiprotocol-session`，记录真实退出码。若失败，仅提供脱敏固定阶段诊断与计数，不提交原始日志或凭据；不自动重试、不强制清理、不跳过任何门禁。PR #272 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-05 · A9-06e3b E-224 关闭与 E-225 证据通道隔离候选

维护者 Windows 从 7b608ab4 快进至 67fb32a7 后，外部联合证据 11/11（119.841ms）、联合生命周期 25/25（341.7295ms），均无失败、取消、跳过；中文 577 文件、Vite+ 725 格式文件/542 受检文件零警告及错误、Markdown 109 份、Git 差异检查通过。三文件纯格式提交 e69d9ea8fcf1769c3d4a805da73f1f0f31e65709 已推送且远端核实。再次真实联合采集在日志复核明确拒绝：预期 58 行、实际 59 行、对象前缀 58、空行 0、其他 1；进程退出 1。E-224 脱敏诊断可关闭；尚未解析并独立复核这 58 个对象前缀记录，不能认定三协议已取得完整采样证据。未取得额外一行原始内容，不能确认它具体来自 NodeOPCUA 或其他 SDK。

协作 Linux Node.js 22.16.0 实测：固定 shell 启动脚本 Git Blob 56ed74284e5d141a740871bb568c969b05be7d4f 字节一致，`/bin/sh -n` 通过。实际启动同一脚本和模拟 Node 入口，三种非法参数拒绝且无 stdout，58 条模拟结构化记录全部进入独立 stdout，普通 console.log、process.stdout.write、直接写 fd 1、console.error 四种诊断全部进入 stderr，非零退出码 19 保持、SIGTERM 到达 Node 并按夹具退出 23；六项进程场景均通过。该探针不连接协议模拟器、不运行 Docker、不证明真实 SDK 或采样通过。实际还原预检模块，Git Blob 0174b5fe631aa8ac6c6001fd16640803bbf1072c 一致，node --check 通过；独立 Node 局部替身探针 4/4（92.807377ms），验证新固定命令预检通过且仍拒绝启动、旧 Node 入口拒绝、任意或缺失参数拒绝、Compose TTY 漂移拒绝。完整仓库文件还原受限，新增静态入口回归及生命周期 TTY/旧入口回归未在协作环境完整执行，正式 Windows 预检 11 项、生命周期 26 项、外部证据 11 项、Gateway 类型、Vite+ 与真实联合采集待维护者验收。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:preflight && pnpm run test:multiprotocol:docker:stopped && pnpm run test:multiprotocol:docker:evidence && pnpm run typecheck:gateway && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 11/11、26/26、11/11 与零警告错误。本轮必须且仅重新构建联合 Gateway：`docker build --platform linux/amd64 --file deploy/docker/Dockerfile.mqtt-lab --target multiprotocol-gateway --tag adui-scada-multiprotocol-lab/gateway:local .`，确认构建成功，原五个镜像继续复用，不重新扫描或修改 Broker 风险接受。确认无残留后执行原 `pnpm run docker:multiprotocol:lab:run --confirm-multiprotocol-session`，它必须在同一会话重新完成全部 ACL、运行中网络及转发、完整 58 条证据和资源回收。仅 MULTIPROTOCOL_SESSION_PASS、54/216/12/3、各正常退出码及进程退出 0 才关闭 A9-06e3b/E-225；失败保留固定脱敏诊断，不自动重试或强制清理。PR #272 保持 Draft、Assignee adui-dev、不合并。

## 2026-12-07 · A9-06e3b 实机验收关闭与 A9-06e3c1 独立连接故障证据候选

维护者提供的 Windows 验收日志：从 e69d9ea8 快进至 05cf1f2c，联合预检 11/11（90.8019ms）、生命周期 26/26（380.0461ms）、外部证据 11/11（124.3864ms），累计 48/48，零失败、取消、跳过；Gateway TypeScript、中文 577 文件、Vite+ 725 个格式文件与 542 个受检文件零警告/Lint/类型错误、Markdown 109 份、Git 差异检查通过。六文件格式提交 f05fd92e25da7963918bccffe75f422193a42fbe 已推送且远端核实。联合 Gateway 镜像按固定 linux/amd64 目标重新构建，22/22，构建 59.6 秒；镜像构建配置摘要 sha256:52ee6931626c700c9c85e1de66722a1c57aa55fc75b4e3ba605c95dfe3ed9411，原五镜像复用。实际联合采集输出 MULTIPROTOCOL_SESSION_PASS：6 服务、3 网络、3 份 Broker 文件验证、同会话 ACL PASS、授权交付 1、越权交付 0、探针移除、运行态网络成员及双栈转发禁用核验通过。三个来源各 18 批/72 样本，合计 54 批/216 样本/12 Tag/3 会话，三种液位质量 BAD/GOOD/UNCERTAIN，所有来源 COMPLETED/CLOSED、未隔离、零重试；Gateway、Broker 及三模拟角色退出码均为 0，资源与秘密回收成功，非生产限定为 true，命令退出 0。E-225 和 A9-06e3b 按实际证据关闭，额外日志原具体来源仍未知；不以该正常运行证明故障隔离或生产准入。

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

A9-07a 仅细化可信上行 Proposed 设计：登记、可信连接身份、服务端授权映射、唯一 Tag 所有者、持久会话 fencing、单次挑战、事务内水位/投影、启动代次及拒绝路径。按 ADR-0077 拆分 A9-07a～f；下一批离线纯逻辑 A9-07b 待明确确认，数据库、测试 PKI、实际网络和生产准入分别审批。当前不生成密钥、不建监听、不迁移数据库、不改变设备权限。 见 [ADR-0075](adr/0075-gateway-machine-identity-and-trusted-uplink.md)。

本批只变更 Markdown；已核对 ADR-0075/0074/0077、Core 采集契约、Lab 接收器、维护者日志与远端分支。设计不是实现，未执行机器身份、mTLS、持久事务及跨重启防重放测试。正式 Windows 文档检查待同步后执行 `pnpm run docs:check && git diff --check`，无需重复已通过的实验或构建镜像。

## 2026-12-07 · A9-07b 离线机器身份与可信批次决策候选

维护者 Windows 在 efc0d714 快进后执行 pnpm run docs:check 与 git diff --check，109 份 Markdown 通过，未出现命令失败；A9-07a 设计增量验收关闭，维护者批准 A9-07b 离线候选。

本批新增 30 项服务端用例，既有 Core 27 项未改。协作环境从最终候选 Git Blob 取回 Core 0c33e4ada553c1d6d49c2851e964ae545597681a、Server bff35304be5f144275ff02b1585c6589572a7d58、Server 测试 ae679b3d6b5ff5521c6e59dcfb96557d734f47e7 和原 Core 测试、Tag 目录，剥离类型声明后在隔离 JavaScript 环境实际执行独立等值/异常断言：Server 30/30、Core 27/27，累计 57/57，零失败。局部执行没有使用真实 Vitest/TypeScript 6/Vite+，不能替代正式工具链。容器实际 Node 22.16.0、TypeScript 5.8.3；GitHub 域名解析失败，无固定 pnpm/vp。实际 TypeScript 5.8.3 小型探针确认 Array.isArray 对 readonly 数组的元素类型收窄问题，候选已避免。尚未实际执行完整仓库构建、正式类型检查、Vite+、messages:check、docs:check 或 Docker；不报未执行项通过。

维护者增量验收须构建 Core 后运行 57 项正式测试并确认零失败/跳过，执行 Server 类型检查、中文、Vite+ 零警告、Markdown 和 Git 差异门禁。命令见 [HARNESS](HARNESS.md)。不需要因本批重新构建 Docker 镜像、重跑三协议真实实验或执行完整 ready。A9-07c 真实数据库回滚、并发撤销/换会话、唯一约束、启动互斥和未知提交对账仍待设计批准和验收。

## 2026-12-07 · A9-07b 正式验收关闭与 A9-07c1 持久化事务设计

维护者 Windows 首次快进至 721965ef 后，vp check --fix 在 Server 新增 Core 导出处报告 TS2724（552 个受检文件，1 错误、0 警告），因命令顺序先检查后构建而中断。调整为先 build:core、再 vp check --fix、再 build:core 后，正式 Vitest 5.1.1 共 57/57（Core 27、Server 30，1.41s）；Server 类型检查通过，Prisma 8 原生发射 FRESH_RUNTIME_CONTRACT_EMITTED，databaseAccessed=false，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，12 表/85 字段/36 CHECK/20 非主键索引/13 外键/119 注释不变。中文 587 个文件、Vite+ 735 个格式文件及 552 个受检文件零警告/Lint/类型错误、Markdown 109 份和 Git 差异检查通过，增量退出码 0。维护者随后正常 Hook 提交五文件格式调整 82e334b9289abc5aad9e6e716d0a14ec6a496c56 并推送；已核实远端 HEAD、父提交与五文件范围。测试日志来自提交前格式化工作区，不另称提交后独立 CI。E-229 和 A9-07b 离线专项按证据关闭。

A9-07c1 仅文档及新增 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md)：持久模型、唯一活动所有权、启动围栏、固定锁序、原子投影/水位/回执/审计、未知提交隔离对账均为提案。尚未修改 PSL、运行时、角色、数据库或镜像；未执行真实数据库操作、增量发射或并发专项。候选远端仅做静态核查，完整 Windows 文档检查待执行，不重复已通过的 57 项测试。

## 2026-12-07 · A9-07c1 关闭及 A9-07c2 离线增量契约候选

维护者 Windows 在 8bfda2bc 快进后通过 110 份 Markdown、Git 差异检查，增量退出码 0；vp check --fix 552 个受检文件零警告/Lint/类型错误。仅 ADR 格式化提交 2b5be452370588759271a9049b4dcfb8dfebcc5b 已推送，远端核对一致。A9-07c1 关闭，ADR-0080 保持 Proposed。

本批新增独立十表增量源及审核清单、130 中文注释、离线配置与发射入口。实际从候选 Blob 原文统计 10 表/88 字段/46 CHECK/22 非主键索引/12 外键；协作 JS 执行 15/15 局部断言，包含所有权唯一键、证书唯一性、版本复合外键、约束文本、中文注释、原表漂移及拟议权限。执行环境对 Node assert、深比较、结构克隆和文件读取作适配；结构替身不是实际 Prisma 发射，未运行原生 Node 测试入口、正式 Vite+ 或数据库。原正式契约源与初始注释未修改。Windows 验收命令见 [HARNESS](HARNESS.md)：必须完成正式 15 项测试、原有原生发射及候选独立发射；候选报告应为 GATEWAY_TRUST_CONTRACT_EMITTED、databaseAccessed=false、databaseWriteAdmitted=false，原存储指纹不变、独立候选指纹不同且完整发射 JSON 可审查。对象名称和数量比较不能替代原生键列、外键、CHECK 语义和权限验证，待实际报告审阅才关闭 c2。c3 真实 DDL、角色和标记变动仍需独立明确授权。

## 2026-12-07 · A9-07c2 首次正式增量验收失败及 E-230 修正候选

维护者 Windows 从 2b5be452 快进至 9af6d352：Core 构建、正式原生发射 FRESH_RUNTIME_CONTRACT_EMITTED（databaseAccessed=false，原存储指纹及 12 表/85 字段/36 CHECK/20 非主键索引/13 外键/119 注释不变）、正式 Node 专项 15/15（94.024ms，零失败/取消/跳过）、共享配置 11、中文 591、Markdown 110、Git 差异检查通过。Vite+ 741 格式文件通过，556 个受检文件零错误但两条警告，独立候选发射只有通用失败文案，退出 1；整体验收未通过。五文件格式提交 5ad02c1c228158840e8b426557524a152436e110 已推送并核实远端。

E-230 修正多余正则转义、显式确定性排序与脱敏阶段诊断；官方固定 CLI 增加其已文档化的全局 --json 标志，保持原有离线约束，返回 GATEWAY_TRUST_CONTRACT_EMIT_FAILED 及固定 stage、reasonCode、systemCode、officialDiagnosticCodes，不回显原始异常。实际协作 JS 适配断言 19/19、发射源码静态阶段覆盖 20/20；未执行正式 Node/Vite+/Prisma。已重新计算远端正式 PSL 和初始 SQL 源指纹与现有固定值一致，未取得 Windows 原生失败阶段，发射根因尚未确认。按 [HARNESS](HARNESS.md) 增量复验，要求零警告、19/19 与实际候选发射；若失败保留脱敏报告并停止。A9-07c2 与 E-230 保持待验收；不进入真实 DDL。

## 2026-12-07 · A9-07c2 第二次 Windows 复验与 E-231 修正候选

维护者从 5ad02c1c 快进至 e58187bb 后，Vite+ 741 个格式文件与 556 个受检文件零警告错误、正式 Node 专项 19/19（92.6433ms，零失败/取消/跳过）、共享配置 11、中文 591、Markdown 110 与 Git 差异检查均通过。独立候选报告 stage=CANDIDATE_REVIEW、reasonCode=null、systemCode=null、officialDiagnosticCodes=[]、databaseAccessed=false、databaseWriteAdmitted=false，退出 1。按实际脚本顺序，基准与候选固定 CLI 发射、源复核及声明哈希检查已完成，基准严格审核通过；失败发生在自有候选审核。E-230 两条警告和阶段诊断子项已通过，A9-07c2 整体未关闭。未见维护者提供本轮格式化提交或推送日志；核对远端 HEAD 仍为 e58187bb。

E-231 核对 Prisma ORM 固定 RC25 上游提交 e023771490d318a8586017871db80d4cc9f618d5：StorageTable 构造器不写零 CHECK 的 checks 属性，StorageTableSchema 声明其可选。新增 scada_gateway_ownership 无 CHECK，旧夹具强制空数组，旧审核器读取 undefined.length；按上游省略规则构造夹具，旧 Blob 实际复现 TypeError 与 null 原因码。修正仅接受固定清单期望零约束时的 checks 缺失或空数组，拒绝非数组、缺失必需 CHECK、名称漂移及缺失必需字段/主键/索引/外键。新候选 Blob 局部 JS 适配断言 22/22，旧故障同夹具对照复现、新审核返回十表；Node 断言、深比较、克隆及读取采用适配替身，不冒称正式工具链。尚未直接读取维护者实际发射 JSON；Windows 22/22、Vite+ 零警告及 GATEWAY_TRUST_CONTRACT_EMITTED 待复验。原正式契约、候选 PSL、注释、角色、依赖及数据库均未修改。候选通过后需提供同次 baseline/candidate contract.json 及 review.json，以审查原生主键列、索引唯一性、复合外键作用域和 CHECK 表达式；详见 [HARNESS](HARNESS.md)。真实 DDL 仍独立审批。

## 2026-12-07 · A9-07c2 正式离线发射通过及剩余语义审核

维护者从 e58187bb 快进至 cd2ab85a，Windows Vite+ 741 个格式文件与 556 个受检文件零警告、Lint 和类型错误；正式 Node 22/22（106.1688ms，零失败/取消/跳过）；共享配置 11、中文 591、Markdown 110、Git 差异检查通过。实际独立候选发射 GATEWAY_TRUST_CONTRACT_EMITTED，baselineStorageHash=9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，candidateStorageHash=2d92a256136a7a5eba77d08a936fe85e66c1d1632d43bbb759f00b5ddf3d41de，addedTables 十项与批准清单一致；sourceReview 10/88/46/22/12，commentCount=130；permissionPreview=PROPOSED，directRuntimeTableGrants、existingObjectGrants、grants 均为空，historicalDeleteAdmitted=false，databaseAccessed=false、databaseWriteAdmitted=false，最终退出 0。维护者正常 Hook 提交 46b62b9aec29eaf1b66a5ea55b9179f5d48ec540（三文件仅格式，46 增/15 删）并推送；已核对远端 PR #272 HEAD、Draft 与 Assignee adui-dev。E-230/E-231 关闭。

本次取得真实发射与对象清单核验通过证据，尚未取得本机 .artifacts/gateway-trust-contract-1KsPwn 中的 baseline/contract.json、candidate/contract.json 与 review.json 原文；日志仍为 nativeSemanticReviewRequired=true，不将名称/数量通过替代实际键列、类型、复合外键、CHECK 表达式审查。A9-07c2 发射门禁关闭，整体语义门禁待补证。按 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 第十节准备 c3a 隔离环境方案，纯文档，无新代码、SQL、角色、迁移或真实数据库操作；c3b 以后必须在原生语义审核完成并取得独立授权后实施。

## 2026-12-07 · A9-07c2 实际原生存储语义终审

维护者 Windows 09d8d0ed：docs:check 110 份、Git 差异检查及退出码 0。上传同次实际发射 ZIP，三个文件 CRC 和 JSON 无重复键检查通过；报告仍为 GATEWAY_TRUST_CONTRACT_EMITTED、nativeSemanticReviewRequired=true、databaseAccessed=false、databaseWriteAdmitted=false。原十二表和命名空间深比较相等，候选新增十表；原 roots/领域模型逐项相等。Python 标准库独立读取原生 JSON，协作 JS 从当前仓库 PSL 与 inventory 构造预期完整结构，六类分项及总 SHA-256 比对全部一致：88 列、10 主键、22 索引（12 唯一）、12 外键、46 CHECK、独立 uniques 为空。12 个外键实际目标有序主键/唯一索引、字段类型参数、显式索引及 restrict 动作核验通过。实际 ownership 省略 checks，与 E-231 固定 RC25 行为一致。仓库中文注释固定语句 130/130，无重复或缺失，未验证数据库元数据。

独立审核完整摘要 e80915ce7498a89ee3c4c5e3c94ef533b374d6edd0844c030074f571fe0a6bb5；原始证据、分项哈希、规范化规则及事务剩余边界见 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 第十一节。本次不是重新运行 Prisma 发射、正式 Vite+、真实 PostgreSQL 或重新计算 Prisma 自身 storageHash；无上传声明文件，本轮不独立复验声明。先前正式 22/22 证据保留。关闭 A9-07c2 本次实际存储语义及 c3a 文档验收；不关闭实际权限、真实约束执行、有效质量、跨表事务和编码专项。下一步 c3b 固定离线规划及隔离目录身份设计，实际规划器、数据库、角色及 marker 未执行或改变；不自动建表。

## 2026-12-07 · A9-07c3b1 规划输入门禁候选

协作容器 Node 22.16.0 实际执行三份新 MJS 的 node --check 和 node --test scripts/gateway-trust-plan-review.cases.mjs：8/8（118.708704ms），零失败、取消或跳过；覆盖目录参数及路径/换行/额外参数拒绝、真实 SHA-256、空/超限/篡改文件、目录/缺失文件、伪造报告及固定脱敏阶段、实际无参数 CLI 退出 1。使用真实上传 ZIP 的三份原始文件直接运行最终纯审核函数，得到 10/88/10/22/12/46，完整语义摘要 e80915ce7498a89ee3c4c5e3c94ef533b374d6edd0844c030074f571fe0a6bb5；三个文件各追加一个字节均拒绝，真实 Linux 符号链接拒绝。五份仓库源摘要使用远端原文独立计算并与固定基准摘要交叉核对。源/测试/CLI 本地 Git Blob 分别为 79252d34a7684db961a36edee3a6d49f53b39dd1、caece0630698dabfcdf43e79329b50a16513b515、91cc78b980f8b2fffdf162c2ca7f877dbd7baea7。

受协作环境无法解析 GitHub/npm、缺固定 pnpm/Vite+/Node 24.18.0 的限制，未在完整仓库执行实际八文件 CLI 成功路径或全仓检查；Windows 按 [HARNESS](HARNESS.md) 复验。未运行 Prisma 规划器或真实 DB，未生成迁移包、声明、ref、标记或授权；inputFingerprint 为输入摘要而非迁移计划指纹。

## 2026-12-07 · A9-07c3b1 离线迁移图候选局部验证

已复核固定 ORM RC25 的起点解析、配置 migrations.dir、迁移包 manifest/ops、快照格式及原生双部分哈希算法。协作 Node.js 22.16.0 实际执行 node --test scripts/gateway-trust-plan-review.cases.mjs scripts/gateway-trust-plan-package.cases.mjs：12/12（148.300084ms），零失败/取消/跳过。原 8 项输入回归保留，新 4 项覆盖有序操作哈希、起止指纹、篡改、重算哈希后的非新增/数据/空操作拒绝、独立迁移图、快照漂移、额外文件、placeholder 及 ref 拒绝。使用 Node 原生断言、文件系统及人工迁移包替身，不等于官方规划通过。三份变更 MJS 语法检查通过；配置源码经 module stdin 语法检查（Node 22 普通 --check 不接受 .ts），未做 TypeScript 类型检查。五份候选代码 Git Blob 与局部实测/语法检查原文一致。

协作环境无固定 Prisma CLI/pnpm/Vite+，外部 npm Registry/GitHub DNS 不可用；不宣称实际规划、声明文件检查、Windows 完整质量链或 PostgreSQL 事务已完成。原实际三份已审阅 JSON 字节指纹再次一致。新增 CLI 在固定版本 --help 后生成独立本地基线与增量边，实际 ops.json、migration.ts、配对快照和官方输出须由维护者本机生成并再审查，详见 [HARNESS](HARNESS.md) 与 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md)。未执行真实 DDL/DML、ACL、签名、marker 更新或数据库访问。

## 2026-12-07 · A9-07c3b1 增量操作范围及 SQL 候选验证

协作 JS 环境使用新增审核函数原文和深比较/断言适配运行五组回归，5/5 通过，覆盖正常范围、数量相等的重复与替换、原表漂移、索引列与唯一性、外键动作及列顺序、依赖顺序、额外步骤与参数及伪装建表。未运行 Node 原生文件级测试、正式 Vite+ 或固定 CLI，新增仓库 Node 回归五项待 Windows 执行；累计预期 17 项。测试是手工构造操作夹具，不是实际 Prisma 规划包。44 个操作是固定源码推导预期，非实际生成物统计。建表 SQL 正文、前后检查查询、完整 migration.ts 和官方输出仍待实际产物复审。数据库访问和写入均未开放。

## 2026-12-07 · A9-07c3b1 Windows 正式增量与原生规划实测

维护者提供 1023c273 拉取后的实际 Windows 日志：Node 专项 17/17（169.4742ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端，中文 598 个文件；vp check --fix 与 vp check 均为 563 个受检文件零警告/Lint/类型错误，最终 748 个文件格式正确；Markdown 110 份、Git 差异检查通过，累计命令退出码 0。未获得格式化后工作区独立 Git 状态，不把日志扩展为额外提交的完整质量链证明。

同次固定原生规划实际成功（退出码 0），目录 gateway-trust-plan-vnYGIk。基线 20261207T0344_gateway_trust_baseline 共 46 操作，增量 20261207T0344_gateway_trust_delta 共 44 操作；deltaScope 的 tableCount=10、operationCount=44、indexSqlCount=22、foreignKeySqlCount=12，与预期相符。inputFingerprint=288c53747887a12eabfda0feca711c990fe440853d7aa3519b7c0a85bdb6db43，增量 migrationHash=d3b67f7a26e2d0855cb9ec169f46a0c7fb39e23cb29689586571db9f00da44d6，packageFingerprint=2f0d0855be29560bf8875c6c3c418e8b2de51743d5dab6377e2355738cff109e。协作 Python 标准库按生成器字段顺序从维护者控制台报告独立复算 packageFingerprint，完全一致；未取得原始包字节，不将报告摘要自洽性当作实际文件或完整 SQL 语义审核。

nativePlannerInvoked=true、planGenerated=true、packageSemanticReviewRequired=true、plannerOutputReviewRequired=true、tableDdlReviewRequired=true、prePostcheckReviewRequired=true、planAdmitted=false、databaseAccessed=false、databaseWriteAdmitted=false。输入、生成及对象范围专项通过，完整语义审批仍待实际生成物；不重复已通过的测试或重新生成同一包，不提供数据库执行许可。

维护者授权集中合并已验收的非生产代码。PR #263、#264、#267、#268 已分别合入 main，合并提交为 32998527、70fc4373、88efbb50、0f61746a；四次合并文件树均与对应远端验收分支完全一致。#272 离线候选代码合并与数据库操作准入明确分离，尚未完成的真实事务、安全及生产专项照常保留。

## 2026-12-07 · A9-07c3b1 实际迁移包语义终审通过

维护者上传同次 gateway-trust-plan-vnYGIk.zip，十九份文件 CRC 通过；独立 Python 检查脚本实际退出 0。两原始契约和快照完整 JSON 一致、原存储完整保留、十表语义摘要与第十一节既有批准值一致。十项包文件 SHA-256、两条边原生 migrationHash、两份官方输出及 packageFingerprint 复算通过。基线 46/46、增量 44/44 SQL 及生成 TypeScript 词法序列完全匹配；22 表、173 列、22 主键、82 CHECK、42 索引、25 外键，178/178 前后检查查询、参数及期望匹配；官方输出零诊断、未应用语句，原生声明哈希匹配。没有执行任何生成迁移或 SQL，未做实际 PostgreSQL 类型/目录/权限验证；建表 postcheck 仅验证存在，真实 Lab 验收仍需完整目录语义。详见 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 11.7。本次离线语义审核通过，不改变 planAdmitted=false，不授予数据库执行权。

## 2026-12-07 · A9-08 S7 与 EtherNet/IP 固定回环候选局部实测

协作 Node.js 22.16.0 实际执行 node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/plc-lab.cases.mjs：19/19，零失败、取消、跳过（3351.731208ms）。通过真实本机 TCP 连接的自有独立模拟报文夹具，覆盖双协议正常握手/连续两次分片读取、错误会话标识/状态/量程/超长响应、错误握手、静默超时、主动关闭、取消与并发拒绝，以及任意 profile 拒绝和未连接关闭。驱动 Git Blob 64261ffb2083bd3bb9f214adeae6303231199ac7、测试 8aa4a98cf1329e38f2c0c28f5a74c108ae9bc0ac 已与实测文件 git hash-object 一致。

该实测使用固定自有协议报文子集夹具，不是标准符合性认证或第三方 PLC 互操作测试。未安装 pnpm 固定工具链和项目依赖，未运行正式 Vite+、TypeScript、完整 Gateway、注册表新增回归或 Docker；配置、脚本、目录和注册表属于待集中验收候选。未改变已有三协议 Docker 来源或连接真实设备，不开放现场网络/写入，不执行数据库操作。

## 2026-12-07 · A9-08 正式增量验收关闭及 A9-09 遥测协议实验候选

维护者 Windows 在 PR #273 工作区实际完成 Gateway 129 项（127 通过、0 失败、2 个既有平台专项跳过，其中 S7/EtherNet/IP 19/19）、Gateway 类型检查、共享配置 11 个消费端、中文文案 601 文件、Vite+ 751 个格式文件/566 个受检文件零警告错误、110 份 Markdown 和 Git 差异检查。维护者格式提交 304296ea 已推送；实际差异仅三个文件格式调整。PR #273 经授权 Squash 合入 main 33cc2c0b，验收与合并文件树一致。远端无独立 CI 运行记录。只关闭本机固定协议实验，不提升生产准入。

协作 Node.js 22.16.0 实际执行 node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/telemetry-lab.cases.mjs：28/28、零失败、取消、跳过（3246.698166ms），两份源码语法检查通过。固定真实回环 TCP/UDP 夹具独立构造响应，DNP3 CRC 金样以独立正向位序计算生成，覆盖两次读取、TCP 分片、CRC/标识/IIN/质量/量程/对象/长度异常、NaN、静默、取消、并发、关闭与序号耗尽；驱动 Git Blob 78ab3a1279ed1d741af3d79b39b8c0fa3b7c4fda、测试 66fc4de987eda85646c17eeaf90483415955c664 与实际测试文件一致。未运行固定 pnpm/Vite+、完整 Gateway 注册表及 Host、正式类型检查、真实 Docker、独立第三方模拟器、厂商设备或生产安全验收。

Windows 增量：`pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。新增 28 项协议及 1 项注册表回归，预期综合 158 项（156 通过、2 既有跳过、零失败），以实际日志为准。无需重复数据库迁移、依赖安装或既有三协议 Docker 验收。

## 2026-12-07 · A9-09 正式增量验收关闭及 A9-10 外围协议离线候选

维护者 Windows 实际完成 Gateway 158 项（156 通过、0 失败/取消、2 个既有平台专项跳过，其中 DNP3/BACnet/IP 28/28 与新增注册表通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 604 文件、Vite+ 754 个格式文件/569 个受检文件零警告错误、110 份 Markdown、Git 差异检查。远端格式提交 eb51a7f6 仅两个文件排版调整，经明确授权 PR #274 Squash 合入 main 7cea0a30，验收与合并文件树一致。无独立远端 CI 运行证据。A9-09 固定回环协议实验关闭，不提升生产准入。

协作 Linux Node.js 22.16.0 实际执行 node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/peripheral-lab.cases.mjs：首次 31/32（认证字段偏移错误），修正后 32/32、0 失败/取消/跳过（157.218435ms）。独立 Python 正向位序 CRC 与 cryptography AES-CFB / 标准库 HMAC 生成金样；覆盖合法请求与响应、有效 CRC 的错站/功能/字节数/范围、异常长度、真实 HMAC 与 AES 密文逐字比对、已认证的错误 PDU/OID/请求 ID/状态/引擎时间/引擎 ID/降级/数值、密文与认证字段篡改、旧报文、不同会话、盐字段唯一性、会话上限、取消、关闭及并发拒绝。三份 TS 和 MJS 语法检查通过。TypeScript 5.8.3 采用实际可用 Node 类型声明、等价共享 Sample 类型及当前相同只读接口的局部严格检查退出 0；首次路径无 Node 类型，修正为实际安装路径后通过，非仓库固定 TypeScript 6。实测 Blob：RTU c12a657924377133d6ad61750a086d03ba6a6b74、SNMP 22119d81a6e18535b3514c7d63107aa826cab842、驱动 980261531d06e470acd372b5c2b64bcee9ebdda1、测试 47f068c465bc81d9479f6e28bbbaf87b791002c8。四份与远端候选 Blob 一致。尚未实跑完整 Registry/Host、新增两项装配测试、仓库固定 pnpm/Vite+、正式类型、中文/文档或真实串口/网络。

离线固定会话不是完整 SNMPv3 USM：不实现实际 UDP、远端权威引擎发现、150 秒动态时间窗、真实密码到本地化密钥、跨重启防重放或 VACM。RTU 未实现串口驱动、波特率/奇偶、总线 t1.5/t3.5 时序、迟到帧和真实物理设备互操作。不得将本批登记为现场设备支持或真实设备身份认证；不改变已有三协议 Docker、共享 Core、正式发布拒绝、生产上行或数据库权限。后续串口/SDK、外部模拟设备及实际部署须独立验收。

Windows 集中增量：`pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。原 Gateway 158 项，新增 32 个报文与生命周期专项及 2 项注册表/共享 Host，预期 192 项（190 通过、2 既有平台跳过、0 失败），以正式结果为准。无需依赖重装、数据库迁移或重复已通过的 Docker 专项。

## 2026-12-07 · A9-10 正式增量验收关闭及 A9-11 电力协议候选

维护者 Windows 在 PR #275 实际完成 Gateway 192 项（190 通过、0 失败/取消、2 个既有平台专项跳过，其中 RTU/SNMPv3 离线 32/32 及新增 Registry/Host 两项均通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 609 文件、Vite+ 759 个格式文件/574 个受检文件零警告错误、110 份 Markdown 及 Git 差异检查。远端格式提交 1a7651050a9b1dc99ecd1f1fdfcbb044ceb2525a 仅五文件排版调整；经维护者明确授权 PR #275 Squash 合入 main 6acb584f78dd784235640edcc8f88fc159027db4，合并与验收文件树一致。无独立远端 CI 检查记录。E-232 正式离线复验关闭，不提升生产、真实串口或 SNMPv3 网络准入。

协作 Linux Node.js 22.16.0 实际执行 node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/power-lab.cases.mjs，35/35、0 失败/取消/跳过（4707.984773ms），三份 TS/MJS 语法检查通过。其中 IEC 104 17 项包含真实回环 TCP 分片、两次递进采样及独立 S 帧确认计数、错收发序号/COT/地址/类型/质量/范围/NaN/声明长度、错误启动、静默、对端关闭、取消、主动关闭、并发拒绝、64 次采样及配置拒绝；IEC 61850/MMS 18 项为独立 Python BER 拼接/struct 浮点金样逐字比对、调用标识/服务/数据类型/指数宽度/访问失败/长度与非法值拒绝、固定对象和只读服务门禁、离线生命周期。TypeScript 5.8.3 使用本地实际 Node 类型声明、等价共享 Sample 类型与同形只读接口的局部严格检查退出 0；未执行正式仓库 TypeScript 6。实际测试文件的 Git Blob：IEC104 2b2fc2b88fa5cf07e2961a66dc0326c47cf174d7、MMS 2ea17806e719db64db73af3619d8c000369c6b69、测试 6c3b8de359919b862bf43f008a0d691deab19e60，已与候选远端 Blob 一致。新增 Registry 与 Tag 目录测试待正式 Windows 执行，未运行完整 Gateway、Host 实际联合采集、固定 pnpm/Vite+、中文/文档检查、真实 Docker 或第三方互操作。

IEC 104 仅验证固定请求/响应与 S 帧确认的实验路径，不支持一般异步自发上报、全量总召、动态链路窗口、TESTFR/STOPDT 完整状态机、远端设备认证或 IEC 62351；关闭仅销毁实验 Socket。IEC 61850 未实现 RFC 1006/TPKT、COTP、ACSE、MMS 真实关联、在线模型发现、报告、SCL 导入、GOOSE/SV 或真实设备质量/源时间映射，不能登记为实际 IEC 61850 网络接入。两种驱动未验证第三方模拟器、厂商设备、Docker 或现场互操作；不增加第三方依赖及锁文件，不改变三协议 Docker 联合实验、生产可信事务、发布门禁、设备权限或数据库。

Windows 集中增量：`pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。原 Gateway 192 项，新增 35 项协议专项及 1 项 Registry/目录回归，预期 228 项（226 通过、2 个既有跳过、0 失败），以实际日志为准。无需重装依赖、迁移数据库或重复已通过的 Docker 专项；固定回环端口占用时停止，不终止未知进程。

## 2026-12-07 · A9-11 正式增量验收关闭及 A9-12 Sparkplug B 与设备模板候选

维护者 Windows 在 PR #276 实际完成 Gateway 228 项（226 通过、0 失败/取消、2 个既有平台专项跳过，其中 IEC 104/MMS 35/35 及新增 Registry 1 项通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 613 文件、Vite+ 763 个格式文件/578 个受检文件零警告错误、110 份 Markdown 及 Git 差异检查。远端格式提交 29980961dab6f51f512a3a8905c1250df2695a72 仅五文件排版调整；维护者明确授权后 PR #276 Squash 合入 main 2759a6a591b37c464914c4ccba2cec9b2bbd727d，验收与合并文件树一致。无独立远端 CI 检查记录；仅关闭固定回环/离线实验。

协作 Linux Node.js 22.16.0 实际执行 node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/sparkplug-lab.cases.mjs，最终 22/22、0 失败/取消/跳过（139.382658ms）；独立 Python google.protobuf 动态 proto2 描述符按公开字段编号生成正负向字节金样，另用 BigInt 独立编码器验证序号回卷和旧时间重放。初版负向夹具修改了 bdSeq 字段标识而非值，审查后替换为独立生成的五种出生异常金样并复验，记 E-233。局部 TypeScript 5.8.3 使用真实可用 Node 类型、等价共享 Sample 类型及实际同形只读接口，严格检查退出 0，不等同正式 TypeScript 6。已测试源码/测试 Git Blob：frame 103a3c3c1fb3b715748e1a6214946ab4bb2b163f、driver 0ac47164be39bb57593a657a544d40406344800c、test 000cf004d8a8c2094268b32df295393bd5315c1c，与远端候选一致。新增四项 Registry、15 模板目录一致性/冻结/白名单、四离线来源共享 Host 回归尚未实际执行；完整 Gateway、固定 pnpm/Vite+、中文/文档检查、真实 Broker 和厂商互操作待正式验收。

本批是应用层固定 Sparkplug B 子集，不接入真实 MQTT Broker、Will、STATE、重生命令、复杂多设备、完整 Protobuf/Sparkplug UDT Template、一般别名发现或持久防重放。死亡处理的 BAD/null 是共享采集质量保守投影，并非平台 STALE 端到端验收。固定模板是 Gateway 研发配置目录，不是厂商设备库、用户可编辑模板、真实设备连接许可或 Sparkplug UDT 数据类型；同协议 local/docker 共享原有实验 Tag，不保证同时作为两个独立实例装配，跨协议或同协议实例化仍需显式映射审核。保留三协议 Docker 已验收事实，未扩展真实网络、串口、控制、写入、生产身份或可信事务，未新增依赖及锁文件。

Windows 集中增量：`pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。原 228 项，新增 22 个独立离线专项及 4 个 Registry/模板/Host 回归，预期 254 项（252 通过、2 既有平台跳过、0 失败），以实测为准。无需重装依赖、迁移数据库或重复既有 Docker 专项。

## 2026-12-07 · A9-12 正式增量验收关闭及 A9-13 扩展协议联合采集候选

维护者 Windows 在 PR #277 实际完成 Gateway 254 项（252 通过、0 失败/取消、2 个既有平台专项跳过，Sparkplug B 22/22 及 Registry、模板、四来源 Host 4/4 全部通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 617 文件、Vite+ 767 个格式文件/582 个受检文件零警告错误、110 份 Markdown 及 Git 差异检查。远端 f448aafaabbb952a261161005d683b1331d61344 六文件仅排版调整；维护者明确授权后 PR #277 Squash 合入 main b5a437a41ad2038d449d45b1128cf15967f67ed1，验收与合并文件树一致。无独立远端 CI 记录；E-233 固定离线范围正式复验关闭，不提升真实 Broker、设备或生产准入。

协作 Linux Node.js 22.16.0 局部实际测试：新增两个 MJS 文件 node --check 通过；最终 node --experimental-strip-types --disable-warning=ExperimentalWarning --test --test-name-pattern='^扩展协议' apps/gateway/test/expanded-lab.cases.mjs 执行 11/11，0 失败/取消/跳过（1386.651009ms）。包含非法启动参数、TCP/UDP 绑定冲突及先前监听回收、非法报文拒绝不污染健康来源、异常预算耗尽回收、九来源直接实际驱动并发采样正常场景和五种独立旧响应重放场景；核对五个实际监听收到的步骤及重放计数、子进程退出和所有固定端口实际重新绑定。两个新增文件实测 Git Blob：模拟器 e87e56c5775e261f5d8a0d31050feb1c710b0ce7、测试 03401d84ad91865844c6c74384f7927b3438b5f3。局部目录使用此前已经实测的实际驱动源码，S7/ENIP 与 RTU wire Blob 同 main，其余已逐文件核对为此前 Windows 格式调整（去空白/尾随逗号比较一致）；不是完整仓库工作区。首次错误地使用负向名称正则 ^(?!共享 Host)，导致六项正式 Host 用例仍加载不存在的本地仓库模块：10 项通过、6 项因模块缺失失败；改为正向选择本地实际测试，并补一项异常预算测试后 11/11。六项 Host/Registry/模板/Core 集成仍待正式仓库执行，不宣称通过。

A9-13 新增独立有限 Node.js 模拟器进程 apps/gateway/lab/expanded-lab-simulator.mjs，严格绑定 127.0.0.1 的 S7、EtherNet/IP、DNP3、IEC 104 四个 TCP 固定高端口及 BACnet/IP 一个 UDP 固定端口。仅接受明确确认参数及 normal 或一个固定协议故障标识；固定报文金样独立于驱动编码器、只允许每个协议一轮两次读取及必要启动/接收确认，不提供真实设备配置、控制、写入或任意输入解释。TCP 限单次会话、256 字节接收预算、5 秒空闲；UDP 锁定首个合法本机对端端口；每来源最多四个拒绝事件，超额实验关闭；进程 30 秒有限寿命、IPC STOP/断连及信号清理。第二次读取可单独重放第一次合法响应，验证响应标识或序号不匹配导致拒绝。IPC 就绪、步骤、拒绝及关闭报告独立计数，清理成功与运行成功分别表达；启动冲突只回收本进程资源，不干预其他进程。联合测试使用五种实际回环网络驱动及 Modbus RTU、SNMPv3、IEC 61850/MMS、Sparkplug B 四种实际离线驱动。新增六项完整共享 GatewayAcquisitionHost/Registry/版本模板/Core 集成候选：正常九来源各两批共 18 批，逐个网络来源第二次读取故障时仅该来源保留第一批、其他八来源各两批共 17 批；逐项断言快照、增量、Tag、值、质量、源时间、会话独立性、终态、无重试及关闭。

当前为项目自有固定本机模拟器及离线实验，并非独立第三方厂商模拟器、真实设备或完整协议栈。仅两次采样，不支持持续生产采集；30 秒与四拒绝预算是实验保护而非生产 SLA。五种真实回环驱动与四种离线驱动共同测试不等于十二协议同一运行会话；原三协议 Docker 实验入口保持不变。故障拒绝新样本不等于平台 STALE/BAD 端到端投影已验收；Host 集成、全量 Vite+、正式类型、中文文案、Markdown、真实 Docker/第三方设备及 Windows 手工信号关闭未在协作环境运行。禁止现场地址、写入、控制、生产可信上行或数据库权限扩大；未新增第三方依赖、锁文件、共享 Core Schema 或 React/Vue 契约变更。

Windows 集中增量：`pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。test:gateway 原 254 项完成并退出 0 后串行启动扩展专项 17 项，避免同端口测试文件并行争抢；预期两个汇总分别 252/254（2 个既有跳过）及 17/17，合计 269/271、零失败，以正式日志为准。独立排查 `pnpm run test:gateway:expanded`；手工独立模拟器可运行 `node apps/gateway/lab/expanded-lab-simulator.mjs --confirm-expanded-lab normal`，30 秒自动结束；不得与 Gateway 综合测试同时运行。无需重新安装依赖、迁移数据库或重复既有 Docker 专项。

## 2026-12-07 · A9-13 正式增量验收关闭与 A9-14a Sparkplug B MQTT 5 只读接收候选

维护者 Windows 在 PR #278 完成原 Gateway 254 项（252 通过、0 失败、2 个既有平台跳过），扩展协议联合专项 17/17（含六项共享 Host/Registry/模板/Core 联合回归），合计 269/271、0 失败/取消；Gateway TypeScript、共享配置 11 个消费端、中文文案 619 文件、Vite+ 769 个格式文件/584 个受检文件零警告错误、110 份 Markdown 与 Git 差异检查通过。远端格式提交 1bebc299c6633200411d9ca80c8d82639c4c7a5f 两文件排版差异已审查；维护者明确授权后 PR #278 Squash 合入 main b199f0c9c3d7eee29641b866ed7b8607c3695dee，合并与验收文件树一致。无独立远端 CI 记录。E-234 的六项正式 Host 复验完成，关闭固定本机联合实验，不提升现场或生产准入。

协作 Linux Node.js 22.16.0 在局部目录实际执行 `node --experimental-strip-types --disable-warning=ExperimentalWarning --test --test-name-pattern='^Sparkplug B (接收|订阅)' apps/gateway/test/sparkplug-mqtt-lab.cases.mjs`，9/9（285.57983ms）、0 失败/取消/跳过，含七项接收状态、两项 SDK 接口替身订阅用例（Socket 实际释放）；实测候选测试 Blob 61584f0fc845b924a602836ffbb0aa4634bdb0fd，接收 f4a1b7e7177a2938b5ddb429f1c636e799b62a12、订阅 77e93fd1be363625f91914563fd5c7b2e76f2500、Sparkplug 门禁 11545ff7be8f494ee489d63a6f1c9f810dddb5fa、接收装配 4f83b86890c47a61fadfd1367429be3cbf8fc55f 与远端候选一致。既有 Sparkplug 离线测试 22/22（289.019339ms），使用此前验收前的格式版本驱动和测试源码、当前候选门禁；不冒称完整主线复跑。新旧 MQTT/Sparkplug TS 与新 MJS 语法检查通过。已审查固定 MQTT.js v5.17.0 源码的 subscribe 数组、SUBACK、manualConnect 接口；新增两项真实 SDK/TCP 固定对端测试（CONNECT、五主题 SUBSCRIBE、完整/拒绝 SUBACK、Protobuf PUBLISH、死亡 QoS 1 PUBACK）尚未执行：协作环境未安装锁定 mqtt SDK、固定 pnpm/Vite+，不能直接验证正式类型或实际 Broker。原 MQTT 接收/订阅正式回归、Registry/模板、完整 Gateway、配置、中文与文档待 Windows 验收。

本轮是 Sparkplug B 的 MQTT 传输候选，不是完整 Sparkplug 3.0 Host 实现或成熟第三方设备互操作验收；固定 TCP 报文对端不是通用 Broker，不验证实际 Broker ACL、Will 自动发布、STATE、第三方 Edge Node 或 TLS。现有 Mosquitto 实验镜像已登记的 22 项风险不改变、未启动该镜像；独立安全 Broker 的实际运行、身份隔离、控制消息拒绝及真实 Edge Node 互操作留待专项。Modbus RTU 真实串口、SNMPv3 网络、IEC 61850 MMS 关联及其他厂商设备互操作仍待 A9-14 后续。无新增第三方依赖及锁文件、无真实设备/生产权限、无 Core Schema、数据库或双端 UI 改动。

Windows 集中增量：`pnpm run test:gateway && pnpm run test:mqtt:receive && pnpm run test:mqtt:subscription && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。新增 11 项归入既有 Gateway 第一组（原 254 项 +11），第二组扩展实验 17 项保持串行；预计 282 项（280 通过、2 个既有平台跳过、0 失败），实际日志为准。另两项既有 MQTT 受影响测试入口预计 12/12 与 7/7，必须实际运行。仅定向排查使用 `pnpm run test:gateway:sparkplug:mqtt`，无需重复执行已有扩展实验或旧 Docker 专项，也无需重装依赖或数据库迁移。固定 TCP 18884 占用时停止并报告，不结束其他进程。

## 2026-12-07 · A9-14a 正式验收关闭与 A9-14b1 独立 Broker 设计

维护者 Windows 在 PR #279 完成 Gateway 第一组 263/265（2 个既有平台专项跳过）、扩展专项 17/17，累计 280/282、0 失败/取消；新增 Sparkplug MQTT 专项 11/11（含两项真实 MQTT.js/TCP），原 MQTT 接收 12/12、订阅 7/7，Gateway TypeScript、共享配置 11 个消费端、中文文案 622 文件、Vite+ 772 个格式文件/587 个受检文件零警告/Lint/类型错误、110 份 Markdown 和 Git 差异检查通过。维护者格式提交 f4f323808e34888fbaa260866a05e9c0a996580b 七文件排版差异经审查未发现逻辑或断言变化；明确授权后 PR #279 Squash 合入 main d860b665b4794f0e8561458ce7d49778f3b14210，文件树 556a350c4a88847362b2d6a7815d48b8a5ae7b14 与验收 HEAD 完全一致。A9-14a 固定回环接收实验关闭，不代表实际第三方 Broker、Will、ACL、Edge Node 或生产采集通过。

A9-14b1 仅文档。GitHub 官方 Release API 返回 CE 2026.5、RBAC 4.6.20 两个正式发行的 zip 名称、字节长度、SHA-256 元数据与 UTC 发布时间；固定源码中的 Apache-2.0 LICENSE、构建配置及 SDK 4.52.0/4.4.0 已核对。具体证据、权限矩阵及 SP-B01～08 见 [ADR-0081](adr/0081-sparkplug-independent-broker-lab.md)。未下载归档、未执行 Java、Docker、SBOM、安全扫描、真实 ACL/Will 或任何正式工具链；文档增量等待维护者执行 pnpm run docs:check、vp check 和 git diff --check。无运行代码变更，不重复 A9-14a 已验收 Gateway 回归；生产准入与旧镜像风险边界不变。

## 2026-12-07 · A9-14b1 验收关闭与 A9-14b2 发布及归档门禁候选

维护者 Windows 在 PR #280 实际完成 Vite+ 773 个格式文件/587 个受检文件零警告、Lint 与类型错误、111 份 Markdown 及 Git 差异检查。远端 80e06341 仅 ADR-0081 三个表格排版调整；经明确授权 Squash 合入 main 897e553a，文件树 7ea44adbc173f85ee630ccb67b467086de2531d8 与验收提交完全一致。A9-14b1 文档与选型阶段关闭，ADR 保持 Proposed。

协作 Linux Node.js 22.16.0 实际运行两个新增 Node 原生测试文件：14/14、0 失败/取消/跳过（3089.221642ms），其中 Edge 10 项、归档 4 项；五份 MJS 语法检查通过，本地源码与远端候选 Git Blob 完全一致。原中文检查器在隔离五份候选源码与空配置占位目录实测通过（11 文件含占位），并非全仓中文检查。已核对 MQTT.js v5.17.0 client.ts 的 manualConnect、publishAsync、endAsync 与强制销毁路径。SDK 替身使用真实未联网 Socket 清理；未安装固定 SDK、pnpm/Vite+，未执行真实 Broker、实际发行 ZIP 正向摘要、Docker 或完整工具链。归档负向测试使用实际 SHA-256 运算，拒绝同尺寸伪造数据。固定 JRE/OCI 安全、RBAC、broker-docker、实际独立 internal 网络及 SP-B01～08 均待开发验收，无公开运行命令，旧 Mosquitto 风险接受及生产准入不变。

Windows 集中增量：`pnpm run test:sparkplug:edge && pnpm run test:sparkplug:broker:artifacts && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预计 Edge 10/10、归档 4/4；以实际日志为准。不重复既有 Gateway 或 Docker 回归。

## 2026-12-07 · A9-14b2 首批验收及固定发行包本地取证与 RBAC 候选

维护者 Windows 在 PR #281 实际完成 Edge 10/10、归档 4/4，均零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 627 个文件、Vite+ 778 个格式文件及 592 个受检文件零警告/Lint/类型错误、111 份 Markdown 和 Git 差异检查通过。维护者格式提交 000644b7529a892dcaa5a7aa7824ab65d711ac31 三文件差异已审核；明确授权后 PR #281 Squash 合入 main 06ded5a3a05866d485a42c90be85f307997b5089，文件树 dbba4b3574d6328ec45e9229bff4b829d965159e 与验收提交一致。仅关闭首批发布生命周期及归档负向门禁，不重复既有专项。

本批在固定 `.artifacts/sparkplug-broker` 增加实际本地 ZIP 取证入口；显式确认、不接受路径或版本参数、不自动下载，拒绝目录/链接/联接/硬链接及长度漂移，有界读取前后复核文件身份、关闭描述符后复用已验收 SHA-256 门禁。双包匹配仅证明本次读取字节，后续使用必须重新绑定同一不可变内容；不宣称路径并发攻击完全不可行。RBAC 内存候选按固定 File RBAC 4.6.20 的 Permission、ExtensionConfig、CredentialsValidator、CredentialsHasher、Hashing 及 FileAuthAuthenticator 源码生成两个独立角色和十条精确权限；Gateway 五主题仅 SUBSCRIBE/ONE/NOT_SHARED，Edge 仅 PUBLISH，NDEATH 为 ONE、其余 ZERO，全部非 retained；固定 HASHED 与 next-extension-instead-of-fail=false，无默认示例身份、任意主题、控制写入或共享凭据。规范 43 字符 Base64URL 密码由后续受控会话生成，内存候选使用原始 UTF-8 字节、32 字节独立随机盐、210000 次 PBKDF2-HMAC-SHA512、64 字节摘要的上游三段式；迭代数为本项目候选选择，实际 Java 兼容和认证性能待验证。不打印或持久化明文或哈希，不创建秘密文件，不启动 Broker。

协作 Linux Node.js 22.16.0 实际执行两份新增原生测试，10/10（本地来源 6、RBAC 4），零失败、取消、跳过（1587.846724ms），四份 MJS node --check 通过。候选源码与实测 Blob 完全一致：source 09b35302d2271e42aa87f5e55f860bf84c2161b8、source 测试 1da0752879adb1f35df32468d559dd3ed3d8ac5c、RBAC ccb8cebfc2a7646afc38946f2af0f09de3983d77、RBAC 测试 2229cc6ee476b4ba7951b3acf7aa471cdede1e90。旧归档纯门禁 Blob 87f50b4ae8609170d492916222f890249453d92b 一致。真实文件读取负例、权限 XML 结构及 Node 哈希复核不是实际 Java XML 解析、认证、SUBACK/PUBLISH/Will 或 Broker ACL 证据。协作环境 DNS 无法下载 GitHub 发行包，无固定 pnpm/Vite+ 或 Docker；实际归档正向取证、镜像/JRE/SBOM、扩展加载及运行态授权仍待实机。不得复用旧 Mosquitto 风险接受；startupAdmitted=false、brokerStarted=false、SP-B01～08 未关闭。

Windows 集中增量：`pnpm run test:sparkplug:broker:source && pnpm run test:sparkplug:broker:rbac && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 6/6 与 4/4，以正式日志为准。两个测试加入 ready；实际来源取证不进入 ready。固定官方 ZIP 存入 Git 忽略的 `.artifacts/sparkplug-broker` 普通目录，先核对目录不含链接/联接，不覆盖已有文件，不解压。质量通过后显式执行 `pnpm run sparkplug:broker:source --confirm-verify-sparkplug-archives`；期望 SPARKPLUG_BROKER_SOURCE_VERIFIED 且 artifactBytesVerified=true，imageSecurityVerified/extensionCompatibilityVerified/startupAdmitted/brokerStarted 均 false。如失败保留脱敏诊断及原件，不自动替换、重试或启动。

## 2026-12-07 · A9-14b2 实际来源验收与独立 Broker 镜像审核候选

维护者 Windows 在 PR #282 完成来源 6/6、RBAC 4/4，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 631 文件、Vite+ 782 个格式文件/596 个受检文件零警告、Lint 与类型错误、111 份 Markdown 及 Git 差异检查通过。两份实际官方 ZIP 合计 108580531 字节，真实入口返回 SPARKPLUG_BROKER_SOURCE_VERIFIED，两个长度与 ADR-0081 固定 SHA-256 完全一致，artifactBytesVerified=true，imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted 均 false。四文件格式提交 e9450ae74b199be33af3042a2c949a16347357cf 经审核仅排版，明确授权后 PR #282 Squash 合入 main 87f85b627f1acdd0fc7a622dc8fe989025e82d9c，验收与合并文件树 1d26ce6ec2d13c110be45939f7f9fe2aaaf2a27f 一致。实际来源完整性专项关闭，后续复用原 ZIP。

本批继续实现只读 ZIP 布局与基础 JRE 取证。复用同次真实归档读取、长度及 SHA-256 校验后的缓冲区，不再次按路径读取内容；新增仅适用于固定 Gradle 发行的有界中央目录与本地头审核，拒绝多卷、ZIP64、归档注释、加密、路径穿越、链接类型、大小写重复、文件/目录冲突、越界、重叠记录及异常膨胀声明。记录 Broker/RBAC 条目数、目录投影 SHA-256、JAR 路径、SBOM 路径及扩展根；核对固定关键文件，默认 allow-all 扩展及示例凭据必须排除。该审核只比较目录与本地头，未解压或校验全部载荷 CRC，不是通用安全解包器，也不证明 SBOM 完整或后续使用字节不变。实际固定 ZIP 内部形状尚待本机核验。

固定上游 [gradle/oci.versions.toml](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/gradle/oci.versions.toml) 声明 docker.io/library/eclipse-temurin:21-jre-noble@sha256:d093fd300f28471656f523ae8ea59860c29d437a82f5cfba02a102d1b316f6b4。仅用作官方构建基线，不代表最新或安全选择。复用现有 Windows 本机 Docker Desktop 连接门禁；按原始索引 SHA-256、唯一 Linux AMD64 描述符、平台清单原字节长度与 SHA-256 核对，输出平台及 config 摘要和层数；随后 Docker Scout 对该平台固定摘要扫描，不过滤严重性或未修复漏洞，发现漏洞退出 2，扫描失败退出 1，零发现仍不授予启动。只查询/扫描注册表，不拉取到本机引擎、不创建镜像或容器；扫描器自身可能下载层到缓存。

根据固定上游 [config.xsd](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/resources/config.xsd) 新增未接线的 sparkplug-broker-config.xml：仅一个 1883/TCP 实验监听，禁止 retained、通配、共享订阅及 Topic Alias，session expiry 上限 0、内存持久化、8 连接、16 队列、4096 字节报文、接收最大值 4、QoS 上限 1，禁用匿名用量统计。具体数值为非生产候选，尚待实际 Schema/解析与协议验收；0.0.0.0 仅允许未来已核验 internal 网络中使用，绝不发布宿主端口。固定上游 run.sh 默认启用无认证 JMX，OCI 构建还声明 HIVEMQ_ALLOW_ALL_CLIENTS=true、WebSocket 8000 和数据/日志 VOLUME；不得直接采用默认启动或镜像配置，后续明确禁用 JMX、排除 allow-all 与示例凭据、验证临时写入和实际运行边界。当前没有 Dockerfile 或 Compose 启动入口。

协作 Linux Node 22.16.0 实际执行原来源 6 项及新增布局/JRE/配置 9 项，共 15/15、0 失败/取消/跳过；新增测试和原测试使用真实 Node 断言。另由独立 Python zipfile 生成 DEFLATE/数据描述符金样，实际目录审核得到 600 字节原长、11 字节压缩长。源文件语法检查通过，候选 Blob 与本地实测相同（layout 44ed67c6258f7120c8fad45f0bac5e578ef67bcd、jre 864bde1c96c8356c056bbc5990d7a21c2bf69aaa、review 23b00c73ec6087778b3eb23443878e3f1d536526、source 7cc6da8e75ade786caa8c20ac4c1141e1596c6f4、config 0022cf5cb317cf5d1b8eeb3d2433715c0487f930、test 2910b493e29488ef375482e009b604115309c9e5）。原来源测试及纯摘要门禁 Blob 仍一致。实际归档仍在维护者主机；协作环境无 Docker、固定 pnpm/Vite+，DNS 不可访问 GitHub 下载域名；未实测官方 ZIP 目录、实际 XSD 验证、注册表清单、漏洞扫描、Java、扩展或容器。所有安全准入仍 false，SP-B01～08 未关闭，A9-07 独立推进。

Windows 集中增量：`pnpm run test:sparkplug:broker:source && pnpm run test:sparkplug:broker:review && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 6/6 与 9/9。新增回归纳入 ready；两个真实审核动作均不得进入 ready。质量通过后复用已有 ZIP，运行 `pnpm run sparkplug:broker:review --confirm-review-sparkplug-archives`，期望 SPARKPLUG_ARCHIVE_LAYOUT_REVIEWED；独立执行 `pnpm run sparkplug:broker:review --confirm-review-sparkplug-jre`，记录 SPARKPLUG_JRE_PLATFORM_VERIFIED 及完整扫描报告和退出码。两项独立报告，任一拒绝保留现场，不自动重试、换镜像、解包或启动。若扫描发现漏洞，保持拒绝并评审固定替代基线。

## 2026-12-07 · A9-14b2 归档与 JRE 实测、非生产漏洞治理边界

维护者 Windows 在 PR #283 实际完成来源 6/6、审核 9/9，共 15/15，零失败、取消、跳过；共享配置 11 个消费端、中文文案 635 个文件、Vite+ 786 个格式文件及 600 个受检文件零警告/Lint/类型错误、111 份 Markdown、Git 差异检查通过。格式提交 80e7b8913cfef2ce1bf3531f824cb627ca72d0c0 已推送，四份 MJS 排版变化经审核未发现业务逻辑或断言变化。真实 SPARKPLUG_ARCHIVE_LAYOUT_REVIEWED：Broker 49 项、目录 SHA-256 8737958f3dca2f2dd7d1a8c0a2e6473d0b68616a6ae46d3544e426ecf30ac034；RBAC 7 项、目录 SHA-256 f14874ad7705c4e47e0ec209ed1da2a8ec88062e092f8ccded0279278f0aa832；固定归档长度及 SHA-256 再次匹配，实际 JAR、SBOM 路径及扩展根 hivemq-file-rbac-extension/ 已核对。原 ZIP 含默认 allow-all 与示例凭据，后续装配必须排除；archiveContentsExtracted=false。真实 SPARKPLUG_JRE_PLATFORM_VERIFIED：固定索引 d093fd300f28471656f523ae8ea59860c29d437a82f5cfba02a102d1b316f6b4，Linux AMD64 清单 540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72，配置 c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762，5 层。Docker Scout 实际报告 197 包、40 受影响组件、260 项发现（0 CRITICAL、4 HIGH、213 MEDIUM、43 LOW），JRE_SCAN_FINDINGS、退出码 2。仅关闭布局和平台身份取证及扫描执行证据；漏洞未修复、未通过镜像安全或运行准入。

维护者明确要求“不覆盖生产部署的漏洞，不用修复”。仅限明确不进入生产部署、发布制品、正式构建/依赖链且不危及开发主机、正式凭据及其他环境的第三方实验组件，保留风险登记并暂缓专项修复，不追求漏洞清零、不对同一固定历史报告重复扫描，不阻塞独立功能研发。当前固定 JRE 风险不宣称已修复、不可利用或已批准真实运行；保留 JRE_SCAN_FINDINGS 及原退出码 2。实际组合镜像、SBOM/许可、独立隔离和单次启动授权另行验证，生产安全及工业只读门禁不变。

仓库核对：当前 Server/Web/Demo Dockerfile、基础及业务 Compose 无 HiveMQ/Temurin 直接装配引用；但根 .dockerignore 未排除 .artifacts/，Server/Web 构建阶段存在 COPY . .。后续必须补齐实验归档构建上下文排除并复核发布/CI 输入；不能仅凭 Git 忽略宣布生产隔离通过。此为生产相关边界待办，不属于实验漏洞暂缓修复。

[完整风险登记](SPARKPLUG_LAB_IMAGE_RISK_REVIEW.md) 已核对 40 个组件与 260 个唯一 CVE 编号、严重性计数。当前增量仅文档，正式 docs:check、Vite+ 文档格式与差异复核待执行；不要求重跑既有 15 项专项、实际归档或同一固定 JRE 扫描。PR #283 保持 Draft，未取得本次明确合并授权。

## 2026-12-07 · A9-14b2 独立候选镜像装配与正式构建上下文隔离

维护者 Windows 在 PR #283 从 80e7b891 快进至 d96ea544 后，实际 vp check 787 个格式文件、600 个受检文件零警告/Lint/类型错误，docs:check 112 份 Markdown 及 Git 差异检查通过。结合此前 15/15、实际 49/7 归档布局、固定 JRE 平台取证和 260 项风险登记，明确授权后 PR #283 Squash 合入 main 0ca4899886b977a64b51cda749a1eae6f8bbd312，合并树 72fc6aaaeabc5e084a8dfc9da1500f32daa7c7d7 与远端验收提交 d96ea5442ea91eb4515574e7fe12bb13bdfe3a6b 一致。原 JRE_SCAN_FINDINGS 与退出 2 不变，不重新要求同一非生产基线漏洞清零或扫描。

本批修正根 .dockerignore，明确排除 .artifacts 与 **/.artifacts；仓库树无 Dockerfile 专用 dockerignore 覆盖规则。现有根上下文 Server/Web 的 COPY . . 不再按原规则包含实验归档；此为构建上下文配置修复，真实生产镜像与 CI/发布制品仍未重新构建核验。新增独立构建入口复用同次双 ZIP 长度/SHA-256、实际 49/7 目录投影摘要、固定 Broker 配置 SHA-256。按固定上游发行路径提取 10 个 Broker 文件（JAR、XSD、logback、双 SBOM、四个第三方许可材料及 README）、3 个 RBAC 文件（描述符、JAR、LICENSE），替换两份自有配置，共 15 文件；STORE/DEFLATE 仅对选定文件有界解码，验证长度、CRC32、压缩输入消耗，单文件最多 256 MiB，复用既有 512 MiB 每归档膨胀上限。排除 allow-all、官方启动脚本、示例凭据及所有非白名单文件；不提供通用解包路径，不执行 JAR、不生成真实凭据。SBOM 与许可文件仅装配并记录摘要，未完整审阅许可证、实际 XSD 或运行时兼容。

协作 Linux Node.js 22.16.0 原生新专项 8/8、0 失败/取消/跳过（260.332066ms）；真实 STORE、DEFLATE、CRC/破损负向、固定 15 项白名单、入口与基础层漂移、实际临时文件写入及清理、Docker 调用替身和真实 CLI 参数拒绝通过；独立 Python zipfile 生成的 DEFLATE/数据描述符夹具实际提取 600 字节（压缩 11 字节）。两个新 MJS node --check 通过；原中文检查器在含候选和复用模块的隔离目录 12 个代码/配置文件（含空配置占位）通过，非全仓检查。候选三个本地实测 Git Blob 与远端一致：dockerignore 23a794d56f33bc4fafe444834ae029eea785eaf0、build 5de2d23a4619e7250004f6866acffe0ebc98dac1、test d044c43aa1e3a0f57c73eb555c259020d9ce1530；复用布局模块的本地副本为正式格式调整前源码，已审查格式差异，原来源/RBAC/摘要模块一致。没有 Docker 或固定 pnpm/Vite+，未实际装配官方 ZIP 内容、执行 JRE、构建镜像或完成全仓门禁。错误复盘全文已重新获取并筛查相关条目，未完成逐段全文审阅。

Windows 集中增量：`pnpm run test:sparkplug:broker:build && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预计 8/8；测试加入 ready，实际构建不进入 ready。通过后使用既有两份 ZIP 与本机 Docker Desktop Linux 引擎，显式执行 `pnpm run sparkplug:broker:build --confirm-build-sparkplug-lab`，保留完整 JSON 和退出码；不重复漏洞扫描、不重下载 ZIP。成功预期 SPARKPLUG_BROKER_CANDIDATE_BUILT，失败保留脱敏阶段、不自动重试或启动。

## 2026-12-08 · A9-14b2 Docker 镜像存储身份兼容修复候选

PR #284 原 Windows 真实构建在基础镜像身份阶段拒绝，退出码 1；前序 8/8 Node 测试及 Vite+ 零警告不能覆盖实际 Docker 行为。Moby 实现区分传统镜像存储和 containerd 存储：传统 `ImageInspect.Id` 是配置摘要；containerd `ImageInspect.Id` 是目标描述符摘要，同时返回 `Descriptor`。固定基础 JRE 平台 manifest 摘要为 `sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72`，配置摘要为 `sha256:c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762`，仍固定五层。

新增 `scripts/sparkplug-broker-build-identity.mjs` 分别审核两种存储身份；从 Buildx 同次 metadata 读取 config digest、target digest 和 descriptor，按基础存储模式查询本地候选 ID，并绑定候选本地 Descriptor 与同次构建描述符。保留平台、层前缀、非 root、固定入口、无默认 CMD/卷/端口及临时目录回收门禁。新增 8 项身份测试及 1 项 containerd 构建流程测试，原 8 项保留，合计预计 17/17。共享配置检查器新增 helper/test 接线断言。

依据：[Moby 传统镜像存储](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/daemon/images/image_inspect.go)、[Moby containerd 镜像存储](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/daemon/containerd/image_inspect.go)、[Buildx metadata](https://github.com/docker/buildx/blob/c50d72e5c7474323ce579173263956fafa6921de/docs/reference/buildx_build.md)。

当前仅为代码修复候选。最新 Windows Node 17/17、共享配置、中文、Vite+ 零警告、文档、Git 差异及真实 Docker 构建尚待执行。不得重复扫描固定 JRE 已登记的 260 项发现，不下载 ZIP、不启动 Broker。真实构建成功后仍只保留候选镜像，`imageSecurityVerified=false`、`extensionCompatibilityVerified=false`、`startupAdmitted=false`、`brokerStarted=false`。

## 2026-12-08 · A9-14b2 Windows 基础身份复验与 Buildx 缺省字段修复

维护者 Windows 从 4f3e5799 快进至 aab1f6c5，专项 17/17（405.95ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 639 个文件、Vite+ 791 格式文件/604 受检文件零警告/Lint/类型错误、112 份 Markdown 与 Git 差异检查通过。三文件纯格式提交 02ff2a9133d7c420c0af25bb0f8bbd767b36f5ce 已核对。真实构建通过固定基础身份审核与 Docker 构建调用，随后 metadata 身份审核拒绝，退出 1；未取得实际 metadata 原文及候选本地 Image ID。基础身份阻塞解除，不视为完整候选镜像构建验收通过。

E-236 依据固定 [Buildx 导出选项](https://github.com/docker/buildx/blob/c50d72e5c7474323ce579173263956fafa6921de/build/opt.go)、[响应处理](https://github.com/docker/buildx/blob/c50d72e5c7474323ce579173263956fafa6921de/build/build.go) 以及 [BuildKit writer](https://github.com/moby/buildkit/blob/697c758a3f8fa670fa4c6e12902ac3d8af08fafe/exporter/containerimage/writer.go)，确认 prefer-image-digest 可删除配置摘要且 OCI index 可没有单一配置摘要。传统存储仍须提供配置摘要；containerd 允许配置摘要缺省（报告 imageConfigDigest=null），同次目标摘要及描述符和实际本地 ID/Descriptor 仍严格绑定。显式非法值、摘要不符、非法注解及配置冲突继续拒绝，安全审核各阶段增加固定脱敏原因。保持原 provenance 行为、固定 JRE 和十五文件装配。

协作 Node.js 22.16.0 在九份基线 Git Blob 一致条件下实际运行：基线 17/17；加入五项回归后的旧实现 17/22；修复后 22/22（240.443079ms），零失败、取消、跳过，八份 MJS node --check 通过。三份实测修改 Blob 为 af7582ef0ddfd048306ff9eeed3ab93ca06f855b、e7625fea3a9c09c91d0a6bf3daf0e4c8b00573fe、0b4265d8c15b7768c04deaf8390e5b5bba624ca2。Docker 调用为替身，正式工具链和真实 Docker 待复验。

Windows 仅执行最新增量 22 项、配置/中文/Vite+/文档/Git 检查，成功后复用现有 ZIP 执行原真实候选构建命令，保留完整 JSON 或固定脱敏错误及退出码。无须升级工具链、安装依赖、下载 ZIP、重复扫描或运行 Broker；未通过不合并。即使成功，imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false。

## 2026-12-08 · A9-14b2 真实候选镜像身份验收与零警告收尾

维护者 Windows 从 02ff2a91 快进至 e10e06ed，专项实际 22/22（312.2035ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 639 个文件、Markdown 112 份与 Git 差异检查通过。Vite+ 791 个格式文件、604 个受检文件零错误，但两轮均有 typescript(no-base-to-string) 与 typescript(restrict-template-expressions) 警告，不宣告零警告门禁通过。纯格式提交 ae1d8507733f7cace41369b3965c88daf025034b 已核对，仅身份测试文件排版，未修改构建入口或身份业务模块。

维护者在该格式提交实际执行原候选构建命令，返回 SPARKPLUG_BROKER_CANDIDATE_BUILT，退出码 0。imageIdKind=TARGET_DESCRIPTOR，imageId=imageTargetDigest=sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，imageConfigDigest=null，baseImageId=baseManifestDigest=sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72，baseConfigDigest=sha256:c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762，baseLayers=5、addedLayers=2。原两份 ZIP 长度和 SHA-256 再次匹配，contextReclaimed=true、archiveContentsExtracted=true。E-235、E-236 真实构建阻塞解除；imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false，未关闭 SP-B01～08。

以下为维护者实际成功报告的构建输入 inventory 投影（字节数、SHA-256、相对载荷路径，共 15 个文件、116284248 字节）；这是构建时已装配的载荷取证，尚未从镜像文件系统独立回读，不视为镜像内实际文件已独立核验。保留确切候选 ID，后续按同一身份核验，禁止自动选取其他镜像或默认标签。

```text
105557925 459dddbac7cc60c3ce1cb56b6290b63df2074afa5629882fa1b59d5cab5a8b11 bin/hivemq.jar
25258 b137b7b1eacee41dc06019a9fee849692761aded0b6e30307fb16877e6083b93 conf/config.xsd
3542 084b897a7bee65310d33ca26c39de69728d89e7d6959c744a3ee05efa6d867d6 conf/logback.xml
133931 5adf6aa9fd579755abfbcbc83d74ac46172d7ec64d8ffd3c54b884000b18658e sbom/bom.json
116733 89492d37e128aea13048c7275838649aaa4d5c0a7f1b5f62dd8f0152e9676632 sbom/bom.xml
145 8fc7cbd777d12005219b6e15a166dc16cdda49cd73d28b116768210bcdcd42a0 third-party-licenses/LEGAL
144 18824227ae9655fbd04e3dc3bc8ccea5c15ba2b48266761f99054a660f52d0ad third-party-licenses/NOTICE
10928 8ea5b1ad2bd89c92c42a440b2b8830d163efd6eeb3ee56ed95f275b14be37cf6 third-party-licenses/licenses
15206 db44c3027332964bfc849e080f08533c3147330e612f6a3b476342200bfd8190 third-party-licenses/licenses.html
760 5f2fd70ac31ac79148ba2d63e0e33f7df4941a1987100ae0448d0a4652ed1790 README.txt
315 2264f5e474d54957712665ec3944b61fe744d68835ae70ef39886f7877a7b25f extensions/hivemq-file-rbac-extension/hivemq-extension.xml
10405873 28cf231cbd114de5ca11640278c1082a9fe27a08c673210d478ed687de59f6b2 extensions/hivemq-file-rbac-extension/hivemq-file-rbac-extension-4.6.20.jar
11357 c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4 extensions/hivemq-file-rbac-extension/LICENSE
1845 2e8dea785e4872b93b69a1a50fce8bb63d207dc3a9a5a6aac04f65676fb82c11 conf/config.xml
286 901db368ab0b3a88ce256914ac956c3f0cfca101551698762e07a14066f1a5ac extensions/hivemq-file-rbac-extension/conf/config.xml
```

E-237（E-220 同类复发）：测试异构数组解构导致 reason 联合类型，新增一行 assert.ok(typeof reason === "string")，保留十项非法字段夹具及原精确断言。协作环境恢复与 ae1d8507 一致的八份 MJS 与 .dockerignore，九份 Blob 全部匹配。Node.js 22.16.0 修复前 22/22（260.071796ms），修复后 22/22（240.274133ms），八份 MJS 语法检查通过；TypeScript 5.8.3 编译器 API 配本地 Node 类型实际核对原插值联合类型，修复后为 string。测试修复 Blob 6fc154e5cbc5e9ad1ba532a91bff0ee91e562373。未运行固定 Vite+，正式零警告待复验；不宣告全仓类型检查通过。

Windows 收尾仅运行当前专项、配置、中文、Vite+、文档及差异检查。构建与安全业务代码未改变，无需重建已成功候选镜像、重下载 ZIP、重复扫描或升级工具链。零警告验收后按维护者合并授权完成 PR #284；下一批独立核验实际候选内容、XSD、许可与运行隔离，不自动启动 Broker。

## 2026-12-08 · A9-14b2 镜像构建验收关闭与独立内容取证候选

维护者 Windows 在 f6971257c89991550a297826285af0eb3d976ddc 实测专项 22/22（322.6828ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 639 个文件、Vite+ 791 个格式文件/604 个受检文件两轮零警告/Lint/类型错误、112 份 Markdown 及 Git 差异检查通过。结合 ae1d8507 实际候选构建退出码 0，E-235/E-236/E-237 对应构建与质量阻塞关闭。维护者明确授权，PR #284 Squash 合入 main c0b5d90362c1c122b79b090132545968e1ef4405，合并树 1572330bc04a8b58bc948d141844c5265001d7b5 与验收树完全一致。

下一批仅对已验收 TARGET_DESCRIPTOR sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 做独立只读文件取证，固定十五项构建报告 inventory（116284248 字节），不重建、不重新下载、不拉取或扫描镜像、不启动或创建容器、不推送。沿用 Windows 本机 Docker Desktop Linux 命名管道预检，读取固定基础与候选 inspect，再以完整候选 ID 执行 image save --output 至系统临时目录。不传 --platform，以保留原始目标索引；依据 Moby 固定 [containerd 导出实现](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/daemon/containerd/image_exporter.go)，指定单平台会改选平台清单，省略平台保持目标描述符。无名称或路径 CLI 覆盖。核验 OCI 目标索引/清单及选中 Linux AMD64 配置和七层的内容 SHA-256、描述符长度、解码后 DiffID、本地配置与基础层前缀；取得实际平台 manifest/config 摘要，不把缺省 Buildx 配置摘要改写成目标摘要。

仅内存读取受限 TAR，不在宿主提取归档路径。单归档/解码层最多 512 MiB，总解码最多 1 GiB，每 TAR 最多十万条目，JSON 与 PAX 记录最多 2 MiB；兼容未压缩、gzip、zstd、USTAR 前缀、有限 PAX 与 GNU 长名称/链接记录，未知扩展语义失败关闭。基础层拒绝 Broker 目录、相关白化路径与特殊祖先；追加层仅允许十五个固定普通文件及其祖先目录，拒绝额外路径、重复文件、链接、特殊属性、特殊模式、非预期 UID/GID 及长度/摘要漂移。临时文件描述符及归档在正常和异常路径处理，固定中文诊断不回显第三方原文。实际成功才输出 SPARKPLUG_BROKER_IMAGE_CONTENT_VERIFIED、verifiedFileCount=15、verifiedPayloadBytes=116284248、imageContentVerified=true、archiveReclaimed=true、containersCreated=false。

协作环境 Node.js 22.16.0 实际新增专项 15/15（168.911545ms），零失败/取消/跳过；三份新 MJS node --check 通过。Python 标准库独立生成 USTAR、PAX、GNU 三份归档，Node 读取路径、载荷和所有者均通过。新代码 Blob 与本地实测完全一致：核心 36cf0878f911504795841bec7b99f07a410a9fd3、入口 5a20e27142cd35b14f6573c0a99a80a22e18704f、测试 e0d0253ab7bcc47e4a846399c0441a59223ff9d9；复用身份模块 af7582ef0ddfd048306ff9eeed3ab93ca06f855b。测试包含真实 TAR/压缩与临时文件，Docker 调用是替身。协作无 Docker、固定 pnpm/Vite+；局部 TypeScript 5.8.3 检查仍缺未恢复的 Docker Runner 模块，不能宣告正式类型门禁通过。错误复盘全文已重新获取，相关 E-130/E-171/E-176/E-187/E-204/E-207/E-220/E-221/E-235～237 已审查，未完成逐段全文通读。

Windows 集中增量：`pnpm run test:sparkplug:broker:content && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预计新增专项 15/15、Vite+ 零警告错误、Markdown 112 份。通过后实际执行 `pnpm run sparkplug:broker:content --confirm-review-sparkplug-image-content`，保留完整脱敏 JSON 或错误与退出码；不重跑已完成的构建或历史漏洞扫描。

真实 Windows 导出、完整仓库质量检查尚待执行。核验覆盖固定候选所选平台的文件内容，不验证 provenance 签名或其他索引成员，不证明 XSD 语义、许可合规、扩展 ABI、运行隔离或工业安全；configSchemaVerified=false、licenseReviewComplete=false、imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false。ADR 保持 Proposed，SP-B01～08 仍未关闭。

## 2026-12-08 · A9-14b2 实际镜像内容取证通过与 E-238 中文修复候选

维护者 Windows 在 PR #285 分支首次验收：专项 15/15（200.9422ms），零失败、取消、跳过，共享配置 11 个 TSConfig 消费端通过；messages:check 报告五处 JSDoc 缺少中文、退出 1，后续 Vite+、文档及 Git 差异检查未执行。另行真实运行 sparkplug:broker:content 返回 SPARKPLUG_BROKER_IMAGE_CONTENT_VERIFIED，退出码 0。

固定候选 ID sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，平台 Manifest sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5，Config sha256:abf37322b4f2db95de240fbf4c6a11ab153fbaef85b995f38c2ea33a12018ae8；5 个基础层、2 个新增层、15 个文件、116284248 字节、归档 208478208 字节，imageContentVerified=true、archiveReclaimed=true、containersCreated=false。

E-238 为 E-103/E-143 同类复发：四处测试 JSDoc（typedef、两个 param、type）和一处核心 param 缺中文。只在原类型标签同行补充中文说明，保留类型、业务代码、原断言及中文检查器。按原扫描器逐行判定规则对两份完整远端源码复现 4+1 处并确认候选 0 处；移除 JSDoc 后逐字比较一致。该局部规则复核不等于运行全仓 messages:check 或正式 Vite+，本批未重新执行 Node 专项。

真实镜像内容证据沿用上述首次运行；不冒称修复提交已实际重新导出。保留 configSchemaVerified=false、licenseReviewComplete=false、imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false；不关闭 SP-B01～08。保留镜像，不重复构建、导出、扫描或启动。PR #285 保持 Draft；正式中文、Vite+、文档与差异复验通过后再按维护者授权合并。

## 2026-12-08 · A9-14b2 镜像内容验收关闭与固定元数据审核候选

维护者 Windows 在 e32c27b3 快进工作区完成中文文案 642 文件、Vite+ 794 个格式文件/607 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查；随后格式提交 9b923a1c65566c32056c85b84c0a0cf0e2c5031a 已推送。三份 MJS 排版差异经审查未发现业务逻辑或断言变化；结合此前 15/15 与真实镜像内容取证退出码 0（5+2 层、15 文件、116284248 字节、归档已回收、未创建容器），E-238 中文门禁及候选镜像内容取证专项关闭。经维护者明确授权 PR #285 Squash 合入 main 0512cc321f0cf935a736b19923766e881c6a58f0，Git Tree 1901007bf5affdc8e80aa400b02f236f0f0b035e 与验收提交完全一致。不冒称最终格式提交再次运行实际 Docker。

新增固定元数据审核候选：读取原本机两个固定官方 ZIP，复用已审核同次字节、目录与 CRC 读取逻辑，仅读取 11 项上游小型材料及 2 项自有配置（13 项合计预计 320450 字节）；逐项与已验收候选镜像库存长度和 SHA-256 匹配，不重新解码两个大型 JAR，不重新导出镜像，不改变固定候选 ID。复用系统 Windows PowerShell 的 .NET XML SchemaSet/XmlReader，仅通过标准输入传递 Base64 材料，固定编码命令、无 shell、无 profile、15 秒超时、输出有界；禁止 DTD、外部 XML 解析、include/import/redefine，先实际编译 XSD 并验证固定 Broker XML，再检查错误根节点负向对照。仅验证 Broker config.xsd，不验证 RBAC 扩展配置 schema、实际扩展 ABI 或运行行为。分别解析 CycloneDX JSON 和 XML 根及顶层组件，统计有/无非空许可声明的数量，不假定两种文件计数相同、不认定声明合法或完整，也不证明全部依赖、JRE 或扩展许可合规。实际成功才报告 SPARKPLUG_BROKER_METADATA_REVIEWED、configSchemaVerified=true、licenseInventoryCollected=true；licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false。

协作 Node.js 22.16.0 新增 9 项测试，实际 8 通过、0 失败、0 取消、1 个 Windows 原生 XML 专项按平台跳过（149.292569ms）；两份 MJS 语法检查通过。原中文扫描器 Git Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在含两份候选代码与空配置占位的独立目录实际检查 8 个文件通过。局部 TypeScript 5.8.3 checkJs 首次发现非法 SBOM 夹具的参数类型过窄，追加同行中文 JSDoc unknown 后仅剩四个未恢复的仓库动态导入模块缺失，不冒称正式类型门禁通过。两份最终实测源码 Blob：审核 27917b0170a9d6fd3ae97c5788ae61da5f6ff42e，测试 ed91118fe45c4ffda897e6399f91e97deb243232。实际 Windows .NET XML、官方 ZIP 内容审核与 Vite+ 未执行。错误复盘全文已重新获取并筛查相关条目，未逐段全文通读。

Windows 集中增量：`pnpm run test:sparkplug:broker:metadata && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；预计 Windows 8 通过、1 个非 Windows 平台拒绝测试跳过。随后执行 `pnpm run sparkplug:broker:metadata --confirm-review-sparkplug-metadata`，保留 JSON 和退出码。预期 13 项、320450 字节、实际 Schema 校验和负向对照成功，其余安全/许可/兼容/启动门禁保持 false；若实际格式或 XML 验证失败，保留拒绝证据，不改变配置、固定摘要或安全规则以绕过。

继续禁止启动或创建 Broker 容器，禁止真实设备、宿主端口、生产凭据和生产发布，不升级依赖、不安装 Java、不重扫已登记 JRE 风险。许可声明数量仅为后续人工审查输入；扩展和 JRE 实际第三方许可材料、组合镜像安全与运行隔离证据仍待取得。运行隔离下一步须绑定固定 Image ID，验证 internal 网络、非 root、只读根、无宿主可写挂载或 Docker Socket、capabilities 全部移除、no-new-privileges、独立秘密租约、资源限额及同会话回收。此处仅定义门禁，不提供运行入口，不宣称实际隔离通过。SP-B01～08 与生产安全准入不关闭。

## 2026-12-08 · A9-14b2 固定 XSD 实测关闭与组件级许可证据候选

维护者 Windows 在 PR #286 初始候选完成专项 8 通过、0 失败、1 个非 Windows 平台拒绝专项跳过（1233.3084ms），实际 .NET XML 正负对照与 DTD 拒绝通过；共享配置 11 个 TSConfig 消费端、中文文案 644 文件、Vite+ 796 格式/609 受检零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。最终格式提交 b3c3f3add209ce13857944352c761d237dd2bf2e 两份 MJS 排版差异经审核未发现业务逻辑或断言变化。真实固定元数据审核 SPARKPLUG_BROKER_METADATA_REVIEWED、退出 0，13 文件、320450 字节、CycloneDX 1.6 JSON/XML 均 58 个顶层组件、57 项声明存在、1 项缺少声明；configSchemaVerified=true、licenseInventoryCollected=true，其余安全、合规、兼容、启动和容器创建标志 false。维护者明确授权后 Squash 合入 main 847d7d399c5f35bd06fa4d38488bb8f583c1fbce，合并树 4f676d076b7f26b27dfdfdef0bd909dc2d2bfee7 与验收树完全一致。仅关闭固定 Broker XSD 与元数据统计专项。

新增独立组件级许可证据审核入口，复用本机固定官方双 ZIP 及已验收镜像 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 的实际库存：仅提取 JSON/XML 两份 SBOM、四份 Broker 第三方许可材料和 RBAC LICENSE 共 7 项（固定预计 288444 字节），先逐项核对长度与 SHA-256，再读取两份 SBOM。Windows 固定系统 PowerShell 只读 XML 解析，Base64 标准输入、无 shell、无 profile、禁止 DTD/外部解析，15 秒及 2 MiB 输出上限。依据 [CycloneDX 1.6 JSON Schema](https://github.com/CycloneDX/specification/blob/1.6/schema/bom-1.6.schema.json) 与 [XSD](https://github.com/CycloneDX/specification/blob/1.6/schema/bom-1.6.xsd) 的 licenseChoice，独立投影顶层组件的 type/group/name/version/purl/bom-ref，保留原许可 ID、名称、表达式及 acknowledgement；不解析表达式语义，不下载许可 URL。拒绝重复身份或 BOM 引用、非法/控制字符、混合许可表达式、额外或篡改材料及越界数量；组件和许可排序使用显式比较器，不改变原值。同一身份以完整投影逐项比较，区分缺失组件与空许可声明，输出 missingJson、missingXml、mismatches、components；即使计数相等也不伪造身份或声明一致性。真实固定入口必须仍为 JSON/XML 各 58 项、各 1 项缺失，否则拒绝。

协作 Linux Node.js 22.16.0 实际新增专项 9 项，8 通过、0 失败/取消、1 个 Windows 原生 XML 投影测试按平台跳过（193.742974ms）；两份 MJS node --check 通过。与远端原中文扫描器 Git Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 一致的实际扫描器在两份候选及空根配置占位的隔离目录检查 8 文件通过。局部 TypeScript 5.8.3 配本地 Node 类型执行 checkJs，仅报告三个未恢复的动态导入模块缺失，不代表正式类型检查。实测文件 Git Blob：审核 4d776a1ad9228fffe12c992b826b86adb4a6f6d0，测试 05d2524f80d15fdbd682e0951a9d9d5206e2bd86；远端创建的 Blob 已匹配。错误复盘全文重新获取并筛查相关 E-103/E-143/E-176/E-187/E-220/E-238 等条目，未逐段全文通读。协作没有实际 ZIP、Windows PowerShell、固定 pnpm/Vite+；缺少声明组件身份目前未知。

Windows 集中增量：`pnpm run test:sparkplug:broker:licenses && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 8 通过、1 个非 Windows 平台拒绝专项跳过、零失败零警告。随后 `pnpm run sparkplug:broker:licenses --confirm-review-sparkplug-licenses`，保留真实 JSON 与退出码，预计 SPARKPLUG_BROKER_LICENSE_EVIDENCE_COLLECTED、7 文件、288444 字节、两份各 58 组件及各 1 缺失声明；逐项匹配与缺失组件身份以实际报告为准，不提前声明一致。

该报告仅比较限定的组件和声明字段，不证明完整 CycloneDX Schema、全部依赖覆盖、许可证合法性、许可文本内容合规、许可义务满足、RBAC/JRE 传递组件或运行安全。五份许可文本仅核对固定摘要，未完成逐项人工审阅；不根据 PURL/名称猜测缺失许可证、不自动写入风险接受。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false。保留既有 XSD 通过证据，不重复构建、镜像导出、XSD 核验或历史 JRE 漏洞扫描。运行隔离及扩展兼容仍待独立完成，不创建或启动容器，不开放生产网络、真实设备或写入；SP-B01～08 不关闭。

## 2026-12-08 · A9-14b2 组件许可证据实测与上游补证

维护者 Windows 在 PR #287 初始候选执行专项 9 项，8 通过、0 失败/取消、1 个非 Windows 平台拒绝专项跳过（751.7559ms），真实 Windows 原生 XML 投影、多许可、缺失项与 DTD 拒绝通过。共享配置 11 个 TSConfig 消费端、中文 646 个自有文件、Vite+ 格式化后 798 个格式文件/611 个受检文件零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。真实固定许可证据审核返回 SPARKPLUG_BROKER_LICENSE_EVIDENCE_COLLECTED，退出码 0。候选 ID sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，7 项材料 288444 字节，JSON/XML 顶层组件各 58 项，完整身份及许可声明投影逐项匹配，差异 0；各 1 项缺失许可声明，身份完全相同。原始 JSON 单行（不含换行，UTF-8 26754 字节）SHA-256 96ce8b940db15b4cf73ba7eff9d8e991db635e204b915b655b59a13a6a4b3963；来源为维护者提供的实际 Windows 控制台记录，不冒称协作环境重新执行。完整组件数组按原字段与数组顺序、UTF-8 紧凑 JSON 序列化 SHA-256 为 629cfb643fb067ed0c19c5f8f592a1af38bc12cc61f57662bcd82ae9dd27e106。

本轮日志未包含 git commit/push，远端 PR #287 在补录前仍为 12899920aa658fab7d32c98a8fe8fd849f95d3f6；不能证明本地格式化结果已经进入远端文件树。维护者已授权继续及合并，但先同步本地格式差异，核实最终提交后再执行 Squash。当前仅补录文档，原两份已实测 MJS、命令、测试和依赖均未改变；PR 保持 Draft，Assignee adui-dev，不要求重复已通过的许可证据提取、XSD、构建、导出或 JRE 扫描。

唯一缺失项为 javax.annotation:javax.annotation-api:1.3.2，PURL 与 BOM Ref 均为 `pkg:maven/javax.annotation/javax.annotation-api@1.3.2?type=jar`，type=library；原 JSON/XML 声明为空数组，禁止修改固定 SBOM 或补写成上游实际声明。2026-12-08 通过 GitHub 仓库固定标签 `1.3.2` 读取[发行 POM](https://github.com/javaee/javax.annotation/blob/1.3.2/pom.xml)（Git Blob `0c982b4446ef067de04111a88db82c5665f0d9c0`，14478 字节）、[LICENSE](https://github.com/javaee/javax.annotation/blob/1.3.2/LICENSE)（Git Blob `b1c74f95ede8b5e0701e88137e3aecd726b6031f`）和[Generated.java 版权头](https://github.com/javaee/javax.annotation/blob/1.3.2/src/main/java/javax/annotation/Generated.java)（Git Blob `f14d31038e564e986129146b96d65fcd00668edf`）。POM 精确声明版本 1.3.2，许可名为 CDDL + GPLv2 with classpath exception；LICENSE 包含 CDDL 1.1、GPLv2 及 Classpath Exception；该源文件版权头明确 CDDL 或 GPLv2 的选择及该文件适用的 Classpath Exception。Apache Maven [3.9.13 依赖记录](https://maven.apache.org/ref/3.9.13/maven-embedder/dependencies.html) 对精确坐标的许可名称一致。可将 `CDDL-1.1 OR GPL-2.0-only WITH Classpath-exception-2.0` 作为源材料支持的待审查表达式，而非原 SBOM 字段、整个 JAR 全部文件的自动许可证结论或项目选择；适用范围、其他文件版权头及义务须进一步核实。Maven Central 精确 POM 直读未成功，未下载或比对单独发行 JAR，更未核验候选 fat JAR 内该组件的所有原始版权材料。上游许可身份补证完成，实际制品许可义务与再分发准入未完成。

实际 58 项按原声明集合分类：单 Apache-2.0 35、单 BSD-3-Clause 7、单 MIT 4、Bouncy Castle Licence 3、多声明 7、Public Domain 1、空声明 1。两个 Logback 1.5.32（EPL-2.0 / GNU Lesser General Public License）、两个 JNA 5.18.1（Apache-2.0 / LGPL-2.1-or-later）、两个 Eclipse Collections 11.1.0（BSD-3-Clause / EPL-1.0）、RocksDB JNI 8.3.3（Apache-2.0 / GNU General Public License, version 2）为多声明集合；未解析为 AND/OR，未推断 LGPL 具体版本或选择。Bouncy Castle 1.84 三项和 AOP Alliance 1.0 名称型声明也应与实际文本核对。57 项有声明不是 57 项许可证义务已验证；不将 JSON/XML 一致等同 JAR 完整清单。两项 PURL 为 type=pom 的 BOM 记录仍保留，不把它们自动当作运行时可执行代码。

当前处置边界：非生产独立本机实验，仅保留原固定候选与来源材料；不推送镜像、不发布发行制品、不将第三方 JAR/ZIP/许可补证副本加入产品依赖或根构建上下文。后续再分发前分别核对真实 Broker 五份许可材料、扩展传递依赖及固定 JRE 的许可/NOTICE、适用许可选择、源码提供及声明保留义务。现有 GitHub 上游 LICENSE 不能替代实际镜像内许可文本；此前材料仅摘要核验。真实报告 licenseInventoryCollected=true，但 licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false；本轮不改变任何门禁。该技术评审不是法律合规意见。

## 2026-12-08 · A9-14b2 许可证据验收关闭与停止态隔离候选

维护者 Windows 在 PR #287 补录文档后完成 Vite+ 798 个格式文件/611 个受检文件零警告、Lint 和类型错误，112 份 Markdown 与 Git 差异检查通过。最终提交 fb6a71e31895bda936a7e8fdcf33f0babce57827 已推送，三份 MJS 排版差异经审查未发现业务逻辑或断言变化；经维护者明确授权 Squash 合入 main eec502f103c08fab0ed3729d5662666d63fd3d9e，合并树 cdd76dd44a277bc97ff2b35210789a6dae04f98a 与验收树一致。沿用前次真实许可证据 58 项逐一一致、零差异及 javax.annotation-api 1.3.2 上游补证，不冒称最终提交再次执行真实取证。完整制品许可、镜像安全、扩展及启动准入仍未通过。

A9-14b2 新增独立停止态资源验收候选（FR-003/004/007、NFR-001/003/005/006 实验范围）：真实入口仅接受唯一显式参数 `--confirm-sparkplug-stopped-only`，复用原本机 Docker Desktop Runner、固定候选 ID 43e47ec9… 与基础身份审核，额外绑定独立内容取证实际平台 Manifest sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5（[Moby containerd GetImage](https://github.com/moby/moby/blob/master/daemon/containerd/image.go) 与 [container inspect API](https://github.com/moby/moby/blob/master/api/types/container/container.go) 区分目标 ID 与平台 Manifest；实际 Docker 版本行为仍待核实）。独立随机 128 位会话名和固定作用域标签；先按标签和名称前缀查容器、网络、卷残留，有残留拒绝任何创建及删除。只创建一个 internal bridge IPv4 网络，检查后再创建一个 `--pull=never`、linux/amd64、入口 `/bin/false` 的未启动容器。非 root UID/GID 10000、只读根、ALL capabilities 移除、no-new-privileges、private IPC/cgroup、runc、512 MiB 内存与同等 memory-swap、1 CPU、128 PID、禁止重启及健康检查、停止态 log-driver=none；仅声明 /tmp 32 MiB、data 64 MiB、log 32 MiB 三个 noexec/nosuid/nodev tmpfs，无发布端口、host namespace、设备、宿主挂载、Docker Socket、环境覆盖、秘密文件和数据卷。实际 inspect 检查容器 ID、名称、标签、目标 ID、平台 Manifest、从未启动状态及配置；允许创建态网络 ID 空表示但不视为实际运行网络证据。

正常与失败均尝试按本会话唯一标签、精确名称、返回的完整资源 ID 和实际 inspect 重新核实后清理；创建响应丢失时仅允许核实本次唯一资源并继续报告失败。先容器后网络，无 force、prune、stop、start、run 或镜像删除；容器回收未确认则拒绝删除网络，未知或已经运行的对象保留，最终查固定标签及名称前缀残留。查询/网络创建限 30 秒，容器创建限 120 秒，不自动重试，不输出原始 Docker stdout/stderr、主机路径或秘密。真实停止态入口会短暂修改本机 Docker 资源，须维护者显式选择执行；不能用此机制保证 daemon 崩溃、并发外部修改或超时后延迟创建的绝对回收，失败应保留诊断，下一次先检查残留。

协作 Node.js 22.16.0 实际新专项 10/10（147.571264ms），零失败、取消、跳过；两份 MJS node --check 通过。原中文扫描器 Git Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在独立目录的两份候选及根配置占位实际检查 8 个文件通过。局部 TypeScript 5.8.3 checkJs 首次报告异常断言回调 unknown；加 Error 类型收窄后仅剩三个未恢复的动态导入模块缺失（非正式类型检查）。实际源码 Blob bf730594a40c92bb29087bb8f5e7ed7b3de42917、测试 ed8e0956c9d1ddaf29229a7318eafd5332c807b8 已匹配远端 Blob；真实 Docker 未执行。错误复盘全文已取得并核对 E-103/E-143/E-176/E-187/E-219/E-220/E-221/E-222/E-228/E-235/E-237/E-238 等相关条目，未完成逐段全文通读。协作环境缺少固定 pnpm/Vite+ 和真实 Docker。

Windows 集中验收：`pnpm run test:sparkplug:broker:stopped && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。全部通过后，维护者若明确选择实际停止态创建，执行 `pnpm run sparkplug:broker:stopped --confirm-sparkplug-stopped-only`；预期 SPARKPLUG_BROKER_STOPPED_ISOLATION_VERIFIED、containersCreated=1、networksCreated=1、resourcesReclaimed=true、residualResources=false、stoppedIsolationVerified=true；runtimeIsolationVerified、secretFilesCreated、licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted 均 false，退出码 0。失败不得重复执行、强制删除或通过放宽安全校验绕过，应先保留实际诊断并确认归属。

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

已复核 HiveMQ File RBAC 4.6.20 固定提交 7d52639009d67abb65149aac3643872bbae69d88 的 [ExtensionConstants](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/ExtensionConstants.java)（Blob 2487e69a53f7375335a049da3141fbe7b038c1ef）及 [ConfigResolver](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigResolver.java)（Blob 6a293e88a422eb0b1bd69d3d76dd148848f7ee0b）。现代凭据路径是扩展目录内 conf/credentials.xml，旧根目录 credentials.xml 存在时优先读取。未来实际启动前须继续拒绝旧路径覆盖，并单独核验只读凭据挂载、扩展读取及归档行为。此处只核对源码契约，不声称实际固定 JAR 扩展加载或认证兼容性已验证。

协作 Linux Node.js 22.16.0 实际新增专项 11/11（1589.261479ms），零失败、取消、跳过，包括固定 PowerShell 路径输入、三文件权限、协议白名单隔离、固定诊断、真实临时文件读写、哈希复核、五阶段权限失败回收、写入前篡改、外来文件及硬链接拒绝、CLI 参数拒绝、非 Windows 真实入口拒绝。原中文检查器在隔离目录实际检查 10 个自有或占位配置文件通过；三份 MJS node --check 及本地 TypeScript checkJs 通过（使用本地 Node 类型，非正式 Vite+）。对与 main 完全一致的原 MQTT NTFS 源码 da7e33006664f0343825f749a00ad9f6594e0f14 和新版本实际执行注入端口，旧/新 MQTT 权限脚本、命令参数、标准输入及固定角色阶段一致。三份最终实测 Git Blob 已核对：秘密租约 21fd088218107ab6deefb3425464638641aeb833、测试 8f5496d845245064afe5ef2534f7ed6606743ce9、共享权限 35d80de15d965f761a8d2fa752f6fb3180aa2a50；原 RBAC Blob ccb8cebfc2a7646afc38946f2af0f09de3983d77 原样保留。错误复盘全文已取得并核对相关条目，未逐段全文通读。协作环境无实际 Windows NTFS、Docker、固定 pnpm/Vite+，原 MQTT NTFS 与 RBAC 全部专项尚待维护者集中回归，不冒称运行。

Windows 集中质量：`pnpm run test:sparkplug:broker:secrets && pnpm run test:sparkplug:broker:rbac && pnpm run test:mqtt:docker:ntfs && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。新专项预计 10 通过/1 非 Windows 平台跳过，原 RBAC 4/4、MQTT NTFS 8/8，零失败零警告。质量通过后，维护者若明确选择本机临时凭据核验，执行 `pnpm run sparkplug:broker:secrets --confirm-sparkplug-secret-lease`。预期 SPARKPLUG_BROKER_SECRET_LEASE_VERIFIED、secretFilesVerified=3、directoryProtected=true、independentRolePasswords=true、rbacHashesVerified=true、readbackVerified=true、secretsReclaimed=true；dockerMountVerified、licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted、containersCreated 均 false，退出码 0。失败须保留脱敏诊断；如回收未确认，先核查本次目录归属，不自动重试或递归删除。

该阶段仅验证主机侧一次性凭据文件的 ACL、内容与回收，不是容器 UID 10000 文件访问、Docker 挂载、Java 内存/文件行为、实际 Broker 认证/授权或运行隔离验收。回收为逻辑删除，不承诺 SSD、备份或 JS 字符串内存的安全擦除，不抵御本机管理员、同用户恶意并发或进程强制终止。测试使用独立短命随机测试口令、注入的权限替身与本地临时文件，不是 Windows ACL 实测；真实入口不会以 POSIX 模式降级。现有固定候选镜像和停止态入口不改变，不重建、导出、扫描镜像，不重复 XSD、许可或停止态验收；不创建容器、不运行 Broker、不接入现场设备。完整许可义务、镜像安全、扩展兼容、SP-B01～08 与启动准入仍未关闭，下一批须独立准备受控只读挂载和扩展配置兼容证据。

## 2026-12-08 · A9-14b2 临时凭据实机关闭与只读挂载候选

维护者 Windows 在 PR #289 完成新租约专项 10 通过/1 个非 Windows 平台跳过/0 失败（1197.583ms）、RBAC 4/4、原 MQTT NTFS 8/8，合计 22/23、无失败；11 个 TSConfig 消费端、中文 650 文件、Vite+ 802 个格式文件/615 个受检文件零警告/Lint/类型错误、112 份 Markdown 与 Git 差异检查通过。最终三份格式提交 9c7ba6ef2b989eef9c485dc38a46b5653704e8ac 已推送，经实际差异审查未发现业务逻辑变化。真实 Windows SPARKPLUG_BROKER_SECRET_LEASE_VERIFIED 退出码 0，secretFilesVerified=3，directoryProtected、independentRolePasswords、rbacHashesVerified、readbackVerified、secretsReclaimed 均 true；Docker 挂载、完整许可、镜像安全、扩展兼容、运行隔离、启动及容器创建仍 false。经维护者明确授权 PR #289 Squash 合入 main 074aa9b877fef779227383b55a62753bbba1d323，合并树 bc624cc69876938a834e51a1d46109f85689ba22 与验收树一致。

A9-14b2 只读凭据挂载候选：新增 `scripts/sparkplug-broker-mount.mjs`，复用真实 Windows NTFS 临时租约、固定候选镜像身份、已验收停止态 Runner 与精确回收。只允许该租约下固定 credentials.xml 单文件，以 `--mount type=bind,src=...,dst=/opt/hivemq/extensions/hivemq-file-rbac-extension/conf/credentials.xml,readonly,bind-propagation=rprivate` 注入。拒绝 UNC、相对路径、路径穿越、CSV 注入、非固定名称、旧凭据目录及明文角色口令文件。按原 MQTT 已审核表示核对 Windows 盘符路径及 `/run/desktop/mnt/host/`、`/host_mnt/` 的精确映射。要求 HostConfig.Mounts 恰为一个固定只读 bind、rprivate、不可自动创建源路径，实际 Mounts 唯一固定目标且 RW=false，允许原三处 tmpfs 声明，不接受未知、重复、额外或可写挂载。默认原停止态模式仍禁止全部宿主绑定。保留固定 `/bin/false`、internal 网络、固定身份、非 root、无端口、资源限额和原回收台账；不调用 start/run/exec/cp。新增独立显式入口，默认 ready 只执行替身测试。

原三文件租约附加 assertCurrent：写入回读后记录各自长度及内存中的 SHA-256，挂载会话前后以文件句柄和 lstat 复核原目录、dev/ino、单硬链接、长度及有界回读摘要，拒绝等长篡改；释放成功后清除摘要记录，回收失败不报告通过。先尝试回收本次 Docker 容器和网络，再回收本次主机秘密；即使停止态失败也尝试释放秘密，不能据此断言失败时 Docker 内部残留或挂载引用已消失。报告只输出固定状态与数量，不输出路径、明文、哈希或 Docker 原始内容。

协作 Node.js 22.16.0 实际执行新增独立 `sparkplug-broker-mount.cases.mjs` 8/8（133.958211ms），零失败、取消、跳过；新模块与新测试经 node --check，远端 Blob 分别 f84d2a3c1a1dc69efd5edf05c999a557d2e5ad02、07ef9fdaff0870bbe0086e3809ba520c591f4223，与实测字节一致。另从 GitHub 实际 Blob 944a732f093a89d5757a1f74378c0cd6bef385be/05e5cf0fa024c1a3c68243d1867f550cad556807 读取改后停止态源码和用例，在 V8 隔离环境以模拟 Node Buffer/深比较/断言端口执行 15 项通过、0 失败；显式排除 1 个真实 CLI 子进程用例，非 Node 原生测试。租约同内容复核 Blob 8113047874eee09d714ca179d183b6cb380c9bf3 与对应新增测试 afc61a5055426d76b84b07ac2c5604d9a4156297 尚未在完整 Node 仓库运行。协作环境无法解析 github.com 以拉取完整工作区；固定 Vite+、全仓中文门禁、文档检查、真实 Windows/Docker 联动及完整相关回归待维护者执行。错误复盘全文已获取并筛查相关条目，未逐段全文通读。

Windows 定向质量链：`pnpm run test:sparkplug:broker:mount && pnpm run test:sparkplug:broker:stopped && pnpm run test:sparkplug:broker:secrets && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期挂载 8/8、停止态 16/16、租约 11 通过/1 个非 Windows 平台跳过、零失败零警告。质量通过后单次显式执行 `pnpm run sparkplug:broker:mount --confirm-sparkplug-credential-mount`，预期 SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED、dockerMountVerified=true、credentialMountCount=1、containersCreated=1、networksCreated=1、resourcesReclaimed=true、residualResources=false、secretFilesCreated=true、secretsReclaimed=true、plaintextRolePasswordsMounted=false、credentialReadVerified=false、runtimeIsolationVerified=false、licenseReviewComplete=false、imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false，退出 0。失败保留固定诊断，不自动重试或强制删除。

本批只验证 Docker 停止态挂载声明及主机租约联动，不能证明实际挂载可读性、UID/GID 10000 读取权限、JVM 文件访问、扩展配置解析/归档、认证或运行隔离。上游现代路径已在前批核实，旧路径覆盖仍须实际启动前独立检查。源文件权限沿用已通过的 Windows NTFS 核验，不修改全局 Docker 配置、不重新构建、导出或扫描镜像、不重复已独立验收的 XSD、许可和主机真实租约入口，不启动 Broker、不连接真实设备、不开放写入，完整许可、安全和 SP-B01～08 不关闭。临时文件逻辑删除不代表安全擦除，不能抵御同用户恶意并发或强制终止。

## 2026-12-08 · A9-14b2 只读凭据挂载入口阻塞与修复候选

维护者 Windows 在 PR #290 的旧代码上实际通过挂载 8/8、停止态 16/16、临时凭据 11 通过/1 个非 Windows 平台跳过，合计 35 通过、0 失败；共享配置 11 个 TSConfig 消费端、中文 652 文件、Markdown 112 份及 Git 差异检查通过。格式提交 8536856259fa2775baac2a9b29a19a018c5136cb 已推送。Vite+ 804 格式文件/617 受检文件仍有一条 eslint(no-control-regex) 警告，真实挂载入口在动态导入停止态模块时报告 unsettled top-level await、退出 13；维护者再次拉取仍为同一旧提交，重复验证未取得新的挂载证据。不能宣告本批验收通过。

E-241/E-242 修复候选：将原挂载错误类型、目标、来源校验、参数构造及双层挂载核验移至无副作用的 `scripts/sparkplug-broker-mount-contract.mjs`；停止态模块只依赖共享契约，原挂载 CLI 保留旧导出及显式确认参数，消除 CLI 顶层 await 动态导入与反向静态依赖的循环。来源检查逐码元拒绝 ASCII 0～31 和 127，原 CSV/路径/只读检查保持不变；不关闭 Lint 规则。

协作 Node.js 22.16.0 用与基线 Git Blob 一致的原挂载及停止态源码，在隔离临时目录、Docker Runner 与秘密模块替身下运行新增正确确认参数的子进程回归，旧代码实际失败（13 不等于 1）。修复后四份 MJS 语法检查及挂载专项 10/10（319.179241ms）通过，无失败、取消、跳过；新增穷举 33 个 ASCII 控制字符并保留合法空格，以及两个入口真实 Node 模块加载、替身到达、固定脱敏错误和退出 1 的回归。测试使用实际修改源码及原挂载回归，Docker Runner 和秘密模块在协作临时目录为替身，未执行真实 Docker 或 NTFS。四份源码及测试的 Git Blob 分别为 b4f74dcef27a3543838ca0e3b8de8d334f2cea9c、0cc9bac8f9f829e1de252b7acb52b7d91fbb39a6、e755f04dea0f1f1c3fe432c52ada7b441a4eaedc、36b4416079126afe456282d20a159f4f25afbb42（挂载入口、共享契约、停止态、挂载测试）。正式固定 Windows Node/Vite+、改后停止态全量回归和真实挂载仍待验收。错误复盘全文已取得并筛查 E-010/E-147/E-240 等相关条目，尚未逐段全文通读。

维护者快进到修复提交后执行 `pnpm run test:sparkplug:broker:mount && pnpm run test:sparkplug:broker:stopped && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期挂载 10/10、停止态 16/16、零警告零错误；质量门禁通过后再单次显式执行 `pnpm run sparkplug:broker:mount --confirm-sparkplug-credential-mount`，要求原报告全部约束及退出码 0。

PR #290 保持 Draft，Assignee adui-dev；不改变固定镜像、权限租约、停止态入口 /bin/false、internal 网络、只读单文件绑定、精确回收或生产安全门禁，不新增依赖，不启动 Broker，不重复镜像构建、内容导出、漏洞扫描或已通过的独立主机凭据验收。

## 2026-12-08 · A9-14b2 只读挂载验收关闭与独立凭据读取候选

维护者 Windows 快进至 PR #290 修复提交 `08d49577e21edbac6ce6a42f1778c5cfa52cf1eb`，挂载 10/10（282.2611ms）、停止态 16/16（174.8592ms），零失败、取消和跳过；沿用旧提交未改变的临时凭据 11 通过/1 平台跳过，累计 37 通过/1 跳过。共享配置 11 个 TSConfig 消费端、中文文案 653 文件、Vite+ 805 个格式文件/618 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。格式化后工作区干净，无新增格式提交。真实固定候选镜像挂载返回 SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED、退出 0，唯一绑定、停止态隔离、Docker 资源及秘密回收均 true、无残留、明文口令未挂载；实际凭据读取、运行隔离、完整许可、镜像安全、扩展兼容、启动准入及 Broker 启动均 false。E-241/E-242 按 Windows 实测关闭。经维护者授权，PR #290 Squash 合入 main `c605703b6111353f94f000c16dad6d1c512394ae`，Git Tree `cd7ac07aa7d2e37fa6f2713df81d0472ec46e3f9` 与验收提交完全一致。

新增独立读取探针候选 `scripts/sparkplug-broker-read.mjs`，复用已验收固定 Image ID/平台清单、Windows NTFS 三文件租约与双层挂载契约。不修改原停止态 `/bin/false` 入口。真实入口只在 Windows 接受唯一参数 `--confirm-sparkplug-credential-read`，不接受用户镜像、命令、路径或设备目标。单次随机会话、同范围残留预检、唯一只读 credentials.xml、`--network=none`（不创建网络）、UID/GID 10000、只读根、ALL capabilities 移除、no-new-privileges、private IPC/cgroup、runc、64 MiB 内存与等额 memory-swap、0.5 CPU、32 PID、禁止健康检查、重启和日志，不发布端口、不挂载明文角色口令。固定镜像默认禁止 Broker 启动；新探针唯一例外覆盖入口为固定 `/bin/sh -c` 程序，仅调用固定 Linux id/stat/sha256sum，无 Java、HiveMQ、协议进程或外部命令注入。创建后核对真实容器身份、固定命令、环境、权限、网络和挂载，再启动一次性读取探针，退出后再次核验隔离和退出状态。

再次取得 HiveMQ File RBAC 4.6.20 固定提交 7d52639009d67abb65149aac3643872bbae69d88 的 [ConfigResolver](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigResolver.java)（Blob 6a293e88a422eb0b1bd69d3d76dd148848f7ee0b）及 [ExtensionConstants](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/ExtensionConstants.java)（Blob 2487e69a53f7375335a049da3141fbe7b038c1ef），确认旧凭据 credentials.xml 与旧扩展配置 extension-config.xml 均在存在时优先。探针确认扩展目录可遍历、两处旧路径不存在且不是悬空链接、现代两个固定 XML 为非符号链接普通文件；实际读取凭据（1～65536 字节）和固定扩展配置（286 字节）的 SHA-256。仅捕获严格两行私有输出，与租约初始回读摘要及自有固定扩展配置摘要分别匹配，不将摘要写入最终报告或日志，不将摘要、口令作为命令参数或环境变量。租约新内部 assertCredentialDigest 在原身份、长度、摘要复核之后比较同一租约，回收后再复核租约才释放。只处理确切会话、名称和镜像身份一致的容器，启动失败仅停止已经确认属于本次的固定探针，不强制删除；未知资源、回收失败或残留不报告通过。

协作环境已通过 GitHub 实际候选源码 Blob 08409511e4132ab2d64c5fa094deb7f06f6b8d9c、测试 Blob b307f056b365de1d5e3c7888c864b851a667ed6b 与原共享契约，在 V8 隔离环境以 Node Buffer/摘要/深比较/断言替身执行 11 项纯编排用例，11/11 通过；两项真实 Node CLI 子进程测试未执行，新增租约摘要专项未执行。协作容器 Node.js 22.16.0 独立计算固定配置长度 286、SHA-256 901db368ab0b3a88ce256914ac956c3f0cfca101551698762e07a14066f1a5ac，与已验收固定镜像库存相同。复制实际生成的固定 Shell 程序至协作临时目录，/bin/sh -n 通过，非 UID 10000 真实执行退出 1、未读取凭据。不是固定候选镜像的实际读取；协作环境无法解析 github.com 拉取完整工作区，无 Docker、正式 Vite+，因此未宣称完整 Node、正式工具链或 Windows 真实读取通过。错误复盘全文已获取并审查相关条目，未逐段全文通读。

Windows 增量验收：`pnpm run test:sparkplug:broker:read && pnpm run test:sparkplug:broker:secrets && pnpm run test:sparkplug:broker:mount && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；预期读取 13/13、凭据 12 通过/1 平台跳过、挂载 10/10，合计 35 通过/1 跳过、零失败和零警告。前序停止态隔离模块未改，不要求重复已通过的真实停止态、镜像构建、导出、漏洞扫描或独立临时租约入口。质量通过后，单次显式执行 `pnpm run sparkplug:broker:read --confirm-sparkplug-credential-read`；预期 SPARKPLUG_BROKER_CREDENTIAL_READ_VERIFIED、probeUid=probeGid=10000、probeContainersCreated=1、networksCreated=0、credentialMountCount=1、dockerMountVerified=true、credentialReadVerified=true、legacyCredentialAbsent=true、legacyExtensionConfigAbsent=true、extensionConfigReadVerified=true、resourcesReclaimed=true、secretsReclaimed=true、residualResources=false，其他运行准入标志保持 false，退出 0。

本批只证明限定探针内读取和文件路径契约，不证明 HiveMQ/JVM 实际读取、XML schema 完整合法、扩展 ABI、配置重载或归档行为、RBAC 认证授权和 Will、Broker 运行隔离、完整许可与镜像安全。未单独取得启动准入和授权时，licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false；SP-B01～08 不关闭，不启动 Broker、不接入真实设备、不开放写入或生产网络。探针使用的 Ubuntu coreutils 在固定镜像实际可用性待实机核验，缺失即失败，不拉取替代镜像、不扩大权限或改 ACL。

## 2026-12-08 · A9-14b2 凭据读取验收关闭与独立 JVM 预检候选

维护者 Windows 在 PR #291 完成读取 13/13、凭据租约 12 通过/1 非 Windows 平台跳过、挂载 10/10，合计 35 通过/1 跳过/0 失败；11 个 TSConfig 消费端、655 个中文文案文件、Vite+ 807 格式文件/620 受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。最终格式提交 `f699cb1698cc63e4020cb0a29fda926a95c35e90` 已推送，三份 MJS 差异审查仅格式调整，未发现业务或断言变化。真实固定镜像读取返回 SPARKPLUG_BROKER_CREDENTIAL_READ_VERIFIED、退出 0，UID/GID 10000:10000、单文件只读绑定、同一凭据与固定扩展配置读取、两旧路径不存在、资源和秘密回收均通过；无网络创建、无残留、无明文口令挂载。运行隔离、完整许可、镜像安全、扩展兼容、启动准入、Broker 启动仍 false。经维护者授权 PR #291 Squash 合入 main `7046d2b4d037415cc28bef89a224354875dbbbc9`，Git Tree `2193c7a550b2a5cb8455377e256b48215c3beedb` 与最终验收提交一致。

新增 `scripts/sparkplug-broker-jvm.mjs` 独立 Windows 确认入口，只允许 `--confirm-sparkplug-jvm-preflight`。复用已验收固定镜像及清单、NTFS 三文件租约、同一 XML 单文件只读挂载、无网络模式、UID/GID 10000、只读根、全部 capability 移除、no-new-privileges、private IPC/cgroup、runc、无端口、无日志、无重启、精确回收。只在新模式允许专用 `/tmp` 16 MiB noexec/nosuid/nodev tmpfs、256 MiB 内存及等额 memory-swap、1 CPU、64 PID、60 秒执行超时。原 Shell 读取模式的固定命令、64 MiB 内存、0.5 CPU、32 PID、无 tmpfs 和报告不变；两模式共享内部编排，不提供任意命令、路径、镜像或 JVM 参数注入端口。

自有固定 Java 探针源码及压缩 Class 为 `scripts/sparkplug-jvm/AduiRbacProbe.java` 与 `AduiRbacProbe.class.gz`。Java 21.0.12.1 执行 `javac --release 11 -g:none -encoding UTF-8 AduiRbacProbe.java`，得到 10141 字节 Java 11 Class（major 55）；源码 9488 字节，SHA-256 0bd9c8769c36c886db4550ca656e5f306f7f54a9fcd383c43168c786122a69a7；Class SHA-256 1b57b314e38043f257b9affb494c5984c831c81a295ced514a7f79ad87ff0734；`gzip -n -9 -c AduiRbacProbe.class` 生成 4933 字节压缩产物，SHA-256 1c33652c22ec5bc22847fa72c39f51e77b310de398962b34638d707127dec7c0。源码与压缩产物固定长度和摘要均需匹配，解压有界，Class 魔数、版本和摘要二次核验；容器内再次校验 Class SHA-256。维护者不需安装 JDK、不引入第三方依赖；更新源码必须重新审阅、编译、复核并同步固定摘要，不允许任意外来 Class。根 .dockerignore 排除自有探针源码及压缩 Class 目录，不把该产物纳入正式构建上下文。

固定 Shell 先按原路径规则拒绝旧 XML，并写入、核验自有 Class 与关闭 Logback 的固定配置于私有 tmpfs；清除 Java 选项环境覆盖，仅调用固定 `/opt/java/openjdk/bin/java`（JRE 21），禁 Attach 与 PerfData、禁外部 DTD/Schema、有限堆/元空间及线程栈。Java 只通过固定 URLClassLoader 装入实际 Broker 和 RBAC JAR，核对 SDK ExtensionMain 与 FileAuthMain 可赋值及方法签名、固定来源 JAR、JAXB 类来源；不实例化 FileAuthMain、不调用 extensionStart/extensionStop 或 Broker 入口。实际 XmlParser 直接反序列化两份 XML，不以默认配置回退冒充解析；校验 HASHED、60 秒、失败不委托、2 用户/2 角色/10 精确 Topic 权限、角色绑定、QoS/Retain/Shared 及独立规范盐/哈希，并调用实际 ConfigCredentialsValidator 拒绝缺失用户负向对照；实际 Hashing 公共金样和 JRE PBKDF2WithHmacSHA512 比对。归档目录前后不存在，不测试修改或归档；实际角色明文口令不传入容器。只捕获固定成功标记和原两文件摘要，最终报告不含凭据、摘要或原始异常。

协作实际 Java 21.0.12.1 编译通过，Java 错误参数及缺失固定 JAR 两次实际执行退出 1，不输出报告；尚未在实际 HiveMQ JAR 或 Docker 内执行。Java 源 Git Blob 9a3434fb718be9e41855ca4b8dd90644684c85ff、压缩 Class Blob edd5d2c7e0d5fc959c03a7ad3334bd35535b4603，已与协作实测文件逐字节 Git SHA 核对。Node.js 22.16.0 实际执行固定编译产物模块（Blob a94b06ded5c4d8fa7840710680f102593fef0cf0），完整性、篡改拒绝及 14411 字符 Shell 片段通过，/bin/sh -n 通过。另从实际共享读取源码 Blob 18131f8261cf98dac5c6318531a245726c1c4d41 与测试 Blob a895fc9bdd589b46a36cc615d815a4379a4e9599 在 V8 隔离替身环境执行原 11 项与新增 5 项纯编排用例 16/16，摘要、JVM 片段生成、Node Buffer/断言为替身。20 项合并 Node 原生测试尚未整体运行，其中三个 CLI 子进程用例未运行、一个编译产物用例有上述独立局部 Node 证据。协作环境无 Docker、正式 Vite+，无法解析 github.com 拉取完整工作区；错误复盘全文已取得并查阅相关条目，未逐段全文通读。

Windows 增量验收：`pnpm run test:sparkplug:broker:read && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期原读取 13 项加 JVM 7 项合计 20/20、零警告错误。质量通过后单次显式执行 `pnpm run sparkplug:broker:jvm --confirm-sparkplug-jvm-preflight`，预期 SPARKPLUG_BROKER_JVM_PREFLIGHT_VERIFIED、jvmParserVerified=true、sdkLinkageVerified=true、parsedUsers=2、parsedRoles=2、parsedPermissions=10、hashingFixtureVerified=true、validatorNegativeControlRejected=true、credentialArchiveCreated=false、credentialReadVerified=true、dockerMountVerified=true、两旧路径不存在、resourcesReclaimed=true、secretsReclaimed=true、residualResources=false，退出 0。固定 JRE 可执行文件、JAR 类布局/链接及资源预算仅候选，缺失或异常即拒绝；不启动 Broker、不自动重试、不修改 ACL 或扩大权限。

独立 URLClassLoader 的链接和 XML 解析不等价于 HiveMQ 实际扩展装载器、SDK Services 生命周期、定时任务、日志、归档、RBAC 认证/授权或 Will。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false，SP-B01～08 仍待独立验证。不得据 JVM 预检成功自动授权 Broker 启动。无需重建镜像、重复扫描/导出或重新安装依赖；不接入真实设备、不开放写入。

## 2026-12-08 · A9-14b2 JVM 实机验收关闭与运行准入评审

维护者 Windows 在 PR #292 完成 Node 原生读取及 JVM 专项 20/20（459.7939ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 657 文件、Vite+ 809 个格式文件/622 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。最终格式提交 `7b6509a573a467b57744b8c258bc35a977e4af7f` 已推送，三份 MJS 差异审查仅格式调整。真实固定镜像 JVM 报告 `SPARKPLUG_BROKER_JVM_PREFLIGHT_VERIFIED`、退出 0；UID/GID 10000、两份 XML 读取、两处旧路径不存在、实际解析、SDK 链接、2 用户/2 角色/10 权限、哈希金样、缺失用户负向对照、无归档、资源与秘密回收均通过。无网络创建、无残留、无明文口令挂载。维护者明确授权后 PR #292 Squash 合入 main `647ae86e612ddd66b5ec04a558abee90ec2646de`，Git Tree `c5ea081b680698ac704564a855beda7c4e4c1750` 与验收提交一致。

下一阶段见 [Sparkplug 独立 Broker 运行准入评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。固定版本上游源码核实：run.sh 要求 home 可写且启用 OOM 堆转储；Broker 扩展系统和 RBAC 主类可能记录错误或无认证 provider 警告而不退出进程。后续保持只读根，固定独立启动入口，不能以进程或监听代替正反向认证；缺失扩展按外层门禁失败关闭。历史基础 JRE 风险修复延期不等于组合镜像风险接受；实际制品许可、组合镜像风险处置与独立单次授权仍缺失。本轮仅设计与文档，不创建/启动容器，不改依赖、配置或代码，不重复已通过专项。SP-B01～08 及所有运行/生产准入标志仍 false。

本轮为文档变更，未执行完整 Node、Vite+ 或真实 Docker；维护者仅需执行 vp check、docs:check 与 Git 差异检查，无须重复前序实机 JVM 预检。

## 2026-12-08 · A9-14b2 运行准入评审验收关闭与 Java 风险补证候选

维护者 Windows 在 PR #293 完成 Vite+ 810 个格式文件、622 个受检文件零警告、Lint 与类型错误，113 份 Markdown 和 Git 差异检查通过。最终格式提交 `3f95f23c9bf5fe34951dd652310c5b3addcd7d0c` 已推送，实际差异仅一份 Markdown 表格排版。经维护者明确授权 Squash 合入 main `42ef6195640827d19d766257bdd9d9b47cb8e373`，Git Tree `2011fea6790e358c720fae43430843fcb9873a6a` 与验收提交完全一致。该文档合并不构成独立风险接受或 Broker 启动授权。

新增 `scripts/sparkplug-broker-risk-evidence.mjs`，只接受 Windows 本机唯一确认参数 `--confirm-sparkplug-java-risk-review`。复用现有固定发行包读取、受限 ZIP 提取和已验收候选库存，核对官方 SBOM JSON 与五份公开许可材料的长度、SHA-256 和 UTF-8 字节解码；确认原官方 SBOM 顶层 58 项，保留五份许可原文，供实际材料义务人工评审，不以摘要或上游 LICENSE 替代实际文件，不擅自选择许可证。复用现有本机 Docker Runner 及 `inspectFixedSparkplugImage` 前后核对固定组合镜像与平台清单，不接受可变标签、任意镜像、任意文件、任意命令或外部报告。

已核对 [Docker Scout SBOM CLI](https://docs.docker.com/reference/cli/docker/scout/sbom/) 与 [Docker Scout CVE CLI](https://docs.docker.com/reference/cli/docker/scout/cves/) 官方参数：`local://` 只从本地镜像存储解析，不回退镜像注册表；不意味着扫描器完全离线，漏洞数据库查询可能需要网络。先查询版本和固定组合镜像 CycloneDX SBOM，再投影实际识别的 Maven PURL（最多 2048 个组件、8 层嵌套，去除重复 PURL，区分 type=pom）。按原 PURL 的 group/name/version 字段（保持编码原值，忽略 qualifier）比较非 POM 组件与官方顶层 SBOM，保留实际识别清单、官方缺项和额外识别项。额外项不是已证明属于 RBAC 的全部依赖，匹配不证明分类器、制品字节或 shaded JAR 完整覆盖。零非 POM Maven 识别即阻断。只调用固定 `scout cves --exit-code --format packages --only-package-type maven --platform linux/amd64 local://固定组合镜像ID` 取证，不调用原基础 JRE 扫描入口，不使用 --ignore-base、--only-fixed 或严重性过滤；基础 JRE 历史 260 项及退出 2 保持原样。Maven 过滤限定报告范围，不声称扫描器内部不索引基础镜像。扫描器版本、起止时刻、SBOM 摘要、原始标准输出及摘要保留在 JSON；每次查询/扫描有界，SBOM 与扫描分别最多 300 秒，沿用 Runner 1 MiB 输出上限，外部异常和 stderr 不回显。退出 0 仅表示扫描器未报告发现，退出 2 表示扫描发现且须有实际标准输出，其他退出/输出缺失/身份漂移均拒绝并退出 1。

协作 Linux Node.js 22.16.0 已实际执行两份候选源码语法检查与 10 项 Node 原生测试（237.4805ms），10/10、0 失败/取消/跳过。覆盖六份材料摘要与实际 UTF-8 原文、Maven/POM/嵌套/非法结构、实际 SHA-256、镜像身份和架构漂移、扫描错误/空证据/超限、退出 0/2 与拒绝风险标志、非法和正确确认参数子进程；正确确认参数在 Linux 验证平台拒绝，Windows Runner 替身到达路径待本机复验。实际源码 Git Blob `163563a8e29bc0e3fc5fca2ee5bc599c8ef397bc`、测试 `9c155b46c8e0d82bfaad384b3e11a960659ff65a` 与本地实测字节完全一致。Docker、官方固定 ZIP 读取、真实 Scout 输出、正式 Vite+ 与全仓中文及文档检查尚未实测，协作环境 DNS 无法拉取完整工作区。错误复盘全文已获取并核对相关条目，未逐段全文通读。

Windows 增量验收：`pnpm run test:sparkplug:broker:risk && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 10/10、零警告错误、113 份 Markdown。质量通过后只需一次显式 `pnpm run sparkplug:broker:risk --confirm-sparkplug-java-risk-review`；亦可直接用 `node scripts/sparkplug-broker-risk-evidence.mjs --confirm-sparkplug-java-risk-review` 将 JSON 标准输出保存至本机非生产临时文件，立即记录退出码，按需提供经审查的报告。预期状态为 SPARKPLUG_JAVA_SCAN_FINDINGS（退出 2）或 SPARKPLUG_JAVA_SCAN_NO_FINDINGS_REPORTED（退出 0），具体包数、缺项和风险数不得预填。两种均不签发启动许可。若退出 1 或报告不完整，保留固定诊断、不自动重扫或换镜像；优先定位实际 Scanner 格式/本地镜像解析或材料问题。默认 ready 仅运行新增离线测试。

本批新增的是固定组合镜像 Java 风险和实际许可材料取证能力，不是完整 SBOM、完整许可法律结论、漏洞可达性分析、镜像安全通过或风险接受。报告只在维护者显式命令后产生，不自动写入仓库或上传；原文与扫描输出仅供本机审核（分享前核对可能存在的本机路径等信息），不创建容器、网络或秘密，不启动 Broker、不重建、导出、拉取镜像，不重复基础 JRE 历史扫描，不新增第三方依赖，不开放生产和设备写入。licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 仍 false；SP-B01～08 不关闭。

## 2026-12-08 · A9-14b2 组合镜像 SBOM 读取阻塞与修复候选

维护者 Windows 在 `40e78342d1dfba8a1714acadcc4eff0b94f7d7bc` 对应工作区通过风险专项 10/10（247.1511ms）、共享配置 11 个 TSConfig 消费端、中文文案 659 文件、Vite+ 812 个格式文件/624 个受检文件零警告、Lint 与类型错误、113 份 Markdown 和 Git 差异检查；格式提交已推送。实际风险入口报告“Sparkplug 组合镜像风险取证失败：组合镜像 SBOM 读取”，退出 1，未取得实际 SBOM 或 Maven CVE 证据，故不关闭 PR #294。原错误合并了非零退出、子进程异常与 1 MiB 输出超限；仅凭旧日志不能确定本机唯一根因。

仅固定形式 `scout sbom --format cyclonedx --platform linux/amd64 local://sha256:固定摘要` 的共享本机 Runner 捕获及风险读取上限提高到 8 MiB，其他 Docker 调用、Maven CVE 与许可材料仍为 1 MiB；保留 300 秒超时、固定身份前后核验、组件数量/深度门禁。诊断区分输出超限、超时、命令缺失、权限、其他子进程异常和扫描器退出异常或输出无效；仅记录固定阶段、退出码与已捕获输出字节数，不回显外部 stderr、路径或原始异常。成功报告补充 `scoutBomBytes` 和 `scoutBomOutputLimit`。不自动重试、切换镜像引用、拉取或重建镜像，不重复基础 JRE 历史 260 项扫描，不创建容器或启动 Broker，风险及启动门禁保持 false。

协作 Linux Node.js 22.16.0 实际运行从候选相关函数独立还原的六项原生探针，6/6、0 失败/取消/跳过（319.707009ms）。真实 Node 子进程输出 2 MiB 在原 1 MiB 限额触发 ENOBUFS，在 8 MiB 限额完整捕获；覆盖命令预算隔离、较大 JSON、异常分类脱敏、双流超限及 CVE 旧限额和退出 2。该探针不是完整仓库测试；新增仓库专项三项，预期 13/13，待维护者 Windows 实测。协作环境无法解析 GitHub 域名克隆，未运行全仓 Vite+、文档检查或真实 Scout；错误复盘全文已获取并核对相关条目，未逐段全文通读。共享 Runner 静态回归亦待正式执行。

## 2026-12-08 · A9-14b2 Scout 空镜像引用阻塞与固定本地名称修复候选

维护者 Windows 在 `00f02b2126dd9cad4800e9eaab34b8711302d26f` 完成风险专项 13/13（351.8078ms）、OPC UA Docker Runner 16/16（78.5007ms）、共享配置 11 个消费端、中文 659 文件、Vite+ 812 格式/624 受检零警告错误、113 份文档及 Git 差异检查；工作区干净，无需格式提交。E-243 容量及诊断代码在上述范围复验通过。真实 SBOM 仍退出 1、stdout 0、stderr 202 字节、无系统错误；2026-12-08 15:04:10+08:00 独立诊断取得 Scout v1.28.0（git cfd5fa8a65edd1216b4a46e6797f1831dc40ae73）原文 `SBOM of image already cached, 244 packages indexed` 与 `could not parse reference: `。244 为缓存索引的全部包计数，不是 Maven 组件数或漏洞数。

E-244 候选：仓库原固定构建命令使用 `--load` 但不传 `--tag`，原 Scout 使用无名称目标摘要；空引用发生于缓存索引之后，命名元数据或旧缓存兼容问题是依据现有日志的解释，尚未获得 Scanner 内部实现或实机根因闭环。依据 [Scout SBOM CLI](https://docs.docker.com/reference/cli/docker/scout/sbom/)、[Docker 镜像标签](https://docs.docker.com/reference/cli/docker/image/tag/) 和 [Scout 缓存配置](https://docs.docker.com/scout/how-tos/configure-cli/)，新增固定本地别名 `adui-scada-lab/sparkplug-risk:sha256-43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f`。先通过原固定镜像身份和架构核验，再查询精确别名；缺失时仅从固定 Image ID 创建、已有时只复用同身份，其他身份、列表异常、创建失败或漂移即拒绝。SBOM 前、Maven CVE 前后均核对别名实际 Id，保留原目标/平台前后检查；仅扫描本地命名引用，不回退 registry。该操作须独占本机 Docker，不与其他 retag 或清理并发；前后核验不声称提供对抗恶意并发的原子标签锁。

真实入口仅在 Windows 接受新的唯一参数 `--confirm-sparkplug-java-risk-review-with-local-alias`，旧参数拒绝；显式执行可能增加一个持久的本地镜像标签，即使取证失败也保留，不主动删除镜像或覆盖已有名称，不改 Docker 全局配置。入口进程及子进程设置 `DOCKER_SCOUT_NO_CACHE=true`，请求绕过旧 SBOM 缓存，不清理全局缓存；可能重新索引组合镜像全部包，但 Maven CVE 仍限定 maven，不执行原 JRE 260 项历史 CVE 扫描。仅精确本地 SBOM 命令形式允许 8 MiB，其他输出、超时、组件门禁不变；新增空引用脱敏故障分类。报告补充 `scannerReference`、`scanAliasCreated`、`scanAliasRetained`；风险接受、完整许可及启动门禁保持 false，不重新构建、下载、导出、启动镜像或容器，不连接设备。

协作 Linux Node.js 22.16.0 使用独立还原的别名函数和容量判断、简化替身 Runner 实际通过六项探针，6/6、零失败/取消/跳过（111.065181ms），覆盖创建、复用、冲突、列表及创建失败、漂移、捕获范围；并非完整仓库专项或真实 Scout 验收。新增三项仓库专项，预期风险 16/16、OPC UA Runner 16/16；正式 Windows Vite+ 与真实扫描仍待复验。协作容器 DNS 不能直接克隆 GitHub；错误复盘全文已获取并核对相关条目，未逐段通读。

## 2026-12-08 · A9-14b2 真实组合镜像风险报告评审及处置候选

PR #294 已按维护者授权 Squash 合入 main `473ba7d04ed0f62ba95fd623efc93eb3f1d9b747`，最终验收 `6f0ef54fd02f4c08eed98c9c1d2c6f0397397769` 与合并 Git Tree `5cad9f89bfc6204642b3fe7c5acffd43c09ef86d` 一致。E-243/E-244 取证阻塞关闭；两次真实 Scout 均退出 2，固定本地别名创建及复用均通过。维护者提供第二次完整报告（75,463 字节，SHA-256 `afec01304ef7609c9e5bd4c2e843e0bc85670ace94f6b92392f4332337ee327a`），实际 Maven 37 项（1 严重/16 高危/18 中危/2 低危），7 个受影响组件；官方非 POM 56、Scout 48、共同 38、缺 18、额外 10。原始扫描及五份许可原文字节摘要重新计算一致，57 行纯文本/HTML 四字段一致；实际许可清单与官方非 POM 坐标精确匹配 44/56、缺 12，8 个 Netty 和 3 个 Metrics 模块为旧版本，另缺 SDK。基础 JRE 历史 260 项未重复扫描。Netty CVE-2026-75595 及其后续不完整修复公告已补查；固定 TCP 1883 配置没有声明 TLS/WebSocket/HTTP 监听，但实际运行风险和缺项可达性仍不作通过判断。

最终 Windows 重验实际风险专项 16/16（462.6125ms）、OPC UA Runner 16/16（89.4733ms），均无失败/取消/跳过；配置 11 个 TSConfig 消费端、中文 659 文件、Vite+ 812 格式/624 受检零警告错误、113 份 Markdown、Git 差异检查通过，工作区干净。第一次实机创建别名，SBOM 708,143 字节；第二次复用，708,203 字节；两次身份及组件计数相同。协作 Python 实际解析完整 JSON，重算扫描原文与五份许可材料哈希、逐项统计 37 个不同公告编号、验证坐标差集和两份许可清单四字段，均与上述记录一致；官方与 Scout BOM 原文未包含于报告，不能独立重算两个 BOM 摘要。重点公开公告抽核，不冒称全部逐条核验或实际可达性已测。本批未执行正式 Vite+ 或 docs:check、未执行 Docker；文档专项待维护者增量验收，不要求重复 32 项回归或真实扫描。

沿维护者既有非生产修复延期边界，建议保留固定候选，不因清零重建或手工替换 fat JAR，不复制原报告或许可原文到仓库。完整许可、镜像安全、风险接受、启动授权与 SP-B01～08 仍未完成，禁止启动、发布、再分发、生产网络及设备写入。后续集中实现 A9-14b3 固定会话与事前约束，必要离线核验未覆盖组件和调用路径，只有独立明确授权且具备隔离约束才可执行一次真实实验。本批为文档，不改执行入口、镜像、配置或依赖，不重扫、不重新安装。详见 [实际风险与许可处置评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。

## 2026-12-08 · A9-14b3 固定会话离线观察契约候选

入口：[Sparkplug 离线会话契约](../scripts/sparkplug-lab-session.mjs)。

PR #295 经维护者授权 Squash 合入 main `092fffba1fcc76f302b09b63dfa7c73e69e03121`，最终验收 `f164813a9f4812dc11e575b48f6139f071832639` 仅调整风险统计表格排版，Git Tree `bfb5b256d1e0f953bbad86716cc256d889500f8c` 一致；Windows Vite+ 812 格式/624 受检零警告错误、113 份 Markdown、Git 差异检查通过。合并不构成风险接受或启动许可。

A9-14b3 首批新增纯离线固定会话与观察契约：绑定原候选 Image ID、平台 Manifest、已收到的实际风险报告 SHA-256，固定随机会话标识格式、三个角色名称和资源标签、五个主题及 12 项越权观察用例。六阶段记录必须依次为准备、认证、ACL、正常断开、异常断开、回收；校验同一会话、递增累计时刻（120 秒仅为候选预算）、精确资源 ID、内部网络/零发布端口/零卷、正反向认证原因码、五项 SUBACK、固定出生/增量/Will 观察、独立客户端身份、唯一 BAD/null 与旧正常值零交付、逆序容器与同一网络回收。拒绝错代次、顺序、重复 ID、非法身份、额外字段、错误原因码、权限对照缺失、Will 或残留不一致。固定阶段脱敏，不回显外部证据原文。新增 `test:sparkplug:interop` 并接入 ready 与共享配置断言，不设真实运行 CLI。

本模块只验证测试夹具的归一化观察结构及约束，不装配真实 Docker 执行端口，不接收外部报告作为授权，不证明任何字段的现场真实性、实际资源所有权、完整容器隔离、认证 provider 或 Broker 原始 ACK、真实 Will、QoS 0 拒绝原因、观察窗口或 SP-B01～08 已通过。120 秒只是累计证据上限，不是操作超时或真实取消保证。实际 Edge 仍仅回环地址、Gateway 仅 broker-local，客户端固定 Docker 镜像/profile、真实包采集、过期死亡/断线/缺失扩展夹具、按实际台账回收及独立授权仍待实现。成功结果明确保留 startupAdmitted、brokerStarted、runtimeIsolationVerified、protocolInteropVerified=false；风险、许可、生产和设备写入门禁不改变，不创建资源、不启动 Broker、不重建或重扫镜像。固定身份和主题来自当前仓库与已评审报告，未修改既有接口或依赖。

协作 Linux Node.js 22.16.0 实际执行新增两份 MJS 的语法检查及 `node --test scripts/sparkplug-lab-session.cases.mjs`，9/9、0 失败/取消/跳过（98.814128ms）；实际测试源码 Blob `16d47e1324a1e2e09002a71157d4f4fe115968b4`、测试 Blob `4502125d11bf07b6a51398c69a4c3ae43ef5d62e` 与远端候选一致。协作容器无法解析 github.com 且无固定 Vite+ 或 pnpm；未执行完整仓库配置、中文检查、Vite+、文档门禁或实际 Docker。错误复盘全文已从固定提交获取并检查相关条目，未能逐段全文通读。Windows 集中验收仅新增专项、共享配置、中文、Vite+、文档与 Git 差异，不重复已完成 Scout 或 JVM。

## 2026-12-08 · A9-14b3 客户端固定 Docker profile 与角色凭据挂载候选

PR #296 已经维护者明确授权 Squash 合入 main `71f3a9cc103d9f93bb0b338ffb2d8aa61dfd614c`。最终验收提交 `f6f41f04c9e5fcf0260a99c03bb94e065eaf2507` 仅格式化两份 MJS，Git Tree `0e5d325e3ee6462a89eb87f7be522707bcb3a2df` 与合并树一致。维护者 Windows 离线会话专项 9/9（75.8633ms），共享配置 11 个 TSConfig 消费端、中文文案 661 个文件、Vite+ 814 格式/626 受检零警告错误、113 份 Markdown 与 Git 差异检查通过。该验收不构成实际 Broker 互操作或启动许可。

本批在既有 Edge 会话、SDK 装配及 Gateway MQTT 订阅内部增加显式 `broker-docker`，唯一固定地址为 `mqtt://sparkplug-broker:1883`。旧 `broker-local` 及 Edge 省略 profile 时仍为 `mqtt://127.0.0.1:18884`；其他 profile、任意地址及对象拒绝。不修改通用 Gateway 注册表、协议金样、MQTT 5 固定角色、五主题 SUBACK、观察屏障、Will、无重连及关闭规则。未来独占 internal 网络必须核验 Broker 别名实际归属，固定 DNS 字符串本身不代表安全隔离。

复用原只读挂载契约内部路径与双层 Mounts 核验，新增固定 Edge/Gateway 角色入口，仅允许同一个 Windows 临时租约目录的三份预期文件；拒绝额外字段、访问器、跨租约、角色交换和路径注入。Broker 仍仅可挂载原 credentials.xml；Edge 仅绑定 `/run/secrets/scada_sparkplug_edge_password`，Gateway 仅绑定 `/run/secrets/scada_sparkplug_gateway_password`。两客户端固定只读单文件 bind、rprivate、不自动创建源路径；核对请求 HostConfig.Mounts 与实际 Mounts，兼容原 Docker Desktop 路径映射，仅允许额外 /tmp tmpfs 目标，不接受其他明文口令、XML、重复或未知挂载、可写 bind。路径契约不证明实际 NTFS 权限、同租约文件身份或内容、UID 读取及 tmpfs 参数；真实执行端口仍须调用原租约 assertCurrent 并验证实际隔离、挂载及回收。

协作 Linux Node.js 22.16.0 实际完成新增挂载测试 5/5（103.650918ms）及两份 MJS 语法检查；Edge 与 Gateway 新增 profile 各 1/1（89.002057ms、235.466314ms）。后两项仅从新增用例提取必要夹具，运行实际候选 Edge 会话源码及 Gateway 订阅 TypeScript 源码；Gateway 使用 Node 实验性类型擦除、固定主题替身及 SDK 替身，不是完整仓库 MQTT.js 线上测试或正式类型检查。三个候选源码 Blob 分别为 `3b50cf43c638d23513a46da32f5a12f4f3fb143a`、`08b40c8e59b07580b405f2271ca46ceef193fd71`、`96ae7fc2b09a784edc9dd6dbe1a33e9af0f775f3`，实际挂载测试 Blob `613662b8886a67707309f7f9232474a647f18318` 与远端候选一致。新挂载测试从既有 mount 测试导入，两个 profile 用例追加原专项，沿用 ready，无新真实命令。协作无法克隆完整仓库（GitHub DNS 不可用），未运行固定 Vite+、pnpm、完整三项回归、正式类型检查、全仓中文及文档门禁或真实 Docker；错误复盘全文已获取并核对相关条目，未逐段全文通读。

维护者 Windows 增量验收执行 `pnpm run test:sparkplug:edge && pnpm run test:gateway:sparkplug:mqtt && pnpm run test:sparkplug:broker:mount && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。不要求重复无关 Scout、JVM 或真实 Broker 验收。

不新增第三方依赖、镜像、Compose、真实启动 CLI 或生产配置，不拉取、重建、扫描、创建或启动容器。尚缺实际客户端入口/镜像、固定网络和资源台账、原始 MQTT 包级观察、拒绝原因与观察窗、过期死亡/断线/缺失扩展夹具、风险处置及独立单次授权；SP-B01～08 未关闭，licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 与 protocolInteropVerified 仍不作通过判断。禁止生产部署、再分发、真实设备与写入。

## 2026-12-08 · A9-14b3 固定客户端会话入口与镜像候选

PR #297 已经维护者授权 Squash 合入 main `ad3436f7ca8f48dfddae93de715cc95df2117a87`，最终验收提交 `ea27255f1aaec2413d48dea67b5ae100fc0cfab9` 的五份文件仅格式化，Git Tree `0fc73793dc242aae6e0f9eeb7868d74c05736534` 与合并树完全一致。Windows Edge 11/11、Gateway Sparkplug MQTT 12/12（含真实 SDK 测试对端）、角色挂载 15/15，合计 38/38；Gateway TypeScript、共享配置 11 个 TSConfig 消费端、中文 662 文件、Vite+ 815 格式/627 受检零警告错误、113 份 Markdown 和 Git 差异检查通过。

协作环境 Node.js 22.16.0 实际运行新专项 9/9（238.516996ms，零失败、取消及跳过），包括两个真实 Node 默认拒绝子进程、角色/阶段确认、管道故障、顺序和关闭故障等用例；正向网络驱动和秘密读取为替身，四份候选文件与实测 Git Blob 一致。新增镜像阶段位置、复制路径、默认 CMD 及保留原最终目标已做局部静态核对；完整 Docker 配置测试、Vite+、中文、共享配置、文档检查及正式 Windows 验收未执行。协作环境未能直连 GitHub 拉取完整工作区，缺固定 pnpm/Vite+ 和 Docker；AI 错误复盘全文已获取并针对本次相关错误筛查，未完成逐段全文通读。

Windows 定向验收：`pnpm run test:sparkplug:client`、`pnpm run test:mqtt:docker:config`、`pnpm run config:check`、`pnpm run messages:check`、`vp check --fix`、`vp check`、`pnpm run docs:check`、`git diff --check`。不重复前批真实 SDK 与挂载回归，不运行实际 Docker。

30 秒为本批选择的候选进程协作取消预算，不保证强制终止或已回收全部资源；控制确认和本端 complete 不证明外部观察真实性、实际 Will 来源、无死亡观察窗口、ACL 或认证原因码。实际镜像构建及身份、UID/NTFS 读取、独占网络与资源台账、宿主硬截止和管道监督、原始 MQTT 包级证据、负向对照、风险处置及独立单次启动授权均待完成。未启动 Broker、未创建任何容器或网络、未重建或重扫 Broker 镜像；SP-B01～08 保持未关闭，startupAdmitted、protocolInteropVerified、brokerStarted、riskAccepted 等运行及安全标志仍不得置 true，禁止生产、再分发和真实设备写入。

## 2026-12-08 · A9-14b3 客户端镜像构建与固定身份取证候选

PR #298 经维护者明确授权 Squash 合入 main `4be7245d18169095032ca948d3da1fbbebe655b0`，最终验收提交 `166f30200a9214ac14678637140da419475c9e09` 与合并 Git Tree `72e8374fb04817ef0ea9eeb2780279d7475f23e3` 完全一致。维护者 Windows 增量 Sparkplug 客户端 9/9，Vite+ 819 个格式文件、631 个受检文件零警告、Lint 或类型错误；此前两处方法绑定警告已关闭。首次验收 Docker 静态配置 7/7、共享配置 11 个消费端、中文 666 文件、Markdown 113 份。合并不构成运行或风险授权。

协作 Linux Node.js 22.16.0 独立执行新源码与测试 7/7，零失败、取消、跳过（207.452294ms）；真实临时 Git 仓库归档与解包，其他 Docker 调用为替身。实测两份源码 Git Blob 与远端一致：构建 `1cdc6c079f1bee3949b589e13044dc8a7d4b4ae6`、测试 `6300f8d82264d533fc8c4dec51c7124f3d540b7d`。协作环境无法直接克隆仓库，缺固定 Vite+/pnpm 和 Docker，未执行正式配置、中文、文档及真实构建。AI 错误复盘全文已取得，核对相关方法绑定、归档、Buildx 身份及失败回收条目，未完成逐段全文通读。

离线新增 `pnpm run test:sparkplug:client:build`，纳入 ready 与共享配置断言；真实构建独立于 ready。Windows 增量验收：先执行新专项、config:check、messages:check、vp check --fix、vp check、docs:check 和 git diff --check；通过后如有格式改动应提交，以当前已提交源码执行真实构建确认参数。只分享脱敏 JSON 与退出码，无需重复已完成的 Broker 风险、JVM、许可证、挂载及客户端会话专项。

本批仅构建候选，不执行 Docker run/create/start 或 Compose up，不启动 Broker 或客户端，不建立实验运行网络、不创建口令、不重建或重扫 Broker。实际镜像与平台身份取证、UID/NTFS 凭据读取、独占网络、资源回收、宿主监督和真实包级观察仍待验证；SP-B01～08 不关闭，风险接受、完整许可、镜像安全、扩展兼容、运行隔离、互操作、启动准入及生产设备写入均保持拒绝。

## 2026-12-08 · A9-15 HTTP / REST 固定只读协议候选

维护者明确要求恢复工业协议扩展优先级。PR #299 已授权 Squash 合入 main `45bab004e5c9e0c50fe665f2e15b3c596d41c53a`；最终验收 `e25cc1c4e526d2be852af86ca7befd92f2887124` 与合并 Git Tree `58d38cd085bc4a2a2f2537c88fcb84ae4fc5793b` 完全一致。Windows 镜像构建专项 7/7、共享配置 11 个消费端、中文 668 文件、Vite+ 821 格式/633 受检零警告错误、113 份 Markdown 通过；固定 Edge 目标摘要 sha256:800dce8038ed07fc43b3a8c565c7edb23e9ef9187c004f2678d9cb96406010fa（12 层），Gateway sha256:e06a784e986472efe71d562fc772b2f1f1c15e8c23a762a35232889719a554a7（14 层），两者为 OCI index，配置摘要未取得，临时上下文回收。Sparkplug 深度取证暂缓，不视为 SP-B01～08、风险或运行准入通过，不重新构建或启动。

协作 Linux Node.js 22.16.0 实际执行 `node --experimental-strip-types --disable-warning=ExperimentalWarning --test --test-name-pattern='^HTTP' apps/gateway/test/http-rest-lab.cases.mjs`，10/10 通过，零失败、取消、跳过（2000.224047ms），包含真实模拟对端、真实 HTTP 异常/取消/截止及回收、绑定冲突、非法 CLI。新增驱动与模拟器语法检查通过，独立 TypeScript 5.8.3 严格检查驱动通过（以最小共享类型声明及本地 Node 类型为夹具，不是仓库正式 typecheck）。新增三份实测源码 Git Blob 与远端一致：driver e8aea4a81143c92beb2815b0061b9ff5c7180b93、simulator 20765fb56db4973d7525d21bb6ab0443c413474f、test 7320f3dc665a57345ad2f973dd68ddf9cee73923。完整仓库无法通过协作环境 DNS 克隆，未运行正式固定 pnpm/Vite+、共享配置、中文、文档、Registry 与两项 Host 集成测试；错误复盘全文重新获取并检查相关条目，未完成逐段全文通读。Windows 须实际执行定向验收，不提前声称全部 12 项通过。

新增 `test:gateway:http-rest`（12 项，含两项共享 Host）及一项 Registry 回归；原模板全量断言扩为 17 项模板元数据，不删除既有测试。新专项接入 `test:gateway`、ready 和共享配置检查。Windows 集中增量：`pnpm run build:core && pnpm run test:gateway:http-rest && node --test apps/gateway/test/adapter-registry.cases.mjs && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。测试自动创建并关闭固定 HTTP 模拟服务，不需另开模拟器或 Docker；通过后再经维护者授权合并。无需重复 Sparkplug 专项或此前三协议 Docker 取证。

仅新增固定非生产只读适配器；不支持任意 REST API、现场认证/TLS、动态 JSON 映射、网络发现、通用设备写入、生产可信上行或发布准入，不修改 Core Schema、双框架 UI、数据库或依赖锁文件。后续优先其他工业协议扩展，具体厂商协议、SDK 和阶段编号仍须按需评审，不将建议升级为已确认选型。A9-07 生产可信身份及 Sparkplug 未完成门禁独立保留。

## 2026-12-08 · A9-15 HTTP / REST 验收关闭与 A9-16 Mitsubishi MC / SLMP 候选

维护者 Windows 实际通过 HTTP / REST 12/12（含两个真实 HTTP 与两种离线协议共享 Host 场景）、Registry 15/15，累计 27/27、零失败取消或跳过；Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 671 文件、Vite+ 824 格式文件/636 受检文件零警告、Lint 和类型错误、113 份 Markdown 及 Git 差异检查通过。最终格式提交 `de5c384bdb05fcdadaa10b04484facc40108c719` 五个文件经差异审查未发现业务逻辑或断言变化，维护者授权 PR #300 Squash 合入 main `2835aaa17415461ce69cfb539666ba4f01bb8cd4`；Git Tree `7c993fbb60b3d84e2d2c18f08a91bc81256c72ac` 与验收提交完全一致。HTTP / REST 固定本机模拟专项关闭，不代表任意第三方 API 或生产准入。

协作 Linux Node.js 22.16.0 真实本机 TCP 定向测试最终 10/10、零失败/取消/跳过（1786.86484ms）；首轮 9/10，第二项模拟器关闭后 activeConnections 仍为 1，修复监听 close 与 Socket close 事件的先后竞态后复验全部通过。覆盖固定生命周期、实际两次读字、独立端口重绑、非法启动、绑定冲突、写/地址及额外连接拒绝、旧响应重放、分片、非法字段、超限/截断/数值越界、截止、并发和取消。三份本地候选与远端 Git Blob 一致：驱动 `87969b67bd01e257b7f6c0e6c63490f062cbaceb`，模拟器 `2e5facdd5f1b32b546c691b2035de2cc6e2f2255`，专项 `afd26e0df4799f85c77eb9c294493582041e7655`。两份 MJS node --check 通过。局部 TypeScript 5.8.3 使用最小共享 Sample 类型声明夹具、Node 类型及 ES2024 lib 严格检查通过；首次 Node 类型根目录选择错误、随后默认 DOM lib 与本地 Node 声明冲突，纠正本地检查命令后退出 0，不修改仓库 TSConfig。协作环境无法解析 GitHub 克隆域名，缺固定 Vite+/pnpm 与完整依赖；正式 Registry、两项共享 Host 集成、全仓类型及文档/中文质量检查未执行。错误复盘全文已获取并核对相关条目，未完成逐段全文通读。

Windows 集中增量验收：`pnpm run build:core && pnpm run test:gateway:mc && node --test apps/gateway/test/adapter-registry.cases.mjs && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 MC 专项 12/12（新增两项实际 MC + Modbus RTU 离线 + Sparkplug 离线共享 Host 正常与故障隔离，分别 6/5 批），Registry 16/16，零失败及零警告；新增专项已纳入 test:gateway 与 ready，配置检查断言入口。无需启动外部模拟器或 Docker，无需重复此前通过的 HTTP / REST 或 Sparkplug 专项。

本批为有限 MC / SLMP 4E 固定本机只读实验候选，不代表 3E、ASCII、其他设备类型、批量多点或任何三菱实际 PLC 兼容性。生产设备、通用写入、正式认证和可信上行仍待独立安全授权；不使用真实现场设备，Sparkplug 深度取证暂缓，原未完成门禁保持拒绝。后续按维护者已确认的扩展方向优先评审 Omron FINS；不凭本批模拟器声称生产级协议支持。

## 2026-12-08 · A9-16 MC / SLMP 验收关闭与 A9-17 Omron FINS 候选

维护者 Windows 在 PR #301 实际通过 MC / SLMP 12/12（含两个共享 Host 联合场景）和 Registry 16/16，累计 28/28、零失败、取消或跳过；Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 674 文件、Vite+ 827 个格式文件及 639 个受检文件零警告、Lint 和类型错误、113 份 Markdown 及 Git 差异检查通过。最终格式提交 `847f7e8f66446e8005a2ff091c4b64aa107004e7` 三个文件经审查未发现业务或断言变化。维护者明确授权后 Squash 合入 main `681cafdf680c6aa91c2d966ce535ecabef781eaf`，合并 Git Tree `c309a86eeaf2a4bd6dba5c99bd17eb79aada773b` 与最终验收提交完全一致，已二次核对。MC 固定本机实验关闭，不代表生产设备接入。

协作 Linux Node.js 22.16.0 实际定向执行十项 FINS 回环 UDP 测试，10/10、零失败/取消/跳过（1863.750098ms），含正常、重放、全部十四个响应头字段变更、长度、值域、静默超时、主动关闭与取消、立即连接阶段取消、固定端口冲突及重新绑定、写入/其他对端/超额拒绝。两份 MJS `node --check` 通过；TypeScript 5.8.3 局部严格 NodeNext 检查使用最小共享 Sample 类型声明夹具，退出 0。三份已实测源码 Git Blob 与远端一致：驱动 `21918c8c95f1b5e822a43fc0f8f4941e6dfdeafa`、模拟器 `d9331f46f9364ca0878b06ebe25d39109ad59f9e`、测试 `f4b48b9708d4e43513fc251165e802d86cf36f2f`。完整仓库的 Registry、两项 Host 集成、Windows、正式 Vite+/pnpm、中文及文档检查尚未执行；错误复盘全文已获取并筛查相关项，未逐段通读。

Windows 增量验收：`pnpm run build:core && pnpm run test:gateway:fins && node --test apps/gateway/test/adapter-registry.cases.mjs && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 FINS 12/12、Registry 17/17，共 29 项，零失败及零警告；新增专项已列入 test:gateway 和 ready，配置校验断言入口。无需手工启动模拟器、构建 Docker 或重复 MC/HTTP/Sparkplug 已通过专项。

固定实验不代表 FINS/TCP、其他内存区域、实际欧姆龙设备或生产互操作；真实设备配置、现场认证、可信上行、正式发布及通用写入仍待独立评审授权。保留 Sparkplug 未完成门禁，不启动 Broker、不连接现场、不扩大生产权限。下一批按维护者已确认的协议扩展方向优先评审 Beckhoff ADS，具体参数与 SDK 尚未确定。

## 2026-12-09 · A9-07c3b2 方案及待验收边界

基于实际 main、[ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 第 11.8 节及仓库既有原生基准/角色审核实现，准备独立 PostgreSQL 目标和检查矩阵。c3b1 90 项操作及 178 项前后检查的历史实际审核证据继续有效，本轮未重新执行。只读目录、真实低权限角色、隔离镜像、连接与关闭均尚未验证；无数据库访问或写入。错误复盘全文已获取并阅读部分原文与相关约束，尚未逐段完成，未开始编码。正式 Vite+、docs:check 与后续真实专项待验收。

## 2026-12-09 · 产品交付路线登记与验收边界

维护者明确批准 [研发路线 RC-20261209-02](ROADMAP.md#rc-20261209-02--面向产品交付的研发路线)。本轮以 main `e2d94322cb46e23e356d9ec4660b2b17d172ac7f`、PR #307 路线登记前提交 `257b2cf0559fb5fa9cd594fb4499d79bd24519dd` 作为实际基线，登记 V0.4～V2.0 交付范围及原阶段映射，同步需求、架构、设计、项目上下文、协议路线和验收要求。原 c3b1 的 90 项操作和 178 项前后检查、A9-07b 57/57 等已验收证据继续有效，不重新执行；具体隔离资源和镜像、实际目录与权限仍待核验。

各阶段应集中执行适用的正常/负向/恢复、双框架和真实集成测试，保持 GA-01～GA-11 和独立操作授权；V1.0 建议容量/延迟/72 小时指标是验收基准，不是实测结果。此次仅文档更新，未执行正式 Vite+、docs:check、完整质量链、数据库操作、设备互操作或现场验收。路线登记不等于任何业务功能完成或生产准入。

## 2026-12-09 · A9-07c3b2 固定宿主核验专项

维护者本机 `desktop-linux`、`linux/x86_64`、PostgreSQL 19.0-trixie OCI index `sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e` 与 AMD64 manifest `sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e` 已由实际清单查询核对，同名容器、网络、卷当时为空；证据见 [PR #307 维护者日志登记](https://github.com/adui-studio/adui-scada/pull/307#issuecomment-7543784053)。固定平台镜像配置摘要 `sha256:d4bc84774caeb69f85d1453368c340824392d6ca9bca20ba8594b7f47ffa39e2`、数据卷目标 `/var/lib/postgresql`（PGDATA `/var/lib/postgresql/19/docker`）来自 [官方镜像目录](https://github.com/docker-library/repo-info/blob/master/repos/postgres/remote/19.0-trixie.md)，不是本机实际镜像 ID；本批实际本地拉取或 inspect 未执行。

协作 Linux Node.js 22.16.0 实际运行 `node --check` 两份 MJS 通过，`node --test scripts/gateway-trust-db-host.cases.mjs` 11/11、零失败/取消/跳过（117.09358ms）。包括两个镜像存储后端、平台和查询拒绝、名称/标签冲突、资源与镜像漂移、容器记录、网络/端口/权限、数据卷、双次目录、固定指纹和真实子进程额外参数拒绝；Docker 使用替身。实测源码 Blob `902d964f9a6f38f21820c42b54deee0225f55464`、测试 Blob `8caad39510ff67549558f2090133b3f3d8268e27` 已与远端候选逐字匹配。

Windows 增量质量验收：`pnpm run test:gateway:trust:host && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期专项 11 项；无需重跑已验收的 c3b1 或协议模拟器。实际 `pnpm run db:prisma8:gateway:host:preflight` 只读取本机 Docker 元数据、拒绝缺失本地固定镜像与残留资源，不自动 pull；当前不要求维护者重复已提供的手工查询，后续独立批准的准备流程复用此核验。

实际 Docker CLI、PostgreSQL、Windows 固定 Node/pnpm/Vite+、全仓中文、配置和文档检查尚未执行；新增质量链只运行离线专项，实际宿主预检入口保持独立。`databaseAccessed=false`、`databaseWritten=false`、`databaseAdmissionPassed=false`、`planAdmitted=false`、`databaseWriteAdmitted=false`、`productionAdmitted=false`。没有创建/删除资源、DDL/DML、数据库连接、权限变更或生产部署；尚未实现独立基准安装、两种真实身份事务、完整目录与 ACL 核查，不关闭 c3b2，不重新审核已验收 c3b1。

## 2026-12-09 · A9-07c3b2 双身份只读事务边界增量（PR #308）

新增 `scripts/gateway-trust-db-boundary.mjs`，复用宿主模块固定数据库与角色，不增加依赖或真实连接入口。内部连接工厂依次提供安装、检查两个独立连接；固定 REPEATABLE READ READ ONLY、statement/idle timeout 5s、lock timeout 1s、UTC、pg_catalog search_path、UTF8 及 standard_conforming_strings。每个连接前后核对固定库名、实际集群 ID、版本、角色、主从、后端 PID、只读设置及唯一 app marker（原十二表存储指纹）；检查角色须无高权限及成员关系、不是数据库所有者，四个未来采集角色不得提前出现。检查角色仅允许目标库 CONNECT，四库完整集合、跨库连接、CREATE/TEMP 与授权选项异常拒绝。安装角色的属性与成员状态仅检查布尔形状及事务内一致性，不据此宣称安装身份完整权限审核。两次读取的标量身份快照独立复制；查询或命令标签异常仍尝试 ROLLBACK 与独立关闭，错误脱敏并汇总，首个身份未完成不进入下一身份，无 COMMIT、重试或任意 SQL。

协作 Linux Node.js 22.16.0 实际执行两份新增 MJS 的 node --check，并联合 `node --test scripts/gateway-trust-db-boundary.cases.mjs scripts/gateway-trust-db-host.cases.mjs`：23/23（新增边界 12/12、宿主 11/11），零失败/取消/跳过，114.395675ms。覆盖固定连接与事务命令、身份与权限负例、marker 缺失/重复、后置漂移及共享行对象、打开/查询/回滚/关闭故障与诊断脱敏。新增代码 Git Blob `b5d74f0b7475310f0c080fda3c54f1d60c97bfe8`、测试 `1685956dd9ddfe471124961f1b37330988710bbf` 与本地实际测试文件一致。测试使用连接与 Docker 替身，不是真实 PostgreSQL 查询。两份新增文件按仓库中文扫描主要规则局部核对无问题；TypeScript 5.8.3 局部 checkJs 在补充 Node 类型路径后仅报原宿主模块未恢复的 Docker Runner 动态导入，不能视为正式类型检查。正式 Vite+、全仓中文、配置和文档检查未执行。

本增量仅实现边界子模块，尚未绑定真实创建记录、宿主首尾复核、真实连接传输和打开/关闭硬截止，未完成十二表逐对象结构、完整 ACL、所有权、默认权限、原生严格校验或空数据核验。内部子报告的 `baselineCatalogVerified`、`baselineAclVerified`、`databaseAdmissionPassed`、`planAdmitted`、`databaseWriteAdmitted`、`productionAdmitted` 均为 false；不将替身子报告当作实际数据库证据。无资源创建、数据库连接、DDL/DML、授权或工业现场操作，不关闭 c3b2，不重复已验收 c3b1。

集中增量验证入口：`pnpm run test:gateway:trust:host && pnpm run test:gateway:trust:boundary && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。两组预计 23 项，仅离线回归；继续在本 Draft 集中开发，实际资源及数据库操作另行批准。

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

## 2026-12-09 · A9-07c3b2 受控启动与运行态宿主核验专项

新增 `gateway-trust-db-start.mjs` 及六项启动传输回归。固定凭据租约在同进程仅消费一次；按 owner、inspector 顺序在受控回调内读取两份独立 43 字节 Base64url 口令，拒绝格式、长度及重复口令，以 88 字节缓冲（两个 43 字节口令各加 LF）通过独立 STDIN 传入固定附着进程；前后复核租约并清零本次传输缓冲，不把口令写入命令参数、环境或诊断。引导等待上限 120 秒、本地附着回收上限 3 秒为候选内部预算，测试仅可收紧；固定交接标识逐字节比较，拒绝提前退出、额外输出、stderr、管道异常及超时。交接后迟到输出使附着失效。仅等待本机子进程 close，不将此视为远端 PostgreSQL 停止、回收或认证成功。

宿主新增 `startGatewayTrustDbContainer` / `verifyRunningGatewayTrustDbContainer`。同一 run 端口的已登记停止态记录在异步操作之前消费，复制记录、更换端口、失败或结果不确定后重试均拒绝；实际启动前再次双次复核停止态快照，以固定容器完整 ID 执行 `docker container start --attach --interactive`，不提供用户命令或 CLI。交接后复用停止态严格命令、标签、镜像、独占卷、网络、权限、无端口发布、无重启、无日志驱动和唯一固定 64 KiB tmpfs 配置核验，并要求运行态及非零启动时间、独占网络唯一成员和固定网络 ID。Docker inspect 的 Mounts 只接受一个固定数据卷和至多一个精确匹配的 tmpfs 投影；HostConfig.Tmpfs 必须精确匹配固定路径和选项，不接受任意额外挂载。实际容器内部挂载及选项规范化仍待实机核对。启动前后镜像/卷及网络稳定字段一致，运行态两次快照一致；冻结记录绑定原 runner、租约及附着，后续核验前后检查附着、租约和指纹，漂移永久废止记录；本地关闭显式废止记录，不自动停止或删除远端资源。现有 `verifyPreparedGatewayTrustDbHost` 与事务装配保持原拒绝边界，下一步须接入新运行态记录与实际集群身份，不能把交接直接视为 preparedHostVerified 或数据库认证成功。

协作 Linux Node.js 22.16.0 已按上轮两个未提交 Git Blob 精确恢复字节（实现 6731553042796347e5dc193e68383b21b2062af6、测试 be8ddc885357402ae5e58c9dd71f4a16658177cf），两份 node --check 通过；实际 node --test 启动传输专项 6/6，0 失败/取消/跳过，606.432311ms；真实 Node 子进程使用合成口令、固定输出及故障夹具，未启动 Docker。TypeScript 5.8.3 使用本地 Node 类型局部 checkJs 两份启动文件通过。实际候选宿主 Blob 8e7ca66cd5950379dc04326ba7f63b8bf8c12af0、资源测试 Blob d82bb4e5587daf51d1bd7238d885d29a3c63ff03 连同固定引导及启动源在 V8 适配执行资源回归 14/14（含新增 4 项及 9 个启动后漂移子场景），Node 随机数、指纹摘要、断言、Buffer 和子进程均使用受限替身；适配器首次两次装配错误（模块同名标识及导入别名）已修正后执行，未声称完整 Node 资源回归或 SHA-256 实测。已同步 test:gateway:trust:host 与共享配置精确命令并静态比较，ready 沿用现有入口；集中预计 81 项（宿主 13、资源 14、凭据 8、NTFS 3、引导 5、启动 6、事务 25、psql 7）。未执行正式 Windows/Vite+、全仓类型、配置、中文与文档命令；本机 GitHub 域名无法解析，未恢复完整工作区。已重新取得错误复盘全文并核对本轮相关条目，未逐段完整通读。

真实 Docker 附着与 STDIN EOF 语义、运行态 tmpfs/宿主核验、实际 SCRAM 及 systemIdentifier、四库/HBA/23 类独立空库、原生预览/初始化、检查角色及完整 ACL、原生严格校验与数据库后端回收待完成。六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 仍为 false；不创建、启动、停止、删除真实资源，不连接数据库，不执行 DDL/DML、授权、正式业务库初始化或生产操作，不改离线包、依赖与既定路线。继续原 PR #308 Draft，真实操作仍须独立授权。

## 2026-12-09 · A9-07c3b2 初始数据库核验专项

新增 `gateway-trust-db-initial.mjs` 固定初始只读核验，使用原独占运行态目标、安装身份及 PostgreSQL 19 固定参数。psql 环境增加 `PGREQUIREAUTH=scram-sha-256`，服务端以 `SYSTEM_USER` 比较认证方法及当前身份，核对 IPv4 双端回环、端口、事务及固定运行设置，读取实际 pg_control_system().system_identifier，不接受外部预期集群 ID；两次查询核对同一集群及后端身份。固定初始集群查询只返回布尔量，核对安装身份 OID 10、角色属性及 SCRAM 验证器前缀、仅一个可登录角色、四库名称/所有权/编码/locale provider/模板及连接属性、无额外客户端会话/角色设置/预备事务/复制槽。不得返回口令验证器或不受检对象名称。四条 HBA 文件规则按文件、顺序、地址、掩码、数据库、角色、方法、无选项及无解析错误逐项核对；pg_hba_file_rules 仅是磁盘内容证据，不代表每条当前生效或拒绝路径已经实际验证。独立复用既有全新库 23 类固定目录 SELECT 与冻结字段集合，不调用正式业务库初始化入口；两轮必须全部 false、无缺项或额外字段。查询失败仍尝试回滚和关闭，未确认任一环节则拒绝登记，固定脱敏诊断。

新增 `gateway-trust-db-initial-session.mjs`：同进程有效运行态记录仅消费一次，先复核实际宿主，再以固定 owner psql 命令及白名单打开连接，回滚和本地传输关闭后独立复核宿主，冻结集群记录并通过 WeakMap 绑定原 runner、运行态及实际查询结果。伪造、复制、序列化、不同端口、运行态漂移均拒绝；失败或不确定结果不得自动重试或删除。历史初始空库证据不代表随后状态未改变。既有双身份只读事务装配改为从内部登记恢复目标及 systemIdentifier，并在打开连接前、各身份连接前后复核原运行态绑定；两种身份均增 SCRAM 与回环门禁，不再接受调用方自报的普通容器/集群对象。未创建检查角色或授权，仍未实现实际原生基准准备及远端后端回收。初始核验返回的 transportClosed 只表示本地 psql 传输关闭，databaseBackendsReclaimed 保持 false。

协作 Linux Node.js 22.16.0 实际执行新初始核验两份 MJS 的 node --check 及 node --test，最终 7/7、0 失败/取消/跳过（78.56358ms）。使用查询替身和从仓库精确投影的固定引导配置、既有 23 类 SELECT 及字段集合；投影 FNV-1a c4658331 与候选实际导出一致，本机实测代码 Git Blob e68482d489f77b2beed5f134fd9df7275e5d1ac9、测试 3dfae206d6fd0cd318bab7666260279b4a793502 与远端一致。以实际候选宿主、引导、启动、psql、初始核验、登记及资源测试原文执行 V8 适配回归 18/18，含四项新登记专项（复制/重复消费、安装身份异常、连接后宿主漂移、登记永久失效）；Node 随机数、摘要、Buffer、TextDecoder、断言、子进程及 Docker 目录均为受限替身，未声称原生完整资源测试、实际 SHA-256 或数据库认证。新增集中 test:gateway:trust:boundary 项目并同步共享配置精确命令静态断言；正式累计预计 92 项（宿主 13、资源 18、凭据 8、NTFS 3、引导 5、启动 6、事务 25、psql 7、初始核验 7）。原宿主两项连接测试改为拒绝普通自报对象；正式完整宿主、事务、psql、资源及原业务空库回归、类型/Vite+、配置、中文、文档检查尚未执行。本机无法解析 GitHub 域名克隆，未恢复完整工作区；错误复盘全文已取回并核对相关条目，未逐段完整通读。

PG19 实际 SQL、SYSTEM_USER、PGREQUIREAUTH、HBA 行号/路径/掩码表示、初始化 locale provider、角色与四库目录及附着生命周期仍待独立实机验证；引导交接与最终数据库就绪存在时间差，当前不做自动登录重试，失败保留现场。后续继续独立原生预览/初始化、固定十二表基准与 119 条注释、检查身份及完整 ACL/marker 政策、原生严格校验、真实后端回收；六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 保持 false。未执行真实 Docker、数据库连接、DDL/DML、授权、原生 Prisma 初始化或生产操作，不改依赖、离线包或既定研发路线。继续原 PR #308 Draft，真实操作仍须独立授权。

## 2026-12-10 · A9-07c3b2 独立原生基准设计及固定源取证

本轮依据维护者继续研发授权，仍处于 A9-07c3b2，不重新生成或执行已审阅 c3b1 离线包，不修改正式业务库配置、Provider、依赖、HBA 或监听地址。对 HEAD 3f81a0dedb1f55b6cb995528e065f2cd66ac4148 的实际源码进行原生准备专项设计审查，尚未开始原生连接/执行代码。

**一、基准材料及工具固定。** 继续使用已经人工审核的十二表原生契约，不采用二十二表候选或历史迁移。固定 PSL SHA-256 为 `e35bc6e946220df310ce39bdc61e3072ac00630c76efdbb449770e6606e8d61b`，初始中文注释 SQL 为 `06a47418f3477c263cb19c7a3550a6be3810a4ffd9c22afada7ecd28f6322fb7`，已审阅原生 baseline/contract.json 原始字节为 `715e66ae145d69dbce57c56ddad7bf8cb4569b5ae047abc9bd9ffd73d8e0887d`，存储指纹为 `9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436`。复用 gateway-trust-plan-review.mjs 的有界常规文件读取和固定指纹、reviewFreshContract 以及声明标识核验，不接受报告自报的哈希、任意路径或新发射物自动替换批准原文。已审阅基线 JSON 和声明的实物仍须在维护者原受控产物中读取，当前协作仅取得固定摘要、源码与既有审核记录。现有 Catalog 锁定 prisma@8.0.0-rc.35 和 @prisma/orm-postgres@8.0.0-rc.25；沿用 resolveFreshCli 的包入口核验原则，固定 Linux AMD64 原生验证工具镜像的实际摘要、Node/pnpm/锁文件及镜像内容须独立取得并评审，禁止拉取或选择浮动版本作为兜底。正式 Dockerfile.server 的 Node 24.18.0 bookworm 系列及 pnpm 12.23.0 是可参考的已提交配置，不等于已经批准的隔离原生工具镜像；不直接运行正式 Server 镜像入口。

**二、连接方案及必须处理的宿主门禁。** 已有 gateway-trust-db-bootstrap.mjs 固定 listen_addresses=127.0.0.1、5432、禁用 Unix Socket、IPv4 回环 SCRAM；普通同 bridge 网络的独立容器无法访问该回环地址。freshConnection 和 apps/server/prisma8-fresh.config.ts 只允许本机 15432/adui_scada 正式目标，不得修改白名单复用。依据 [Docker 容器网络说明](https://docs.docker.com/engine/network/) 与 [PostgreSQL 19 监听配置](https://www.postgresql.org/docs/19/runtime-config-connection.html)，优先评审一次性独立原生工具容器共享**本次 PostgreSQL 完整容器 ID**的网络命名空间（container 网络模式），仍通过容器内部 127.0.0.1:5432 访问固定隔离库。不使用 host 网络、不发布端口、不扩大 listen_addresses 或 HBA、不共享 PID/IPC、数据库数据卷、凭据目录、Docker Socket、宿主目录或额外设备；独立非 root、只读根文件系统、仅明确非持久工作区、无额外 capability（候选全部 drop）、no-new-privileges、无日志驱动、无自动重启、不自动删除。该模式会共享网络栈，并不证明进程隔离或网络绝对安全；工具镜像信任与运行期独占维护窗口是先决条件。共享网络方案仅是候选选型，不代表维护者已授权创建、启动或改变当前宿主门禁。

现有 requireResources 通过项目标签及固定名称核验只有一个 PostgreSQL 容器，registeredSnapshot 又核验唯一 bridge 成员及独占卷。原生工具容器存在期间会增加项目容器清单；不得通过另一个无关项目标签隐藏工具、跳过宿主检查、允许任意附加容器或把网络模式直接放宽。须为原生阶段单独建立一次性工具创建记录（原运行态、实际工具完整 ID、实际镜像摘要、固定标签、网络命名空间引用、命令及隔离配置）；先验证原唯一数据库，再严格验证唯一已登记工具和数据库的组合，按实际 Docker inspect 语义确认无新增独立端点、卷仍唯一引用；退出后独立证明工具和后端回收，恢复原单容器门禁。Docker Desktop Linux 容器共享命名空间、inspect 投影、停止态/运行态与回收语义需实机独立验证。原生工具进程只通过受控标准输入获得安装身份租约，进程内构造固定连接，不传口令到 Docker 环境、命令行、镜像层、普通挂载或诊断。现有 psql 的 PGREQUIREAUTH 不能自动推导原生 Prisma 驱动具备相同强制认证能力；须核对固定原生工具 API/实际连接行为，并以其真实会话身份、集群、回环、SCRAM 及只读设置证明目标。若无法证明原生连接本身的目标或认证方法，则拒绝，不用另一条 psql 会话的结果代替。

**三、实时预览与独立执行授权边界。** 复用既有初始登记，但 verifyRegisteredGatewayTrustDbInitial 仅重新证明宿主/集群记录归属，不能证明历史空库仍为空。原生预览前后及未来写入前需要重新打开固定安装身份只读连接，比较原 systemIdentifier 并复核实际初始目录、HBA 文件、无其他客户端/事务和全部 23 类空库；另补固定四个系统 Schema 的实际存在性、public 所有权/必要权限及实际初始化 locale 证据。既有 extra_schema 检查只拒绝集合外名称，不证明 public 必然存在，不能仅凭 23 类全 false 得出完整初始目录结论。HBA 文件内容仍与实际生效认证区分。

先实现独立固定原生配置及只读预览候选（不继承父配置、不加载根 .env、不接受任意 URL），使用既有实际验收的 `db update --dry-run --json` 命令与安装身份默认只读连接；核查官方成功封装、无未审阅诊断、目标存储指纹、仅完整 45 个新增对象 ID（12 表、20 索引、13 外键，前置已确认 public 存在）、无数据损失/访问变化/已执行语句/临时值/marker 写入。历史离线空图基线含额外 Schema 操作，共 46 项，仅用于离线图装配；不能拿来当作该实际空库预览，更不能执行原离线迁移包。reviewFreshUpdate 当前主要比较 ID 集合、操作类别和目标指纹，不等于完整操作参数和依赖语义审核；须结合固定 RC 的真实机器结果核对有序操作、实际定义及前后检查。为实际预览形成独立版本化指纹，绑定批准材料、工具身份、实际宿主与集群、初始空库证据以及真实完整预览结果，失败不缓存为通过。不得自行假设固定 RC 存在可提交的预览 token、原子应用旧预览或任意 plan 文件接口。若官方实时 apply 重新规划，则预览/写入非原子，必须在独占维护窗口重新核对前置证据、实际结果和完整后置目录；不能保证对抗恶意 Docker 管理员的并发。

真正 `db update --json` 初始化须在只读预览完成并获得维护者独立明确批准后设计执行入口，不能由普通“继续开发”或 PR 合并推导批准。仅允许固定十二表目的，不重复初始化、不运行历史 SQL 或离线迁移包，不直接构造原生 marker。其后按既有固定 119 条注释原文在受控事务内写入并逐条核验，再运行官方 `db verify --strict --json`，同时核对实际物理目录和原生 marker 完整政策；检查角色创建、ACL 收紧及真实双身份查询、后端回收必须分别验证。任何超时、退出不确定、计划/集群/宿主/权限漂移、未确认回滚或回收均保留现场，禁止自动重试、自动删除、生成伪成功证据或降低既有门禁。当前不提供可执行初始化命令。

**四、本轮实际取证与未完成项。** 通过 GitHub 连接读取当前仓库两份固定源，在协作 V8 中独立计算 SHA-256（空字符串、abc 两个标准向量通过），两份摘要逐字匹配上述锁定值；提取并执行现有 gateway-trust-db-baseline.mjs 的原解析函数，得到 12 表、85 列、12 主键、36 CHECK、13 外键、20 非主键索引（32 物理索引含主键）、119 注释。此为当前源码的局部静态/纯逻辑取证，不是新测试套件、真实 Node 完整仓库回归、原生 CLI 生成或实际 PostgreSQL 目录。现有集中测试仍预计 92 项，本轮未添加测试，未重新运行此前报告的通过项。协作 Node 22.16.0 可用，但 git ls-remote 实际报 GitHub 域名无法解析，且未找到 pnpm、Docker、psql；GitHub 仓库连接可读写。错误复盘全文已重新取得，已阅读部分及相关索引/记录，尚未逐段完整通读；按 AGENTS.md 强制规则，本轮只提交文档设计与证据，不开始修改代码。正式 Vite+、类型、配置、中文、文档和实际固定 Prisma/Docker/PG19 验证未运行。

ADR 保持 Proposed；保留 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 为 false。未创建/启动/停止/删除资源，未连接数据库、执行 DDL/DML 或授权。下一步在完成仓库强制阅读及明确原生工具隔离方案后，实现上述独立工具身份和只读预览装配，后续初始化及角色 ACL 仍保持独立操作授权；不改变既定路线或另开 PR。

## 2026-12-10 · A9-07c3b2 空库复核与原生预览范围专项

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

## 2026-12-10 · A9-07c3b2 原生工具构建与认证源码取证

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

协作 Linux Node 22.16.0 已恢复上一轮两份本地候选，先实际复跑原 12/12，再增加正确确认参数下的真实 CLI 子进程回归。旧回执模块未导出 readOriginalReport，新增用例复现 0/1（退出 1，通用脱敏错误），仅补齐该函数 export 后完整新专项实际 13/13（916.252931ms，零失败、取消、跳过）。三份 MJS node --check 通过；TypeScript 5.8.3 对新增两份 MJS 局部 checkJs 通过（四份依赖声明替身）。CLI 回归使用真实导出和回执源码，其他五个未恢复模块使用调用即退出 97 的局部运行替身；无真实 Docker、固定 Git 材料或数据库访问。三个最终实测 Git Blob：export 35f88675e7ab6f499db71365bc48bc37d0a1604f、cases 3990f26760be3df0cc20c07c870f36c0cfbbcacb、receipt 2bf0eccb4cc9c0d61918f20f2220914b0b36654d。共享配置精确入口及 package JSON 静态核对通过，ready 原命令不变；集中预计 159 项（146+13），本轮仅实际执行上述 13 项，不把上轮历史实测累加为本轮通过。正式 config:check、Vite+、中文、文档、真实 Docker 归档尚待维护者集中验收。

独立入口 `db:prisma8:gateway:native-tool:export` 仅接受固定 `--confirm-review-gateway-trust-native-tool-export`，从标准输入读取独立保留的原构建报告。先复验原四件套及固定输入，再复用共享本机 Docker Runner 的同一命名管道，按完整镜像 ID 执行 inspect、image save、inspect，不使用可变标签、平台筛选、pull、load、构建或启动。两次 inspect 的完整解析对象均须与构建原快照深相等；分别记录原始字节 SHA-256，不要求 JSON 排版相同。原始二进制 stdout 流按 512 MiB 上限写入独占普通临时文件，同时记录长度与 SHA-256；检查输出 2 MiB、诊断 1 MiB，分别设置 30 秒及 900 秒进程截止，超时或超限终止并独立确认关闭，任何额外 stderr、空输出或非零退出拒绝。复读归档核对管道长度及摘要，复用原始 OCI/逐层 DiffID 审核，再复验原回执，删除本次临时归档后才可报告 GATEWAY_TRUST_NATIVE_TOOL_IMAGE_EXPORT_REVIEWED。原构建材料不覆盖、不清理，候选镜像保留。

新增回归覆盖真实二进制管道、输出与诊断容量、空输出/非零退出、真实超时终止、确认参数、回执拒绝、完整 ID 调用顺序、导出前后漂移、部分输出、归档文件变化及审核标志、回执后置变化和 CLI 导入接线。生产 Docker 与正向回执/OCI 审核端口在本地为替身；正式仓库 159 项及真实操作须分开验收。

此次仅完成本机镜像原始归档导出和前后身份绑定代码候选。全量 inspect 对比采取保守策略，标签或其他目录字段变化也拒绝；不自动重新打标签或放宽字段。进程关闭未确认仍失败；临时文件逻辑删除不承诺物理安全擦除或抵御同机管理员。传统存储若不能取得 Buildx 原始目标仍拒绝。基础镜像前缀、内层文件系统及 pnpm 链接、完整依赖闭包、SBOM/许可/漏洞、双容器隔离及同连接 SCRAM 仍待完成。所有内容、安全、启动及数据库/生产准入保持 false；不初始化、不执行真实数据库写入、不合并、不改变 ADR-0080 原路线及独立操作授权。

详见 [ADR-0080 第 11.8.25 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 独立基础镜像层前缀核验候选

协作 Linux Node 22.16.0 首轮新增 12/12；强化正确确认参数下真实 CLI 空回执的固定诊断后，实际复跑新增基础层 12 项与既有导出 13 项，共 25/25（1014.674464ms，0 失败、取消、跳过），两份新增 MJS node --check 通过。真实 Node 子进程、临时文件、硬链接拒绝、既有 readBounded/fixedDirectory、原镜像导出编排及原回执读取入口实际执行；正向基础元数据为独立合成 JSON，候选 OCI 审核端口、Docker 与正向回执为替身，真实材料和归档尚未取证。局部 TypeScript 5.8.3 checkJs 通过（四份依赖声明替身），原中文检查器实际扫描新两文件加六个空配置占位，8 个受检文件通过，不能代替全仓 messages:check。实测新增源码 Blob 375649292e1e6b228d90c2da55450082c48a0432、测试 Blob 93af1824ca22533a43657028c0111e965849135c；既有导出源码 35f88675e7ab6f499db71365bc48bc37d0a1604f、导出测试 3990f26760be3df0cc20c07c870f36c0cfbbcacb、回执 2bf0eccb4cc9c0d61918f20f2220914b0b36654d、构建读取器 bf1814960afff18fbe2dcb54b7f0a264c904360f、Dockerfile 5ec7335892d146701eac357049b4fea3dd523dc3 与当前父提交一致。未恢复的模块仅用于无副作用拒绝替身，不纳入 Git。同步根 package 与共享配置精确断言，ready 原命令不变，真实入口不接入默认质量链；集中预计 171 项（159+12），本轮实际仅 25 项，正式 config:check、Vite+、全仓中文及 docs:check 待集中验收。重新取得当前 AI_MISTAKES 全文并筛查 E-169/E-171/E-235/E-236/E-258/E-261/E-263 等相关条目，未逐段通读全文；本轮无新增已确认代码事故，不虚构 E 编号。

新增专项覆盖固定 Dockerfile 两角色、原始字节和长度摘要、歧义/缺失/重复平台与外部描述符、配置平台及 DiffID、压缩摘要独立记录、有序前缀及追加层、实际文件名册和硬链接、角色错配先于 Docker、同次候选导出与前后复验、基础证据后置变化及正确确认参数的 CLI 标准输入拒绝。

实际成功时才报告 GATEWAY_TRUST_NATIVE_TOOL_BASE_PREFIX_REVIEWED、buildBaseMetadataVerified、runtimeBaseMetadataVerified、runtimeBaseLayerPrefixVerified、baseEvidenceRechecked；此为固定元数据与候选实际解压层的前缀证据，不表示独立基础层全部 Blob 已取得、构建阶段执行已认证、签名/SBOM、内层文件系统语义或完整供应链安全。baseImageVerified、buildStageExecutionVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入仍为 false。不自动 pull、build、load、启动容器或连接/初始化数据库，不更改既有构建定义、锁文件、导出入口或原路线。下一批继续内层文件系统、whiteout/链接及 pnpm 依赖语义审核，后续完整依赖/SBOM、双容器和同连接 SCRAM；真实操作独立授权，PR #308 保持 Draft，不合并。

详见 [ADR-0080 第 11.8.26 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · PR #308 内层文件系统专项局部验证

局部 Node 22.16.0：首轮模型 11/12，复现同层符号链接父路径与 whiteout 冲突未拒绝，修复预检后模型 12/12（81.69759ms），新完整专项 17/17（449.227392ms）；最终三组实际 42/42（1111.268934ms，0 失败、取消、跳过；新 17、基础层 12、导出 13）。四份 MJS node --check 通过；TypeScript 5.8.3 局部 checkJs 通过（Docker Runner、构建读取器、回执三份局部声明替身）；原中文检查器在四份变更代码及六份空配置占位文件的独立夹具中实际检查 10 个文件通过，不代表全仓通过。运行复用真实 OCI、身份、基础层、导出、回执及构建读取器代码；未恢复的构建模块和 Docker Runner 使用调用即退出 97 的运行替身，未提交替身。正向使用合成 OCI raw/gzip/Zstd、独立合成基础元数据、回执端口替身及真实 Node 二进制子进程代替 Docker，覆盖恶意内层摘要自洽拒绝、回收及 CLI 空报告拒绝。此前独立归档专项文件恢复遇压缩传输距离错误（E-171 类），未重新执行该旧专项 10 项；恢复的实际归档与身份模块 Blob 已核对。没有真实 Docker、官方六份基础原始元数据、固定 Git 材料或数据库访问；固定 pnpm/Vite+、全仓 config:check/messages:check/docs:check 及真实归档待集中验收。重新获取 AI_MISTAKES 全文并筛查相关条目，未逐段通读。

最终实测并上传的 Git Blob：filesystem db0c8884b698b970b5e9e7876f620363ea860713、filesystem-run 020ad301cc26a4106b12bb3530e2f354cf37255b、filesystem cases c667e9b6c4252f4c0329763f9c5477b4ee6bdc20、archive 665ec07aba52401e2921ec43dff4fcadb9b7bc64。根 package JSON 和共享配置精确命令静态核对通过，ready 原值不变。集中预计 188 项（171+17），不把历史实测累加为本轮通过。

独立 CLI `pnpm run db:prisma8:gateway:native-tool:filesystem -- --confirm-review-gateway-trust-native-tool-filesystem` 使用原留存构建报告标准输入，复用独立基础层、回执和完整镜像导出链路。成功时才签发 GATEWAY_TRUST_NATIVE_TOOL_FILESYSTEM_MODEL_REVIEWED、innerTarModelVerified、dependencyLinkTargetsVerified，并保留基础前缀证据；成功路径完成回执和基础证据后置复核及临时归档回收；模型拒绝路径也回收，但不宣称后置复核完成。真实入口不加入 ready；旧摘要入口不改变。filesystemSemanticsVerified、dependencyClosureVerified、baseImageVerified、buildStageExecutionVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入仍为 false。实际 workspace 依赖链接及新增层载荷尚未取得，不推定官方镜像布局已符合模型，不复制源码或删除链接。

下一批继续原路线的内层载荷与依赖闭包：固定新增层路径、包清单与实际文件及链接关系、权限/敏感载荷审核，再继续 SBOM/供应链、双容器和同连接 SCRAM。保留真实操作独立授权，不自动 pull/build/load、启动容器、连接或初始化数据库；不改构建定义、锁文件或 main。PR #308 保持 Draft，不合并。

详见 [ADR-0080 第 11.8.27 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 固定新增层载荷与三包实际文件绑定候选

协作 Linux Node 22.16.0 先复跑上一轮三组 42/42（1174.382783ms）。接入固定载荷时首轮原三组 41/42，旧导出真实 CLI 退出 13 而非预期 1，定位归档静态引用基础层编排模块、基础模块又引用正在动态加载归档的导出入口，形成顶层 await 依赖环（E-265）。删除该反向导入，以有界独立 DiffID 列表在原归档内复核前缀，基础编排仍独立验证原完整证据；原三组恢复 42/42（990.990627ms）。新增 10 项并入已有 filesystem cases，完整该组 27/27（917.696827ms），最终三组实际 52/52（1108.85038ms，0 失败、取消、跳过）。五份变更 MJS node --check 通过；TypeScript 5.8.3 局部 checkJs 通过（原三份局部依赖声明替身，回执声明增加实际已存在的输入复验导出）。原中文检查器 Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在五份变更代码及六份空配置占位文件上实际检查 11 个文件通过。正向测试使用从固定 Git Blob 还原并重算一致的真实 Server Manifest 金样，其余包清单、Node/CLI、OCI 和独立基础/输入证据为合成夹具；真实 Node 子进程二进制、原归档/文件系统/基础层/导出编排及回执空报告入口实际执行，Docker、正向回执、固定材料加载使用替身。测试子进程参数改用 gzip 后 Base64，仅为避免 Windows 长命令行，子进程仍输出原始归档字节。独立旧归档十项未在本轮执行；无 Docker、官方六份元数据、实际固定材料或数据库访问。固定 pnpm/Vite+、全仓 config:check/messages:check/docs:check 及真实归档待集中验收。重新取得 AI_MISTAKES 当前全文并核对最新 E-264 及上一轮已读取的相关条目，未逐段重新通读全文。

最终实测源码 Git Blob：payload a46726498b6be86b91990d1bf6022ce95f2cf77f、payload-run da9a73c8ebfddb06e3d87db889daf00b7d3ff6af、filesystem b8cd334d1b8d164e9e5b4c956666c50a0ed59013、archive 6ab7ceffa9dfdde6778ad8f43a115039dd93cb4e、filesystem cases c7bdacfb31505ce3c2b90b20c7dab168e6971d09。根 package JSON 与共享配置精确断言静态核对通过，原 `test:gateway:trust:boundary` 及 ready 字符串不变；真实新入口不进入默认质量链。集中预计 198 项（188+10），本轮实际仅 52 项，不把历史实测累加。

新增十项覆盖固定原文与三包正向、路径及 whiteout/敏感名、提权及所有者、清单原文/权限/覆盖、三包及 Prisma 入口、独立输入及镜像探针摘要、基础 DiffID、同次真实子进程编排与回收、输入失败先于 Docker/恶意归档回收及真实 CLI 确认拒绝。

实际入口成功才签发 GATEWAY_TRUST_NATIVE_TOOL_FIXED_PAYLOAD_REVIEWED、addedPayloadPolicyVerified、fixedInputEvidenceMatched、fixedToolFilesMatched 等有限证据。保留原基础前缀、内层模型、原始回执及临时归档回收证据；拒绝路径回收但不宣称后置复核完成。filesystemSemanticsVerified、dependencyClosureVerified、baseImageVerified、buildStageExecutionVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入保持 false。下一批继续按固定双文档锁核对实际包清单、peer/optional 及依赖链接闭包、实际包身份与文件完整性，再推进 SBOM、许可/供应链、双容器隔离与同连接 SCRAM。真实 workspace 链接仍未核验，不复制业务源码、不删链接、不改锁、构建定义或既定路线；不自动 pull/build/load、启动容器、连接或初始化数据库；PR #308 保持 Draft，不合并。

详见 [ADR-0080 第 11.8.28 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 固定锁预期依赖图候选

固定源提交 380b605e2f292128df17b0db56c5062bd3f4bf08 的锁原文 335065 字节，Blob c84d33e449f228fee0e2818966603a8713d78efb。协作连接器取得该原文并重新创建同内容 Blob，实际 SHA 一致；以生成候选源码的同一纯解析函数在 V8 执行实际原文，240 个兼容可达快照（200 必需边可达、40 仅经可选关系可达）、364 条兼容边（含 43 peer、33 optional）、68 个被平台排除的快照/68 条平台排除边、29 项 Server 直接依赖含 2 条 workspace link，命中固定 @mapbox/node-pre-gyp@2.0.3 补丁上下文。这是三固定工具的预期图，不是全部 Server/根工作区安装名册或实际镜像包数量；未验证可选包是否真实安装、peer 版本范围是否满足、包归档原件、补丁后文件及实际链接。

协作 Linux Node 22.16.0 新增十项专项首次实际 9/10，正向夹具预期少算 optional 返回 Prisma 的循环边，实际兼容边 8 条；修正预期计数及无效重复字符串替换后实际 10/10（215.899735ms，0 失败、取消、跳过），三份新增 MJS node --check 通过，TypeScript 5.8.3 strict checkJs 局部通过。Graph 模块为本地完整实测源码；固定锁 CLI 局部依赖使用原固定材料记录及实际校验函数的精简副本，未恢复完整构建模块；本地真实 Git 缺失对象拒绝及 Node CLI 缺确认拒绝通过，真实完整固定 Git 对象正向 CLI 未执行。完整实际锁的纯函数执行为 V8 而非 Node 全入口；未实际复跑旧 198 项、全仓 Vite+、中文文案、config:check、docs:check、Docker 或数据库。已重新读取当前相关文档与错误复盘相关条目，未逐段重新通读全文。新增测试已接入既有 test:gateway:trust:boundary，并同步共享配置精确断言，package JSON 静态核对通过；ready 原字符串不变，真实固定 Git 复验独立执行。集中预计 208 项（198+10），本轮实际仅 10 项。

本地最终 Git Blob：lock-graph 078afd78f0e42b77d913eae0b734f0aaca1e3355、lock a5727b0c3dc1f19c2443d9272a7d4299cd849a05、lock cases f58c804f51b9309abb38c53a6c2613c597b7a24f，均与创建的远端 Blob 一致。

本批仅固定预期图，不把推导结果作为真实安装图或完整依赖闭包通过。actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 和六项数据库/生产准入保持 false；不改固定锁、构建定义、真实载荷审核或原路线。下一批按实际虚拟存储包清单和链接逐边比对预期完整快照，明确平台不符、缺失可选包、同名不同 peer 上下文、workspace 悬空及额外载荷的边界，再进入包文件/SBOM/供应链及双容器和同连接 SCRAM。仍需独立真实操作授权，PR #308 保持 Draft、不合并。

详见 [ADR-0080 第 11.8.29 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 三工具实际依赖图结构比对候选

协作 Linux Node 22.16.0 实际运行新增比较核心 12/12，再按真实远端 Blob 恢复原内层模型并增加封存目录、真实 USTAR 相对符号链接、悬空 workspace 与多余入口回归，14/14；补齐独立锁绑定与同槽位普通目录替代拒绝，最终两组实际 26/26（新增 16、既有固定锁 10；265.362996ms，0 失败、取消、跳过）。真实锁解析器及真实内层 TAR 模型参与新增测试；锁、包清单、归档层为合成夹具，部分纯比较用例使用封存接口替身。四份本地变更 MJS node --check 通过，核心、测试及其导入的锁图/文件系统模块 TypeScript 5.8.3 strict checkJs 局部通过。原构建模块仍为前批精简固定材料校验副本，仅用于旧锁专项。恢复文件时一次 Base64 传输截断导致 Incorrect padding，未生成候选文件；改用原文恢复并重算原 Blob b8cd334d1b8d164e9e5b4c956666c50a0ed59013，增加目录接口后精确匹配远端 Blob，记录 E-267。未恢复完整 OCI、载荷及 Docker 编排源码到本地；这三份接线的变更通过远端原文锚点逐项静态核对，未实际运行新 CLI 全导入、正向 OCI 编排、正式全仓类型/Lint/中文/文档、真实 Docker、实际包和数据库。已获取当前错误复盘并筛查相关条目，未逐段重新通读全文。

本地最终实测/检查字节 Blob：dependencies ebaca580c01f5c5c0b857ecc7818112519a99ded、cases 22c42660c4f75a93430f9213b8ba21de0e94f3e0、filesystem af5c20a0ec4314d1404ec81380cb7efe849081a2、dependencies-run 49ab9c1afb06668f8ceb4f657ca911b1d14cd672（该入口仅语法检查）；远端静态接线 payload 7590f6f37c1e0589c40eadcc01098c744de61e3d、archive fc252860eee62652e50cd7e2ce40adcd505fbdf0、payload-run 2adf41bc8dc7d90c024a51c890893d4da3dc869c。同步 test:gateway:trust:boundary 与共享配置精确断言；ready 原命令不变，实际入口独立确认。集中预计 224 项（208+16），本轮实际仅 26 项。

真实入口成功须同时满足同次三工具图结构、原载荷、独立基础层前缀、原回执及归档回收，最后再次读取并深比较独立固定锁报告；签发 GATEWAY_TRUST_NATIVE_TOOL_ACTUAL_GRAPH_REVIEWED、actualToolGraphMatched、实际图 SHA-256、各类边及未遍历清单数量、expectedLockEvidenceRechecked。所有 actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入继续 false；固定 workspace 悬空链接按原内层模型拒绝，不复制源码、不删除链接、不改锁或构建定义。下一批优先完成真实归档编排离线回归和完整安装名册边界，再推进独立包归档完整性及补丁后文件审核、SBOM/许可、供应链、双容器隔离与同连接 SCRAM；真实操作独立授权不变。PR #308 保持 Draft，不合并。

详见 [ADR-0080 第 11.8.30 节](adr/0080-gateway-trust-postgresql-transaction.md)。

### PR #308 实际依赖图原生 Node 离线集成补充验证

- 固定源码提交 `1755d620a12cb2f5de61ced5623cc66adfc7d9f2`：Linux Node 22.16.0，恢复 15 份原始生产 MJS，逐一重算 Git Blob 与远端一致，node --check 15/15。Server Manifest 金样 1848 字节，Blob 58880a329e51501bbcb4b72d0288da1f4e30d2af，SHA-256 918e812b2d3b57aa4b771a4ede9ca678a5b4653ebe7735b18af1f501cda65d23。
- 实际 dependencies-run 子进程负向 4/4：缺确认、重复确认、其他入口确认、正确确认但空标准输入；退出 1、空标准输出和脱敏错误均符合预期。不进入 Docker runner 动态导入。
- 临时 node --test 探针采用实际恢复的生产模块、固定 Server 原文、合成双文档锁/包清单/原回执/独立基础和 OCI 三层 raw/gzip/zstd，注入只读端口并以真实 Node 子进程产生归档字节。完整图 7 快照 8 边，传统身份缺省可选图 6 快照 6 边；平台排除 1、缺省可选 peer 2，缺省图另有可选边 1。错误锁导出前拒绝；三项后置漂移（锁、回执、基础）、额外槽位入口及压缩层 Blob 篡改拒绝；旧载荷入口兼容。断言实际阶段次数、固定导出参数、临时归档回收以及成功证据和 false 准入标志。首轮 6/9 为临时探针错误字段 aclBaselineVerified，修正为 baselineAclVerified 并加强负向阶段断言，最终 9/9（1015.055529ms，0 失败、取消、跳过），临时归档均回收。
- 原生补充取证 13/13，不与此前 V8 适配探针 8/8 或正式专项混计；临时探针未入仓，集中预计仍 224 项。完整工作区、pnpm/Vite+ 未恢复，GitHub DNS 直连失败，未逐段通读错误复盘全文；本轮仅文档、无生产代码/正式测试/配置/锁文件变更。未执行真实 Docker、真实 240 快照全装配、完整包和供应链、正式全仓质量链或数据库。所有真实操作仍须独立授权，不合并 Draft PR #308。详见 [ADR-0080 第 11.8.30 节补充](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · PR #308 完整安装名册范围设计取证

- 固定构建材料：335065 字节双文档 pnpm-lock.yaml、2719 字节 pnpm-workspace.yaml、3666 字节固定补丁，独立复算 Git Blob SHA-1 3/3 一致。实际 lock-graph 分区/身份/导入器/包元数据/快照/平台函数的 V8 只读分析成功解析工作区锁 917/917 个包和 917/917 个快照，无依赖引用歧义；引导文档 17 包/17 快照独立排除。五导入器候选 533 个兼容可达快照（488 必需关系、45 仅可选关系、926 兼容边、111 平台排除快照），不是实际安装名册。
- 协作 Linux Node 22.16.0 临时原生探针：实际 filesystem 模块 Git Blob af5c20a0ec4314d1404ec81380cb7efe849081a2 一致，以 GNU tar 生成五份合成 USTAR。普通依赖根内部虚拟存储链接成功；根 Tooling、根 TSConfig、Server Core、Server TSConfig 四类固定锁推导的 workspace 相对链接，均因“依赖链接越出批准区域”拒绝，实际 5/5。临时目录已回收；未运行 Docker 或实际安装，不断言真实镜像已包含这些链接。
- 本批只补充取证与设计，不新增正式测试，不把临时探针累加为集中验收项，预计仍 224 项。完整工作区、固定 pnpm/Vite+、真实 OCI、独立包原件、全仓质量链及数据库均未执行。AI_MISTAKES 全文已获取但未逐段重新通读，未修改仓库代码/测试/配置；所有内容安全和数据库/生产准入保持关闭。详见 [ADR-0080 第 11.8.31 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · PR #308 五导入器预期安装候选图专项

- 五导入器预期安装候选图已实现，原三工具图保持逐字兼容。固定锁原文 V8 复验：533 兼容快照、488 必需关系、45 仅可选、926 兼容边、111 平台排除快照、36 外部直接引用/29 不同快照、5 个工作区链接；不等于实际安装。独立确认 CLI 仅从固定本地 Git Blob 推导，报告与旧三工具图分离，所有真实准入继续 false。
- 协作 Node 22.16.0 实际锁专项 16/16（原 10+新 6，315.800544ms，无失败、取消、跳过），三份变更和原构建辅助模块 Git Blob 一致、四份语法检查及 TypeScript 5.8.3 strict checkJs 局部通过。首次类型目录选择错误，改用已安装 Node 类型后通过。编码前逐段阅读错误复盘 2375 行。既有测试入口已接入 ready，集中预计 230 项（224+6）。
- 未恢复完整固定工具链、未运行完整质量链、真实固定锁本地 CLI 正向、Docker、包归档及数据库；固定锁原文计算为 V8 适配。未改锁、依赖、构建或链接门禁。继续同次 OCI 完整实际安装名册、包归档及补丁后文件真实性；保持 Draft 和独立真实操作授权。详见 [ADR-0080 第 11.8.32 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 实际安装名册核心候选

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

实际隔离验证：Node 22.16.0 原生测试 12/12 通过（143.048282ms，零失败、取消、跳过及 todo），两份 MJS 的 node --check 通过，TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查通过（真实 Node 类型声明，无类型替身）。原中文检查器在隔离目录检查两份新增源码及六份空配置占位文件，8 文件通过。最终实测源码 Git Blob 与上传一致：核心 20cce0d46f01f7547024d06aa9c1447fe8c3a194，测试 299d58776216adfc9729847fd27255e432dbcb8c。根 package.json 与共享配置精确入口同步追加测试，静态核对一致，ready 原值不变；集中预计 258 项（246+12），并非已运行 258 项。编码前已全文重读当前 AI_MISTAKES.md（2375 行）。完整固定 Node/pnpm/Vite+、真实 npm 原件及安装布局、全仓共享配置/中文/文档检查、真实 Docker 和数据库均未执行；GitHub/npm Registry 直连 DNS 仍受限。

12 项测试覆盖正确原件与清单、独立预期身份及字节类型、先验摘要拒绝、补丁标识隔离、gzip 成员完整性、CRC32/ISIZE、USTAR 路径与类型、重复项与祖先冲突、确定性目录清单、头校验和、数据填充与终止块、package.json 身份及格式拒绝。使用原生 Node 压缩和摘要及独立合成 USTAR 夹具，不是实际 npm Registry 或 Docker 镜像包。压缩、展开及清单预算均有代码门禁，不将局部回归声称为所有极限负载的实测。原件摘要与文件清单证据不替代实际安装文件、补丁后内容、供应链或数据库准入验证。详见 [ADR-0080 第 11.8.37 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定锁图与独立包原件绑定候选

协作 Linux Node 22.16.0 实际先复跑上批完整归档 12/12（235.494748ms），新增绑定首轮 13/13；补充缺少目录负例后两组 25/26，测试 rmSync 删除空目录未指定递归导致 ERR_FS_EISDIR（E-268）。修正限定临时测试目录的删除参数，最终两组实际 26/26（原 12 + 新 14，252.511643ms，0 失败、取消、跳过或 todo），两份新 MJS node --check 通过，TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部通过（四份依赖声明替身，真实 Node 类型）。使用原归档模块和测试完整 Git Blob，与远端一致；原名册绑定及原构建读取器的实际函数原文片段分别 1539/1526 个 UTF-16 码元、FNV-1a 2370ae76/ef35c691，与固定远端原文一致，未恢复两份完整模块。新增测试使用合成独立锁与构建报告、真实 Node gzip/TAR、文件系统、硬链接、目录链接、文件身份和目录时间变化；不是实际固定 Git 材料正向装配或 npm Registry 归档验证。真实默认材料装配未调用；原中文检查器在两份新增代码及六份空配置占位文件的隔离目录检查 8 文件通过。最终实测 Git Blob：核心 a816b6aaac78f082b58a397bbbd44d4a5db1fd65，测试 c7be8720f2421967013366f4565aaab7899f558c；两份上传一致。测试入口与共享配置精确命令同步追加，ready 原字符串未变，集中预计 272 项（258+14），不将历史证据累计为本轮通过。重新读取错误复盘完整原文（同一 Git Blob，2375 行），对全部 686 段落进行程序化关联审查并复读相关条目，未声称逐段人工通读。完整 Windows 固定工具链、全仓 Vite+/中文/配置/文档、实际固定 Git 正向装配、真实包原件和 Docker/数据库未执行；GitHub/npm Registry 直连 DNS 仍受限。

新增回归覆盖精确快照范围与前置拒绝、同一原件去重且保留补丁、候选缺失、确定性冻结、原件替换和非法输入、脱敏、真实临时目录只读取已选择原件、硬链接及目录伪装/链接替换、双固定证据后置漂移、目录变化与目录不存在拒绝。原件选择完整不等于实际名册、包文件、补丁后内容或供应链可信；sourceAuthenticated、actualInstallationRosterVerified、actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、patchAppliedVerified、auxiliaryContentsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及数据库、生产准入继续 false。下一步接入同次已封存实际名册的快照/槽位，逐项比对未打补丁的包文件，独立保留未绑定、缺失及带补丁对象；继续补丁后文件、SBOM/许可证、供应链、双容器隔离与同连接 SCRAM。PR #308 保持 Draft，不修改依赖、锁、Dockerfile、main、已有 OCI 审核语义或真实操作授权。

详见 [ADR-0080 第 11.8.38 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 同次封存未打补丁包文件比较核心

Linux Node 22.16.0 实际从固定远端原文恢复完整原名册及内层文件系统模块，复算原始 Git Blob 7b1b930467ab759745e442a685fdaf308d03ab2f、af5c20a0ec4314d1404ec81380cb7efe849081a2 一致；复核原归档、原件绑定及其测试的原始 Blob 与前批一致，原名册九项测试 Blob 27443135b40a7368e0c1292b9883c3250e850945 一致。新增测试使用真实 Node SHA-256/SHA-512、gzip/USTAR、完整实际内层模型、原名册拓扑和原件选择绑定，独立锁与构建输入为合成夹具。先三组 39/39，补充两项负例后三组 41/41；最终四组实际 50/50（新增 15、旧名册 9、原件归档 12、原件绑定 14；513.789315ms，0 失败、取消、跳过或 todo）。旧原件绑定的实际本地文件读取复用上一批原构建读取器原文片段，非完整构建模块；真实默认固定材料装配未调用。三份变更 MJS node --check 通过，TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 对新增、变更、旧名册测试及实际文件系统模块和导入依赖局部通过（四份前批依赖声明替身，真实 Node 类型）；首轮检查命令指定了无 Node 类型声明的目录，改为本机已安装 ts-node 的 Node 类型目录后退出 0，未通过修改业务代码掩盖。原中文检查器在隔离目录 16 个自有代码或配置文件通过（含六份空配置占位文件）。最终实测 Git Blob：比较核心 077c295a87448b7b2ed427d96a8cf9a1791de757、名册 0f668d2196611afaab40c95aed473541e7b71bda、测试 1d043badeaf0d5bbd50d53948695682fd8493997；与上传一致。根边界专项与共享配置精确命令同步追加，ready 原命令不变。集中预计 287 项（272+15），不是已经运行 287 项。编码前重新取得当前 AI_MISTAKES.md 全文（2381 行、340477 字符），对全文分段程序化审查并复读相关条目，未声称逐段人工通读。GitHub Git 直连 DNS 实际失败，完整固定工具链未恢复；全仓 Vite+/类型/共享配置/中文/文档、实际固定 Git 正向装配、真实 npm 原件及实际镜像布局未执行。

新增十五项覆盖实际 USTAR 旧名册兼容、确定性摘要、同长/异长篡改、额外/缺失文件与空目录、清单字节变化、链接/目录替换、执行位、同层硬链接有限字节比较、缺失与补丁分类、零绑定零读取、图/上下文漂移、脱敏及封存一次性、读取中图变化、选择遗漏/额外、原件清单摘要变化。原始图、归档及模型实际参与回归；固定锁和原件均为合成，不能将局部结果视为实际 npm 或完整 OCI 导出验收。本批已在原名册 finish 中完成同次已封存模型接线及局部 USTAR 回归；现有 payload/OCI/宿主导出编排尚未传入原件审核端口，未新增 CLI。下一批须将内部原件读取端口沿现有单次 OCI 导出链传递，保持原三工具、独立双锁与构建输入、原回执及基础层后置复验和真实归档回收；验明同次文件证据及失败拒绝后继续补丁后完整清单、SBOM/许可证、供应链、双容器隔离和同连接 SCRAM。PR #308 保持 Draft，不修改依赖、锁、Dockerfile、main 或实际操作授权，不执行 Docker/数据库。

详见 [ADR-0080 第 11.8.39 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 同次 OCI 包文件审核编排候选

协作 Linux Node 22.16.0 实际隔离探针 18/18（1702.497674ms，零失败、取消、跳过、todo），覆盖旧入口、新入口、缺失与补丁隔离、缺少名册、额外文件、原件损坏、缺失证据、分类篡改、重复审核、回执漂移、构建输入及五导入器锁读取前/后/最终漂移、三工具锁最终漂移和真实 CLI 四种确认参数拒绝。使用实际固定目录、SHA-512、gzip/USTAR、包文件比较、Node 子进程二进制管道及原导出回收实现；本地完整恢复并核对三个变更模块 Git Blob：installation-roster-run 20a3567de30a5c99260208d7144e84e23d8de7b2、payload-run d25a27fa0121c95d9986a47e0b44f194e5b9dfe8、package-files-run 3b491fcdf9bdf71520235d2433a7f02258d66900，三份 node --check 通过。原 package-archive、package-originals、package-files、export 四份完整源码 Blob 分别与父提交 20cce0d46f01f7547024d06aa9c1447fe8c3a194、a816b6aaac78f082b58a397bbbd44d4a5db1fd65、077c295a87448b7b2ed427d96a8cf9a1791de757、35f88675e7ab6f499db71365bc48bc37d0a1604f 一致；基础前缀/编排、锁绑定及固定读文件、标准输入等使用原函数片段，完整 OCI 内层、安装拓扑、真实固定材料与 Docker Runner 使用隔离夹具/替身。没有把隔离探针等同于正式 OCI 集成验收，替身和临时探针不提交。六份候选原文另进行 V8 去除模块导入导出及 import.meta 后的适配语法解析，静态核对四层参数传递、固定 CLI 装配及七项新增测试。新增测试仍在已登记的 filesystem.cases 中，既有 test:gateway:trust:boundary 和共享配置精确命令一致，ready 字符串未改；集中预计 294 项（287+7），新增七项正式集成测试、完整类型、Vite+、中文/文档/共享配置门禁未实际运行。Git 直连 DNS 实际失败，无现成 GitHub Actions 工作流；本轮接续上一轮已编写的六份 Git Blob，沿用前一轮重新获取错误复盘全文并程序化关联审查的证据，未逐段人工通读。

不新增依赖、不修改锁文件、Dockerfile、main 或正式操作授权；未执行实际 Docker、数据库、Prisma、DDL/DML、授权、设备或生产操作。原件缺失、未绑定及带补丁包不能视为已匹配。完整名册、包文件、补丁、供应链、镜像安全、启动、数据库和生产准入保持 false。PR #308 继续 Draft。下一步为补丁后文件完整性，再按原路线推进 SBOM/许可证与供应链、双容器隔离、同连接 SCRAM 及集中验收；保留正式 OCI 集成复验门禁。

详见 [ADR-0080 第 11.8.40 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定补丁后完整包文件审核候选

新增八项仓库专项：实际候选源码经 V8 去除 ESM 导入导出后以 Node 内置模块适配器执行 8/8、53 个断言（SHA-256 实现已知向量复核；Buffer、assert、深比较、克隆为有限适配，原件报告和封存文件系统为合成元数据）。覆盖材料与包身份、固定前置文件、仅两个变更且其他文件/执行位保留、缺失/重复/篡改、补丁后完整清单匹配、漏应用或额外/缺失/其他文件/执行位变化拒绝、材料/来源漂移和缺失原件待审核；五份候选适配语法解析通过。实测测试 Blob 04f704b6499856baec4ae2d2bf75705fa32d6aaf，最终 dbc5660859786a5529590999c34ec4c4a0200cc6 仅对两个故意非法元数据用例增加 JSDoc 双重类型转换，经程序化核对还原后逐字一致，断言和运行语义未变。原件选择、同次导出外层接线静态核对，未执行真实固定材料/OCI 全链。Linux Node 22.16.0 可用，但两次本地压缩恢复 Blob 不匹配，均拒绝生成错误候选（E-269）；首轮临时 V8 适配器 SHA-256 局部变量遮蔽触发 TDZ，修正适配器后八项全通过，未修改生产算法。未执行原生 Node 专项、TypeScript、正式 Vite+、全仓中文/文档/共享配置、真实 npm 归档、固定 pnpm 应用及真实 OCI 回归。根边界专项与共享配置精确命令同步追加，ready 原值不变；集中预计 302 项（294+8），不是本轮已通过 302 项。GitHub 直连 DNS 失败；重新取得当前 AI_MISTAKES 全文（2381 行、340477 字符）并程序化筛查全部段落及复读相关条目，未逐段人工通读。

不新增依赖，不修改现有锁文件、补丁、Dockerfile、main 或真实操作授权，不执行实际 Docker、Prisma、数据库、DDL/DML、授权或生产操作。固定摘要表为仅针对一个既有固定补丁的保守候选；真实 npm 原件若与上游前置字节不同必须拒绝，不能为通过而放宽。下一批按原路线推进 SBOM、许可证与供应链，仍保留补丁正向实际原件、固定 pnpm 语义、完整 OCI、双容器隔离、同连接 SCRAM 和集中验收门禁。PR #308 保持 Draft。

详见 [ADR-0080 第 11.8.41 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 同次 npm 组件、许可证及供应链取证候选

本批新增核心八项、现有真实 USTAR 包文件名册两项，共十项；两项既有完整 OCI 编排增加组件数量、匹配/许可计数、同次摘要及不完整门禁断言，不增加该组用例数。协作 Linux Node 22.16.0 已按 Base64 分段恢复两份新增完整源码并重算真实 Git Blob，sbom ae5461b9386c24dfe1e96a44b069e64466c5fed6（8442 字节）、sbom.cases dcf2abafa2d148a43887a49f0d3abdc5a55f351b（8964 字节）与远端候选完全一致；实际 node --check 两份通过，node --test 新增八项 8/8（179.015722ms，零失败、取消、跳过、todo）。覆盖声明原文、歧义/非法/长文本、根目录许可文件、未绑定/缺失/补丁分类、补丁派生清单、缺少引用或声明、未投影、身份漂移、文件数量与序列化累计上限、确定性摘要及准入拒绝；使用合成清单/组件元数据，真实 Node crypto、Buffer、assert/test，不使用 V8 适配器替代 Node。TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 对两份完整源码及实际 Node 类型通过；首次 typeRoots 指定了不存在的全局目录，实际报 TS2688，改用 npm root -g 下 ts-node 已安装的 Node 声明后退出 0，未改源码。七份变更代码另外做去除模块导入导出和 import.meta 的 V8 适配语法解析及 LF 核对；名册、包文件、宿主编排及两份既有测试接线为远端静态核对，未恢复到本地执行。新增两项真实 USTAR 名册回归及增强的完整 OCI 回归仍待实际 Node 验收，未宣称全仓或真实 OCI 通过。原边界专项追加 sbom.cases 并同步共享配置精确命令，原 ready 字符串不变；集中预计 312 项（302+10），本轮实际只执行八项。GitHub 直连 DNS 仍实际失败；编码前重新取得当前 AI_MISTAKES 全文（2386 行、340999 字符）并程序化筛查全部段落及相关条目，未逐段人工通读。完整类型/Lint、Vite+、中文/文档/共享配置门禁、真实固定原件、实际 npm 安装、完整 OCI 和 Scanner 未执行。

下一步继续独立完整镜像 SBOM、许可证原文义务与扫描器漏洞证据绑定及差异审核，区分 npm 槽位、基础系统和辅助载荷；不得凭本报告认定供应链可信、许可证合规或风险已处置，再按既定路线推进双容器隔离、同连接 SCRAM 认证及集中验收。不修改依赖、锁文件、原补丁、Dockerfile、main 或真实操作授权，不运行真实 Docker、数据库、Prisma、DDL/DML、授权、设备或生产操作。PR #308 保持 Draft。

详见 [ADR-0080 第 11.8.42 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 同次独立镜像 SBOM 与漏洞证据审核候选

新增核心八项、原导出组两项，共十项；原 Sparkplug 捕获容量专项增加三条断言，不增加用例数。协作 Linux Node 22.16.0 实际运行完整新增核心八项及从最终远端测试复现的两项导出夹具，合计 10/10（447.833235ms，零失败、取消、跳过、todo）；真实 Node crypto、Buffer、assert/test、二进制子进程及独占临时文件，Scout、Docker、OCI 内容与回执为替身/合成证据。实际核对完整源码 Git Blob：image-risk e90734155147d2e42b17ca6bc71d23ab5b0b8f42、image-risk.cases cba65793ff2648e9faf47e08e936b597ac9d1589、native-export 3e4d51be6a77295bc3bc573fcd70b7026b4565c2；三份 node --check、核心两份 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 通过。两项导出断言/夹具为本地提取复验，不是完整 export.cases 测试文件；实际验证保留归档、回执/镜像后置复核、篡改及外部异常拒绝与回收。新 CLI、共享 Runner 容量及增强 Sparkplug 测试仅远端源码适配语法和接线核对，未运行正式全链。新核心专项追加到原 test:gateway:trust:boundary，与共享配置精确命令同步；原 ready 字符串不变，集中预计 322 项（312+10）。Git 直连 DNS 仍失败，重新取得当前 AI_MISTAKES 全文（2386 行、340999 字符）并筛查全部段落和复读相关扫描器、传输条目，未逐段人工通读。完整固定 Vite+、全仓类型/Lint/中文/文档、真实 npm 原件/OCI、Windows Scout 与实际归档兼容性待集中验收。

保持原 PR #308 Draft，未执行任何真实 Docker、Scanner、Prisma、数据库、授权、设备或生产操作，不修改依赖、锁文件、补丁、Dockerfile 或 main。继续按原路线实现双容器停止态隔离及同连接 SCRAM 认证；取得实际固定镜像扫描报告后再完成逐项 CVE、许可原文义务、组件覆盖与风险处置，不能将候选取证实现作为运行授权。

详见 [ADR-0080 第 11.8.43 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 双容器停止态隔离与宿主只读登记候选

新增原生工具三项及宿主资源五项，共八项，分别留在已登记的 boundary 与 host 专项中。Linux Node 22.16.0 恢复原生工具及其测试完整源码，Git Blob 与候选一致（fc559b1c974a84b659b4f9503708c9032a6f4f00、be3f1417ff8c705f609cc4debe24a9b0e30a5a5e），两份 node --check 通过，完整原生工具专项实际 14/14（87.452375ms，零失败/取消/跳过/todo）。最终宿主候选 5fc84c74b4b556473ba744bd12f86aaa438ac13a、资源测试 2205f878ce1c6bb53bd859cb2b3acdc35a6b4340，使用远端原模块体、原 bootstrap 和原前十项同步资源夹具及新增五项执行 V8 适配回归 15/15（21292 个断言，含夹具调用）；Node 内建 API 使用有限替身，真实启动禁用。首次临时同步 Function 适配加载含顶层 await 的宿主模块失败，断言尚未执行，改用 AsyncFunction 后完成，不属于生产模块实机故障。四份候选另通过移除 ESM 导入导出后的 V8 适配语法及 LF 核对，按原中文检查器行规则复核无缺失中文；不是正式全仓门禁。原 boundary 预计 325 项（322+3），资源文件预计 25 项（20+5），原 host/boundary/ready 配置均不改。未恢复完整宿主至原生 Node、未运行原异步宿主组、完整类型/Lint/Vite+/中文/文档检查或真实 Docker。Git 直连 DNS 失败；已获取 AI_MISTAKES 全文（2386 行、340999 字符、690 段）并程序化筛查相关复盘，未逐段人工通读。

原 PR #308 保持 Draft，未执行真实 Docker、Scanner、Prisma、数据库、授权、设备或生产操作，不改依赖、锁、Dockerfile 或 main。下一步继续受控双容器创建与生命周期契约、同连接 SCRAM 身份认证及后置回收候选；真实创建仍依赖镜像风险/许可与独立授权，实际启动前后网络、挂载、权限、限额及数据库身份尚待集中验收。

详见 [ADR-0080 第 11.8.44 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 双容器创建准入及本地生命周期候选

原 PR #308 远端基线 930e57cd3c26c770bf7cd5dfefa5790da4c7b434。上一轮仅创建代码和测试 Blob，未更新分支；本轮回读候选 ea88bf99f4222621002f280a57fc92b41a9aa950（宿主）、4b8d2fe75bb662ea97ec657dd454a01c96af1fea（测试），与基线对照核对生产源码变更仅为两处复验及三个生命周期接口。测试声明从 25 增至 31，新增六项；原 boundary 预计 325 项及原 host/boundary/ready 脚本不变。

协作 V8 适配实际执行候选宿主、原生工具、引导模块和原十项同步资源、原五项双容器与新增六项用例，21/21（28188 个断言，含替身端口调用），有限 Buffer、SHA-256、随机字节、深比较、断言/测试及克隆替身；SHA-256 两个已知向量先验通过，未执行真实启动。不是 Node 内建模块或完整仓库测试。Linux Node 22.16.0 对候选实际两块新增/修改函数原文恢复后，SHA-256 b593fbbed0bc763aa0de01014d03ea9dd0526d5657cd6b1cf038e7ffb954927e（1920 字节）、da4c4883ef96700b387dfe640c54e08f53bf3826775836a040fc0ad614f74cb7（1274 字节）与远端提取一致；两片段及独立探针语法检查通过。原生 node:test 8/8（114.442861ms，零失败、取消、跳过、todo），实际 Node WeakMap、crypto、util 与 assert/test，宿主快照及登记外围为替身；覆盖复验期重入、缺审批、漂移永久失效、双快照变化、复制对象及错误端口拒绝、撤销无宿主查询。该八项独立探针不与 V8 21 项累加，也不是仓库新增六项完整原生回归。

Git 直连 DNS 失败，缺固定 pnpm/Vite+，未执行完整 Node 31 项（包括原异步宿主）、全仓类型、Lint、中文文案、共享配置或 Markdown 检查；未执行真实 Docker、Scanner、Prisma、数据库、设备或授权。编码前重新获取错误复盘全文并核对有关重入、生命周期和替身边界条目，未逐段人工重新通读。保持原 PR Draft，镜像风险与许可未经批准，新增创建请求始终拒绝，撤销仅终止本地记录，不意味着宿主资源回收。实际受控创建/启动、同连接 SCRAM 与真实后置回收仍待集中开发及独立授权。

详见 [ADR-0080 第 11.8.45 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 受控工具停止态创建执行编排候选

新增独立原生创建编排十项和原宿主资源一项，共十一项；资源文件测试声明从 31 增至 32，原 boundary 预计 325 项不变。新增编排专项追加到既有 test:gateway:trust:host，package.json 与 scripts/check-shared-config.mjs 精确命令同步，原 ready、boundary 命令及依赖不变。协作 Linux Node.js 22.16.0 实际对两份新增完整 MJS 运行 node --check、node --test（10/10，75.492613ms，零失败、取消、跳过、todo），TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 及本地 Node 声明检查退出 0；新增生产模块与测试的 Git Blob 分别为 5dd7c63545b4b03b9c916eb9eb65075b88b400a7、73e180265108972fbc7038e606c68b67a4488ddf，与实测文件完全一致。十项以同步端口替身覆盖固定正向顺序、审批缺失、非同步返回、二次复验、未知创建结果、非法工具 ID、后置失败及记录身份与准入拒绝；不提供真实 Docker 或实际审批。

最终宿主 Blob 8ff91296a1deeb8adb24d145f5a9cf3bdc463afe、资源测试 Blob 0289f0f7a9533dfa3827f8db720f9bebc9d33ca0；以远端候选原文装配宿主、原工具、原引导及新编排模块，使用有限 Node API、断言、克隆和哈希替身（SHA-256 两已知向量先验通过），实际 V8 同步子集 22/22（29184 个断言，含原十项、后续十二项双容器与新增附加审批参数拒绝），未运行原异步宿主测试或完整 Node ESM。实际正向创建命令及后置来源记录在真实宿主上仍不可达，不能以独立核心替身通过认定已执行真实创建。共享配置与 package JSON 静态对照及原 ready 未变已核对；未运行正式 config:check、Vite+、中文/文档及全仓质量链。GitHub 直连 DNS 未解析，协作环境无固定 pnpm/Vite+，编码前重新获取错误复盘全文并核对 E-221/E-222/E-239/E-263/E-265/E-270 等相关条目，未逐段人工重新通读。

保持 PR #308 Draft，未执行真实 Docker、Scanner、Prisma、数据库、授权、设备或生产操作，不修改依赖、锁、Dockerfile 或 main。继续双容器运行态隔离、同连接 SCRAM、数据库基准及后置回收；实际创建与启动仍依赖独立镜像风险/许可审批及操作授权。

详见 [ADR-0080 第 11.8.46 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 双容器数据库启动及独立交接态候选

新增原生过渡比较八项、宿主资源两项，共十项；资源文件预计 34 项（原 32+2），原 boundary 预计 325 项不变。新增专项加入既有 test:gateway:trust:host，package.json 与共享配置精确断言同步，原 ready 和 boundary 字符串不变。Linux Node 22.16.0 实际两份新增完整 MJS node --check、TypeScript 5.8.3 strict checkJs/noEmit/NodeNext（本地 Node 类型）退出 0，最终原生 Node 专项 8/8（72.031589ms，零失败、取消、跳过、todo）。两份实测字节最终 Git Blob b2206d0f02408637eb8edecbaf867755f9909c9a、5a31776219179e14e55b2cda9f812ce9130b444e 与远端候选一致。使用独立合成前后快照，覆盖合法状态过渡、固定 tmpfs、额外网络、工具启动/配置、数据库生命周期、卷、引导、名册及挂载漂移拒绝。首轮局部 checkJs 发现测试空数组推断为 never[]，增加中文 JSDoc string[]；源码传输发现末尾 LF 差异，补 LF 后重新实际执行上述检查与测试并核对 Blob，详见 E-271/E-272。

宿主 Blob f6de16bb89f55e503f12591a9c0a521d201009cb、资源测试 Blob 99b34f56fa08a576ce1248f39a256e257f596b40；实际用远端候选模块体装配宿主、原生工具、引导、创建及新增过渡比较，V8 适配原十项同步资源及十四项双容器用例 24/24（31825 个断言，含新增一个异步拒绝测试及一个核验伪造拒绝测试），有限 Node API、断言、克隆及 SHA-256 替身（两个已知向量先验通过），启动端口禁用。未运行原十项异步宿主用例、完整原生 Node ESM 或实际正向宿主交接；新正向比较仅合成独立快照。代码与共享配置静态接线已核对，未执行正式 config:check、messages:check、Vite+、Markdown 或完整质量链。Git 直连再次实际 DNS 失败，缺固定 pnpm/Vite+；重新获取错误复盘全文并核对相关生命周期/归档条目，未逐段人工重读全文。

保持 PR #308 Draft、Assignee adui-dev，不合并，不运行实际 Docker、Scanner、Prisma、数据库初始化、DDL/DML、授权、设备或生产操作，不改依赖、锁文件、Dockerfile 或 main。独立供应链风险/许可及真实操作授权保持拒绝；下一步继续固定工具一次性执行入口、双运行态隔离及同连接 SCRAM，不变更既定路线，不提前标记双容器实机验收或准入。

详见 [ADR-0080 第 11.8.47 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 原生工具固定一次性隔离探针及镜像载荷绑定候选

新增八项测试：一次性入口真实子进程六项，构建固定入口绑定一项，OCI 固定入口负向一项。Linux Node 22.16.0 实际执行新增入口专项 6/6（15548.870479ms，零失败、取消、跳过、todo），其中完整帧但不发送 EOF 的真实子进程在约 15046ms 退出 1。其余覆盖完整帧和 EOF、空/截断/错误/重复/尾随/二进制/超长输入、额外参数及分段输入。两份新增 MJS 的 node --check 与 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext（本机 Node 声明）退出 0；本地实测原始 Git Blob 与远端候选完全一致（入口 eebff68197fcc4fff69d75fb91ecbc62368f3877，测试 4673549952fa68ff4a7a3096970b1b68233d40a1）。入口只运行本机 Node 子进程，不启动 Docker 或连接数据库。

构建候选 bb4778d7cfec5e944d0a5a7eeede09924acfc070、Dockerfile 1f7555204417fe5106e6dbeac287926241125057、回执 e53c4867af287cd508a9ca13f5a152a88775e81a、载荷 709919682f957d314996869064cf736a519e42a3、载荷编排 ba600d78fab74d1f353902a3a08cf3f06cea92de、构建用例 4b01bc3e841033748d87ad455d6c8610531c2ecb、OCI 用例 68f5cb62d31d94cc32612524c1740895032a37ab。通过远端 Blob 回读静态核对固定摘要、独立材料装配、默认入口、OCI 白名单与探针证据接线、LF、package.json 与共享配置；新增入口六项加入原 test:gateway:trust:host，构建用例声明 10 项、文件系统用例声明 42 项，boundary 集中预计 327 项（原 325+2），原 boundary 和 ready 命令保持不变。新增构建/OCI 两项及其余旧专项未实际执行，不将静态检查或入口子进程通过视为 OCI、真实镜像或宿主验证。Git 直连 DNS 受限，缺固定 pnpm/Vite+；已重新获取错误复盘全文并核对相关条目，未逐段人工通读。正式全量类型/Lint、Vite+、中文文案、文档、真实构建、OCI/SBOM/Scanner、容器实际运行及内核隔离均待集中验收。

保持原 PR #308 Draft、Assignee adui-dev，不合并。不运行实际 Docker、Scanner、Prisma、数据库初始化、DDL/DML、授权、设备或生产操作，不改依赖、锁文件或 main。固定文件审核及握手通过均不授予镜像风险/许可、启动、认证、数据库或生产准入；宿主固定拒绝不变。

详见 [ADR-0080 第 11.8.48 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定工具附着监督器候选

协作 Linux Node 22.16.0 重新对前轮两份候选文件实际复验：9/9（1274.605164ms，0 失败、取消、跳过、todo），两份 node --check 及 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查退出 0。实测 Git Blob 32f5edab0e1c9e81c53ac9ccd7c23a2080cadb09（监督器）、adef5c9cc37bff512f92b56ee75d023b0fc03290（测试）、eebff68197fcc4fff69d75fb91ecbc62368f3877（原固定入口）一致。测试使用真实本机 Node 子进程及合成核验回调，不代表真实 Docker 或远端退出；九项追加原 host 专项并同步共享配置精确命令，boundary 预计 327 项及 ready 原命令不变。正式 Vite+、全仓、OCI 与真实 Docker/数据库未运行；Git 直连 DNS 失败。已重新获取错误复盘全文并复核相关条目，未逐段人工通读。

本批仅提交独立附着候选，不接入真实 Docker 启动端口，不改变镜像默认入口、停止态创建参数或宿主审批。实际工具创建参数、双运行态宿主快照及生命周期接线、同连接 SCRAM 仍待完成；所有实际启动、风险/许可、数据库写入及生产准入保持拒绝。 详见 [ADR-0080 第 11.8.49 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定工具创建与三态宿主接线候选

Linux Node 22.16.0 新三态核心与测试实际 6/6（67.188336ms，0 失败、取消、跳过、todo），两份 node --check 与 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 退出 0；实际 Git Blob 726b3479c8657e5ed527c6322529cb1e6d1efd70、281fe082ba4cd71ba3074530023061568439fd28 与远端一致。固定工具元数据/宿主原测试夹具同步改动并各新增一项，四份接线候选仅经锚点及 V8 去 ESM 适配语法核对，未运行完整 Node 元数据、宿主资源或 Vite+，不把六项独立核心测试视为宿主验收。新增六项加入 host 专项并同步共享配置，资源专项预计 35 项、boundary 预计 328 项，原 ready 与 boundary 命令不变。

实际 Docker Desktop 字段、启动时延、STDIN EOF、共享网络命名空间的内核身份、真实退出及数据库认证仍未验收；15 秒观察与每次剩余查询预算是候选约束，同步外部命令超时不证明硬终止。严格快照比较可能拒绝 Docker 实际展示变化，须取得真实证据再评估，不提前放宽。未执行 Docker、Scanner、Prisma、数据库、授权或现场操作。所有启动、风险/许可、基准、ACL、写入及生产准入仍拒绝，下一步继续同连接 SCRAM 与原生事务安全门禁；一次性隔离探针退出后不可复用为任意 exec 或数据库连接。 详见 [ADR-0080 第 11.8.50 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 原生同连接 SCRAM 身份核验核心候选

Linux Node 22.16.0 实际两份 node --check 和 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查退出 0；新增原生 Node 专项最终 17/17（293.825128ms，零失败、取消、跳过、todo）。使用实际候选模块、Node 断言/计时器及合成控制驱动，未执行真实 SQL 或 SCRAM 协议。两份最终实测 Git Blob 与远端一致：83d60a8a538d7e71e043bfb19ffa4b40c7b1e187、45fc9c765aa11ec11e4e1d4b4a1b7f60af25e843。新增 17 项接入既有 test:gateway:trust:boundary，package JSON 和共享配置命令静态一致，预计 345 项（328+17），host 及 ready 原字符串不变。Git 直连 DNS 失败；缺固定 pnpm/Vite+、Docker、真实已安装 Prisma RC 和 PostgreSQL，未执行正式共享配置、中文、文档或全仓验收。错误复盘全文已获取并筛查相关条目，未逐段人工通读。

预算候选为 15 秒观察、单次查询最多 5 秒、回滚与关闭各最多 3 秒；只能收紧，异步执行前固定，单调时钟防止同步阻塞使定时器迟到。正常响应但身份不匹配时尝试固定回滚；驱动 Promise 拒绝或等待超时时不假定服务器已经停止查询，不并发发送回滚，只尝试原驱动关闭，明确保留回滚及远端状态未知。原始异常、行内容及连接信息不回显，不重试。rows 为空只证明驱动返回预期形状，不证明实际 ROLLBACK 命令标签；close 返回也不证明后端已消失。

本次仅为认证后同一候选控制会话身份核心，不接入容器固定入口、不签发任何真实授权。clientScramRequired、nativeConnectionVerified、planningConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed、baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、startupAdmitted、productionAdmitted 均为 false。不能证明在发送口令前拒绝认证降级、实际同一规划连接、SQL 真实可运行或实际事务/后端回收；不得因候选通过开放凭据。下一步核实已安装公开控制接口、认证前强制约束及同连接原生规划接线，缺证据继续固定拒绝，再推进基准、目录及 ACL。PR #308 保持 Draft、Assignee adui-dev，不合并，不运行真实 Docker、Prisma、数据库、DDL/DML 或授权，不改依赖、锁文件、HBA、监听地址、固定镜像入口或 main。

详见 [ADR-0080 第 11.8.51 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 原生公开控制接口与认证前防降级取证

本批通过 GitHub 重新取得当前分支源码、固定锁、ROADMAP、相关上下文与验收、ADR 及固定上游 rc.25 发布壳与控制源码；对发布版本、六个 Provider 公开子路径、toolchain 公开控制入口、构造器、descriptor 注入、规划 mode 及连接复用路径进行源码静态对照，首次将 workspace: 前缀误当作实际发布版本的字符串比较已按源清单与本仓库 lock 快照区分，不视为发布包实测。协作 Node 22.16.0，git ls-remote 直连 GitHub DNS 失败，无固定 pnpm/Docker/已安装 RC；公开 npm/CDN 原件尝试未取得。已重新获取 AI_MISTAKES 全文并筛查相关条目，但未逐段通读。依据 AGENTS.md 本批只修改研发与验证文档，不编写或接线新执行代码，不新增测试、不重新运行历史 17 项；boundary 预计 345 项不变，正式 Vite+、文档检查与实机待验收。

固定 Provider RC25 的发布壳清单（非内部 workspace 包清单）明确映射 @prisma/orm-postgres/driver/control、/family/control、/target/control、/adapter/control，以及 @prisma/orm-toolchain/cli/control-api。后者公开 createControlClient，允许传入 driver descriptor；PostgresControlDriver 构造器接受已有 pg Client。Provider 源码的 toolchain 依赖为 workspace:8.0.0-rc.25，当前仓库锁定的实际依赖快照为 8.0.0-rc.25；不依赖 pnpm 偶然提升或假定 prisma/control-api 存在。已核对 dbUpdate(mode=plan) 将当前登记的 driver 传给 executeDbUpdate，显式连接后省略 connection 可避免再次连接。上述均为固定上游源码及仓库锁证据，不是已安装发布包、实际规划或认证证明。

clientScramRequired、nativeConnectionVerified、planningConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed 及所有启动、基准、ACL、计划、数据库与生产准入仍为 false。不修改依赖、锁文件、镜像入口、HBA、监听地址或 main，不使用真实口令、不执行 Docker、Prisma、数据库、DDL/DML 或授权。PR #308 保持 Draft、Assignee adui-dev，不合并。 详见 [ADR-0080 第 11.8.52 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定原生 SCRAM 双向字节门禁候选

协作 Linux Node 22.16.0 实际最终 node --test 14/14（122.746346ms，零失败、取消、跳过、todo），两份 node --check 与 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查均通过。首次类型检查错误包括 Node 声明路径错误及 TS2367 阶段收窄（E-273）；调整至现有 Node 声明目录及统一方向函数，补充非法方向、初始响应内层长度、128 参数边界后重跑。最终实测与远端 Git Blob 一致：核心 cb8750b4c8bfa19f60e978f8d14943f2f8820567、测试 3b8a41b1d7d62709d85f065a320fa19a38af57c1。专项接入 test:gateway:trust:boundary 并同步共享配置精确命令，预计 359 项（345+14），host/ready 原命令不变；未运行全量 boundary、正式 config:check、Vite+、messages:check 或 docs:check。

正向夹具使用合成 nonce、盐、证明及签名字节，仅校验协议形状和顺序，不运行 pg SDK、密码计算、签名密码学验证、真实 TCP、Docker、Prisma、数据库或现场操作。clientScramRequired、serverSignatureVerified、nativeConnectionVerified、planningConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed、baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、startupAdmitted、productionAdmitted 均为 false。不接入容器入口、不修改依赖、锁、镜像材料、HBA、监听地址或 main。固定 npm 原件及实际公开装配未取得；Git 直连 DNS 失败。错误复盘全文已重新获取并筛查相关条目，未逐段通读；正式仓库编码前全文阅读要求仍有缺口，不视为已满足。

下一步须在无真实凭据的固定 SDK 与合成协议端中验证受控双向传输实际拦截及关闭：审查启动消息、连接独占、硬期限和分批传递顺序，尤其避免同次签名错误后仍向 SDK 投递 AuthenticationOk/ReadyForQuery，只有固定 SDK 自身签名核验及成功连接后才能形成后续有限证据；错误、EOF、异步发送和重入须永久关闭。之后才进入同一 Client 的原生规划及目录/ACL，不以合成帧通过开启真实凭据。PR #308 保持 Draft、Assignee adui-dev，不合并。 详见 [ADR-0080 第 11.8.53 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定 SDK 受控传输装配前置审查

前次实际 V8 固定上游方法片段控制流探针 3/3，Client Blob 2b13c1de74ce2742e521eb2ef71803b1da579439、SCRAM Blob ea63b24130b6c04aac83bc8787a3dde46cf85683。错误签名直接投递后续就绪帧时连接 Promise 拒绝、Client error 事件 0、connect 事件 1、就绪队列调用 1；帧间观察连接 Promise 拒绝并停止交付后续帧时 connect 事件与队列调用均 0；匹配签名文本对照正常完成。仅为合成状态及固定上游方法原文探针，不证明真实 SDK、密码学验证、Socket 或 PostgreSQL 行为。详细装配验收条件见 [ADR-0080 第 11.8.54 节](adr/0080-gateway-trust-postgresql-transaction.md)。

本轮核对原 PR HEAD，确认前次文档未更新分支；补交文档，未重复运行前次探针。协作 Node 22.16.0，git ls-remote 与 npm 固定 tarball HEAD 实际 DNS 失败，npm cache ls pg 无输出，缺固定发布包及其装配证据；未安装替代版本。编码前错误复盘全文阅读仍未完成，按 AGENTS.md 不修改执行代码。boundary 预计 359 项不变，未新增正式测试、未重跑原 14 项、未运行正式全仓 Vite+、Node、中文、共享配置及文档检查。实际 SDK 受控传输及合成协议端待开发；认证、签名、连接、回收、基准、ACL、规划、启动、数据库写入和生产准入均保持 false。未使用真实口令、执行 Docker、Prisma、真实数据库、DDL/DML 或授权；不改依赖、锁、镜像入口或 main，不合并。

## 2026-12-11 · A9-07c3b2 原生认证前受控传输编排候选

协作 Linux Node 22.16.0 实际 node --test scripts/gateway-trust-db-native-auth-transport.cases.mjs 新增 15/15，两次通过，末次 497.644291ms，零失败、取消、跳过、todo；两份 node --check 及 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查通过。实测原 SCRAM 门禁 Blob cb8750b4c8bfa19f60e978f8d14943f2f8820567，新核心 73aa4d3d23b8fe691a3bcf1d5a0e6cacaa571d30、新测试 d0be05cdfd4e782f4c42b0a3640b94ccf16bd0ec，均按原始文件 git hash-object 核对。boundary 精确脚本追加新专项，共享配置对应断言同步，JSON 静态核对一致，ready 命令原值不变；集中预计 374 项（359+15），未复跑历史 359 项、正式全量 boundary、Vite+、config:check、messages:check、docs:check 或 Windows 质量链。

覆盖固定启动与认证粘包、逐字节拆分、启动身份/参数/SSL/取消/尾随/截断、方向与额外字段、明文/MD5/直接成功/其他机制、口令形状/SQL、签名触发合成连接 Promise 异步拒绝及同批后续帧不投递、非法尾部整批拒绝、提前连接成功、EOF/读取拒绝、挂起读取/交付和迟到结果、关闭拒绝/超时、同端口及连接重复或并行消费、端口漂移及非法预算。所有输入与证明/签名为合成夹具，未执行实际 pg SDK 或密码学认证。15 秒运行和 3 秒独立清理仅为主动取消及单调观察预算；不证明强制终止非合作端口、真实 Socket 或数据库后端回收。报告 socketClosed=false，其他全部真实签名、认证、连接、规划、目录/ACL、启动、数据库写入及生产准入同样保持 false。

固定 npm 发布原件仍未取得，直连 Git 与 registry DNS 不通，未替换依赖或安装不同 SDK。编码前重新取得 AI_MISTAKES 完整 2409 行，前 663 行逐段查看，其余全文程序化规则核对并回读本次相关条目全文，未逐段展开其余历史日志，不声明正式全文通读门禁已全部满足。实际固定 SDK 的公开入口、受控 stream 接线、合成端密码证明/错误密码/错误签名与粘包实测、实际关闭证据仍待验收，不接入实际认证入口。未使用真实口令、不运行 Docker、数据库、Prisma、DDL/DML 或授权，不改依赖、锁、镜像入口、HBA、监听地址或 main；PR #308 保持 Draft、Assignee adui-dev，不合并。详见 [ADR-0080 第 11.8.55 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定上游密码学源码独立验证

协作 Linux Node 22.16.0 恢复固定 pg@8.23.1 三份完整上游文件：sasl.js ea63b24130b6c04aac83bc8787a3dde46cf85683、utils.js 65aa4a182d322b1f8b00a313d10970306694d4dd、cert-signatures.js 5f8650624c077edd3ec6b7bd2b3ddc40bbd07c06，经实际 git hash-object 全部一致、node --check 三份通过。初次恢复 sasl.js 的 RFC 注释数字误抄被 Blob 门禁拒绝，未运行该版本，按源文纠正并重新检查。以清空环境的独立 Node 进程执行临时探针 7/7，137.053542ms，零失败、取消、跳过、todo。固定上游 WebCrypto 密码学路径与独立 Node 同步 PBKDF2/HMAC/SHA-256 对端交叉验证：正确口令及独立生成签名、错误口令、篡改同长度签名、服务端认证错误、错误/未扩展 nonce、迭代超限及其他机制。未使用真实凭据、网络、数据库或实际 SDK Client/stream/parser；结果仅适用于固定上游源码密码学模块，不证明完整发布包或受控传输已验收。

固定锁 Blob c84d33e449f228fee0e2818966603a8713d78efb；实际 pg 固定原件请求再次 DNS 失败、npm cache ls pg 无输出，其他下载未取得，未安装替代版本。静态核对 getStartupConf、ConnectionParameters、serializer 的顺序和环境回退，实际 StartupMessage 字节及注册监听时序仍待固定包验证。下一步获取 pg 固定 14 包原始归档闭包并逐一验证 SHA-512 SRI，再装配受控传输；不要求真实数据库或零散 Windows 全量质量验收。未逐段重读 AI_MISTAKES 全文，因此不修改仓库代码/测试/配置/依赖/锁。boundary 预计 374 不变；本轮未执行正式 boundary、Vite+、共享配置、中文、docs:check、Windows 或 Docker。全部真实准入标志保持 false，PR #308 继续 Draft，不合并、不修改 main。详见 [ADR-0080 第 11.8.56 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定 pg 发布原件与真实 SDK 回环合成验证

维护者上传的 14 个原始 npm tgz 归档 ZIP（SHA-256 fba5dd5132cc3386882f7c87b94280f08d146554ef8dfd4774a73b5ec60fe5d3），以当前固定 pnpm-lock.yaml Blob c84d33e449f228fee0e2818966603a8713d78efb 逐包验证 SHA-512 SRI，14/14；安全审核并展开 138 项归档成员，核对 manifest 及 14 个实际解析关系，ESM/CJS Client 相同，pg-native 不存在，无从临时依赖目录外加载的非内建 CommonJS 模块。不执行 npm 安装或脚本。独立合成 pg 原件获取阻塞解除；仍非真实工具镜像安装闭包、Provider 或 Toolchain 证据。

Linux Node 22.16.0，清空子进程环境（仅 PATH）；原门禁 Git Blob cb8750b4c8bfa19f60e978f8d14943f2f8820567 与传输控制器 73aa4d3d23b8fe691a3bcf1d5a0e6cacaa571d30 精确恢复、语法检查通过，不修改正式源。真实 pg@8.23.1/pg-protocol@1.16.1 公共 Client、注入 Duplex 与实际 127.0.0.1 动态端口 TCP，独立 Node Crypto 合成对端验证密码证明与生成服务端签名。首轮 13/13，最终新增迟到口令回调后 14/14（696.417574ms），重新创建独立目录从原始归档重新装配及复跑 14/14（767.800898ms）；两次最终版零失败、取消、跳过、todo。临时探针 Blob 7b750d5f74bee4870b31a6e5403a8254b7338e48、SHA-256 f800ea7b106cf3c6bbe1cc95b8b8a62b8bb98c8cbfc99466ba2af03c23b84e3a；首次最终日志 SHA-256 e605b0ae0e97b292fbe9becce3d593f6c609f03e9e3d473dfb46c8924b56409a。已另行提供可复现材料 ZIP，不含 npm 归档、安装目录或凭据。

覆盖正确口令粘包/确定性桥接逐字节分片、错误签名同 TCP 块后续就绪帧阻断、错误口令证明拒绝、明文/MD5/直接成功/混合机制/PLUS-only 拒绝、截断 EOF、沉默超时、非法尾随整批拒绝、未受控错误签名对照和超时后实际异步口令回调。错误签名受控路径 Promise 拒绝、connect 0、Client error 0，只投递 SASL final，不投递后续认证成功/就绪；未受控对照 Promise 拒绝、connect 1。五类降级负向只发送 StartupMessage，无后续口令/证明；迟到口令回调完成后无新增认证帧。14/14 实际双方 TCP Socket/注入 stream close、Client end、监听关闭与原端口重新绑定；未发送 SQL，成功 SDK Terminate 本地消费。无真实 PostgreSQL 或数据库后端，原报告所有真实准入 false，包括 socketClosed=false；实验回环关闭独立记录，不修改正式报告。

未完成编码前错误复盘逐段通读，未改正式代码、测试、配置、依赖、锁，未将临时探针计入正式测试入口。boundary 预计 374 项不变；完整 boundary、Vite+、共享配置、中文、docs:check、Windows、Docker、真实 Provider/Toolchain RC25 及规划待验收。真实操作授权不变，不使用真实凭据、不启动数据库、不改 main、不合并 PR #308。详见 [ADR-0080 第 11.8.57 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定 pg 真实 SDK 独立回归固化

新增两份仓库专项源码 gateway-trust-db-native-sdk-material.mjs（Blob 723eb5b7f253555b8d5a9f84d428a76606df5d67）及 gateway-trust-db-native-sdk.cases.mjs（Blob 94276bcf516106cf80fd538a5f3160a2ce55fd92），与最终本地实测字节一致。原认证传输和 SCRAM 门禁 Blob 73aa4d3d23b8fe691a3bcf1d5a0e6cacaa571d30、cb8750b4c8bfa19f60e978f8d14943f2f8820567 未变。固定十四包原始归档 SRI 已独立复核，展开树完整清单 168 项、469685 文件字节，SHA-256 7f876333be574dfd50cd73303ce2bf55e7132bd6319ee32c8adc07c624a1b299。核验十四包身份/解析关系、实际 pg/parser 公共加载路径、无 pg-native 及额外 CommonJS 加载；测试同长度篡改、额外文件和数据库环境继承拒绝。仅独占实验目录的固定材料，不等同生产安装图、文件权限或并发篡改防护。

协作 Linux Node 22.16.0 首轮 15/15，TypeScript 5.8.3 strict checkJs 报 Socket data 的 string 联合类型不匹配（E-274）；以实际 Buffer 检查收窄并补强环境/回收后，最终两份 node --check 及局部 strict checkJs 通过，真实 SDK 16/16（827.032996ms）。重新从维护者原始十四包归档验证 SRI、全新目录展开及复制四份精确源码后独立复跑 16/16（919.298771ms），零失败、取消、跳过、todo，复跑日志 SHA-256 6c8b3fd6976b9b326367b72549bac2909c0ff617d2ff67d5c53b831591939638。十四项真实合成认证场景、两项材料/环境负向；正常及分片、错误口令、签名后同批成功/就绪阻断、五类降级、截断、沉默、非法尾随、未受控假就绪、真实迟到口令回调均验证。最终认证批次确定性收齐后交付，不冒称物理 TCP 分段。全部认证场景确认两端 Socket、注入 stream、Client end、监听关闭及端口重新绑定；失败回收钩子在监听前登记。未发送 SQL，Terminate 本地消费。

本轮完整逐段读取编码错误复盘 2409 行，新增 E-274。固定 pg 专项需外部审核材料，保持独立于 ready/boundary，package.json、共享配置、锁均未变；boundary 预计 374 项，新增独立专项 16 项不计入其中。未运行全仓 Vite+、正式中文/文档检查、Windows 或 Docker。RC25 发布原件及实际公开控制接口尚未装配，不使用 pg 合成测试代替 Prisma 原生规划、真实数据库、ACL、事务或生产准入。保留全部真实拒绝状态，PR #308 Draft、Assignee adui-dev，不合并。详见 ADR-0080 第 11.8.58 节。

## 2026-12-11 · A9-07c3b2 固定 RC25 材料闭包审核

固定基线 a40a13b5176f306991a78f85e9fcbede78821ae3 已包含 §11.8.58 的独立 pg 专项，原 16/16 与复跑为历史实测，本轮未重复执行。以实际 pnpm-lock.yaml Blob c84d33e449f228fee0e2818966603a8713d78efb 和原锁图解析器 Blob d03fa30cbf19cf77cca9617dac0e533583bcf532 在协作 V8 执行现有纯解析函数，保留原 Linux x64 glibc 平台规则；从 apps/server 固定 @prisma/orm-postgres@8.0.0-rc.25 完整快照（含实际 Toolchain RC25 及 peer 上下文）独立遍历兼容边，得到 133 个完整快照、133 个不同包坐标、205 条兼容边、90 个必需路径可达快照、43 个仅可选路径可达快照，排除 54 个平台不兼容快照/边。本子图不含锁补丁；之前已收到的 14 个 pg 原件全部属于该子图，仅补齐剩余 119 个归档，不重复下载。此为原生控制接口独立合成实验的 Provider 依赖闭包，不是三工具整体 240 快照图或正式工具镜像安装名册，不证明实际加载、授权或生产完整性。

实际子图存在九组同名多版本坐标：@types/node、pg-connection-string、package-manager-detector、undici-types、confbox、vscode-languageserver-protocol、source-map-js、vscode-jsonrpc、vscode-languageserver-types。后续不得使用单层平铺装配，须按具体锁快照及每条依赖边绑定解析槽位并验证所有实际加载路径。根 package.json engines.node 与固定工具 Dockerfile 均为 24.18.0，当前 Linux Node 22.16.0 不满足子图中 @voidzero-dev/vite-plus-core@8.3.8001 的 Node 22.18.0 及对应版本范围条件；不得将现有 pg 的 Node 22.16.0 局部验证推广为完整 RC25 运行证据。Node 24.18.0 Linux x64 独立发行归档及签名校验材料尚缺；独立运行时也不等同于固定 Docker 镜像身份。

另行交付一次性 PowerShell 7 材料收集脚本 ADui-SCADA-PR308-RC25-material.ps1（SHA-256 747e7aac756f5b0477cdbb859e5ac123f8cfacd6cdc16e0e6e3b870f4c97996c），仅在已匹配固定锁的仓库根目录启动，读取锁及固定 119 包清单、从官方 registry 下载原始 tgz、按固定 SRI 验证每包和 ZIP 内原件，输出独立临时目录分卷 ZIP；另尝试官方 Node 发行归档和校验清单/签名材料，仅对照 SHA-256，不执行且仍须独立验证发行签名。脚本固定归档清单按 LF 排序文本 SHA-256 ea05f5cd3f2db45c39bfa736c85d0aae15ffdc1a889b79edb57dbf460f392462，和实际锁图输出的 119 项、2633 字节及 FNV-1a-64 ebbe77b9f4363f63 一致；本地静态校验名称、文件名去重通过，V8 执行同等锁行 SRI 提取规则逐项匹配 119/119。当前协作环境再次实际请求 registry.npmjs.org 与 nodejs.org 均 DNS 失败，未取得新归档或运行时；无 PowerShell 环境，未实跑下载脚本，不宣称下载、ZIP 或 Node 签名已经验收。无需真实凭据、安装脚本、工作区依赖、Docker、数据库或 SQL。

本轮仅新增材料计划及证据文档，未修改仓库代码、正式测试、依赖、配置、锁、镜像入口或 main；未完成本轮编码前错误复盘全文重读，不提前编写正式装配代码。独立 pg 专项历史 16 项、boundary 预计 374 项不变，本轮未运行全量质量链。下一步仅在取得固定原件及合格独立 Node 运行时后按精确解析槽位装配 RC25，核对公开入口与受控同连接生命周期，再推进规划及目录/ACL；所有真实数据库、写入、生产及独立操作授权保持拒绝。PR #308 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-12 · A9-07c3b2 固定 RC25 材料及独立运行时局部实证

基线 0da63edb1a1e051334f49d2386b659d7bc331453。实际读取新增 119 原始 tgz，顶层 package.json 身份和文件名匹配 119/119，无重复坐标；协作 Python 计算原始 SHA-512 SRI，V8 现有固定锁图独立计算预期 119 项，规范名册 14057 字节，双方 SHA-256 10355616e9f3acd2f649ef4401565adbe0b3920a9d47510695e10ab32cfd6991 一致；V8 摘要函数经 abc 已知向量自检。首次临时探针误以为全部归档顶层目录均为 package，实际部分 @types 使用不同目录，修正为唯一顶层普通 package.json 并复验通过；未修改正式归档审核代码，不作完整 tar 成员安全审核通过判断。

独立 GPG home 实际导入 Node 官方 release-keys 发布者公钥，官方完整指纹 C82FA3AE1CBEDC6BE46B9360C43CEC45C17AB93C，验证返回 GOODSIG、VALIDSIG，签名明文与随包清单 cmp 退出 0；GPG 本地 ownertrust 未设置，官方指纹独立比对。Node 发行 SHA-256 55aa7153f9d88f28d765fcdad5ae6945b5c0f98a36881703817e4c450fa76742 与签名清单一致，独立已核验 bin/node 在 env -i 下实际输出 v24.18.0/linux/x64/glibc 2.41，退出 0。不执行 npm 生命周期、第三方包入口或 SQL。

实际静态读取 RC25 原件 exports、控制 facade、Toolchain createControlClient 及默认 PostgresControlDriver，尚无真实加载/同连接规划运行。旧 14 包的历史原件及证据包可定位但原始字节复制实际拒绝；正式代码前错误复盘全文已获取但未逐段通读，故仅四份文档。未执行 Windows/Vite+、完整文档检查、联合 boundary、pg 复跑或真实 Docker/PG；boundary 预计 374 项、独立历史 pg 16 项不变，全部真实准入保持拒绝，不修改依赖、锁或 main，不合并。详见 ADR-0080 第 11.8.60 节。

## 2026-12-12 · A9-07c3b2 完整 RC25 独立原生接口实证

基线 8fd2aa9dece4c6e71a15854751462608f2743552。实际取得两份合计 133 个原始 tgz；逐包 SHA-512 SRI 规范名册 15646 字节、预期/实际 SHA-256 489a523c53d91e368cfce28ca54d2aa851754a2331e07ebdd605652e9e88ea1a 一致。锁图投影 4175 字节，独立 SHA-256 16bfffb4d7438bf25bf211e18183a21b3092e0cff38212bd994e9b2a7258697b 一致。首次手工转写索引数组少一个空项，数量断言拒绝，按显式索引恢复及核对完整图摘要（E-275）。实际展开 5690 文件/150830573 字节、205 精确链接、9 组多版本分槽，无安装脚本。两份独立目录装配名册与探针输出一致。

Linux 固定 Node v24.18.0、x64、glibc 2.41；非 root、清空环境、Node permission 限读及宿主 30 秒预算，OS 网络 namespace 受限未建立。真实公开模块导入及 482 不同文件 URL、49 对跨槽位解析核验，原始 SDK 代码未修改。合成 Client 三次元数据 SELECT、一次 descriptor 创建、重复连接拒绝、关闭幂等及关闭后拒绝通过；首次探针误判 descriptor options，实际包含 DateStyle ISO（E-276）。实际并发调用两次进入 descriptor，实验同步消费仅接受一次；真实 close 吞掉 end 拒绝对照。真实 introspect 事务内/外分别捕获 19/20 调用，事务内两次配置/恢复无 BEGIN 或 ROLLBACK，外一次配置及 BEGIN、ROLLBACK 各一。仅合成查询接收，不发数据库 SQL；不宣称真实同连接 SCRAM、PG19 事务、GUC、目录、ACL、预览、严格验证或后端回收。

独立复跑日志 SHA-256 7e276cefe29e778f3a8e464097af48668d1fb3d14ae1a251babdcc1bee2e4fe7，cmp 退出 0，装配日志 SHA-256 c7595be5605175241250087e93bceee05905d47833f5675505b447a2412a7a77；实验源、图、日志另存证据 ZIP（SHA-256 7c19a2ff31ca245d4e4b6c77225fcb430f53d0dae0c93a64c3fc2acca4be0438）。错误复盘全文取得但只完成部分逐段通读，本次未新增正式代码，不计入正式专项测试数；boundary 预计 374、独立 pg 历史 16 不变，未重跑 pg、正式 Vite+、文档检查、Windows、真实 Docker/数据库。当前实际授权不变，真实准入保持拒绝。详见 ADR-0080 第 11.8.61 节。

## 2026-12-12 · A9-07c3b2 固定合成认证同连接交接实际回归

基线 f2249e2c9963f9b5c497497065de86df742dc160，编码前逐段重读 AI_MISTAKES 全文（Blob eb38b673d7c7f7ce61fc1f5f0444fb539c757aab），复核当前 ADR 及原传输/认证/真实 SDK。使用前批独立核验并装配的固定原件，从 133 槽位复制 pg 精确十四包至独立临时 node_modules；既有材料清单的 168 条目、469685 字节及 SHA-256 7f876333be574dfd50cd73303ce2bf55e7132bd6319ee32c8adc07c624a1b299 实际验证通过，并验证同长度篡改及额外文件拒绝。固定 Node 24.18.0 首轮 SDK 测试因其自动注入 NODE_TEST_WORKER_ID 被旧白名单拒绝；仅补入此精确变量，旧 SDK 专项 16/16 后新增四项实际 20/20。未运行安装脚本或连接真实数据库。

固定探针门禁专项 24/24（原 15 + 新 9）；真实 SDK 20/20（原 16 + 新 4）。最终在独立目录清空环境执行 env -i PATH=/usr/bin:/bin <固定 Node> --test gateway-trust-db-native-auth-transport.cases.mjs gateway-trust-db-native-sdk.cases.mjs，44/44，零失败/取消/跳过/todo，778.227742ms，退出 0，原始日志 SHA-256 ff83c8ff266566b9932c82228737dc522eba5f223151c644d5c6207b51a4b5de。真实 pg 仅与独立合成回环 TCP 对端交换认证和固定 Query 帧；不执行 SQL。正常与分片同一 Client 一次连接三次 query；错误签名零 query；错误行值无 DataRow 交付、无追加回滚。每个实际场景双方 Socket/监听结束与端口重绑仍须通过。

固定 TypeScript 6.0.3 CLI 使用 --allowJs --checkJs --noEmit --strict --target es2022 --module nodenext --moduleResolution nodenext --types node --typeRoots 指定固定 @types/node 槽位 --skipLibCheck 对四个变更 MJS 与原 SCRAM MJS 实际退出 0；同五文件 node --check 退出 0。测试/类型检查对应实际 Git Blob：auth-transport 7d04270f49ad4b4185ddcb56f51ed2e02beb6427；auth-transport.cases 75a1e363b86021a0fc80ea092703b7e15fef169a；sdk-material 8902116ae39febdc4753cbe36d19bcc13dffd19e；sdk.cases f706b7cfc30a6b04f474c1f5a3c716ca7d5060ca；未变 scram cb8750b4c8bfa19f60e978f8d14943f2f8820567。未执行全仓 Vite+、文档检查、完整 boundary、Windows、Docker、PG19、原生规划与权限验收。boundary 预计 383 项、独立 SDK 20 项不并入；保持全部真实准入 false，不修改依赖、锁、脚本入口或 main。详见 ADR-0080 第 11.8.62 节。

## 2026-12-12 · A9-07c3b2 固定 RC25 与 pg 同一认证连接读取联合回归

基线 d10b26462c97785b9e709789fdca7577846192e3，先恢复并逐一核对原 auth-transport、auth-transport.cases、scram、sdk-material、sdk.cases 五份 Git Blob，固定 Node v24.18.0 实际基线 44/44（778.994668ms）。独立 RC25 材料目录从已验证原件装配树复制；133 槽位、205 边、5690 普通文件、150830573 字节，完整摘要及链接见 ADR-0080 第 11.8.63 节。Node 二进制 SHA-256 41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c。运行目录四份最终变更源码 Git Blob：control-handoff 696e0856a82874d5442571cdced6e2ee2e80cb20；control-sdk-material 27fbb7234bd5f909c24dfe27e58c71eb044fca69；control-sdk.cases e2f4a7598b0f6fea1a36518b0d60cee980464bee；sdk.cases 5f0fe2cd3de12317ceef9703a1671b8cd8090166；其余四份原模块不变。

实际最终在该独立目录（不是完整仓库；含原固定十四包 node_modules、rc25-fixture/graph.json、slots、probe、固定 node）以非 root oai、env -i PATH=/usr/bin:/bin 执行固定 node --test gateway-trust-db-native-auth-transport.cases.mjs gateway-trust-db-native-control-sdk.cases.mjs。61/61、0 失败/取消/跳过/todo、4459.980987ms、退出 0，日志 SHA-256 c2d66f178abd4d44f115cab8d29ff82938782a4e7aa281f695d0cf0cbe9fbc96。第二文件复用原 SDK 测试注册的 20 项，新增 17 项中 12 项逻辑端口替身、4 项真实 RC25 公开驱动与真实 pg 回环、1 项独立材料篡改回归。两次正向一次 connect 与三条固定 Query，实际回环对端密码学证明匹配、终止一次、双方 Socket/监听回收和端口重绑；错误签名零 query，错误行值两条 query 后无 DataRow/回滚；所有真实准入仍 false。合成对端未执行实际 SQL。不是 PG19 事务、GUC、实际后端回收、目录/权限或规划实测。

四份变更 MJS 实际 node --check 退出 0；固定 TypeScript 6.0.3 CLI 对四文件执行 --noEmit --allowJs --checkJs --strict --target ES2023 --module NodeNext --moduleResolution NodeNext --types node --typeRoots 指向固定 @types/node 槽位，退出 0（动态公开边界使用最小结构类型，非上游声明完整兼容验收）。原中文检查器 Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在四份变更文件加六份空配置占位的独立目录实际检查 10 文件通过。初次真实接线 34/34，静态独立模块解析的 TS2307 五项和非 root 初次联合 60/61 的 EACCES 已按 E-278/E-279 修复，最终复验通过。未执行完整 config:check、全仓 Vite+、中文、文档、Windows、Docker、正式 boundary 或真实 PostgreSQL。boundary 预计 383、独立 pg 20 项不变，真实专项不进入默认 ready；不叠加已含测试计数，不修改依赖、锁、实际入口或 main。

## 2026-12-12 · A9-07c3b2 固定 RC25 计划与严格校验合成目录联合回归

基线 043856ed3f8caa756db491db23e3797ff69bc94b，原八份模块与远端 Git Blob 核对一致，固定 Node v24.18.0、非 root、隔离环境实际基线 61/61（6174.646196ms）。复用原固定 RC25 133 槽位/205 边/5690 文件及 pg 十四包材料。真实原件独立探查取得 20 条规划与 19 条严格验证请求，按完整 SQL UTF-8 和参数序列固定摘要；只在本次新增离线合成目录中使用，不修改已认证连接或实际 SQL 门禁。

最终在独立材料目录以非 root oai、env -i PATH=/usr/bin:/bin 执行固定 node --test gateway-trust-db-native-auth-transport.cases.mjs gateway-trust-db-native-control-sdk.cases.mjs gateway-trust-db-native-control-plan.cases.mjs。67/67、零失败/取消/跳过/todo，4309.71929ms，退出 0；日志 SHA-256 47f711f1234ade3ff97f819c2480dfca2932299fbf25c8701d2d879ba074c45d。新增六项实际：真实 SDK 同逻辑驱动计划预览/缺表严格拒绝、匹配表严格通过、三个固定序列/参数/生命周期负向测试及真实 SDK 事务外 BEGIN 拒绝。计划精确一个 additive 操作、一条建表 SQL 预览，缺表三路径、匹配零差异；五项输出设置仅在合成模型内按固定序列恢复。逻辑创建/关闭各一次；无实际 SQL 执行或实际事务，空临时迁移目录没有生成文件。

两份新增源码 node --check 及固定 TypeScript 6.0.3 CLI --noEmit --allowJs --checkJs --strict --target ES2023 --module NodeNext --moduleResolution NodeNext --types node --typeRoots 指向固定 @types/node 槽位实际退出 0。原中文检查器在独立局部目录共检查 12 个自有代码或配置文件，退出 0；不是全仓文案检查。最终实测 Git Blob：control-plan-transcript 539d7a204d2907d272b40ddf6087161ed2e7b27b；control-plan.cases a82814e6cdb6e76e311100fb0de4aed4e8076441。E-280 至 E-282 记录候选阶段实际问题与修正；最终无失败。未执行全仓 Vite+、config:check、docs:check、正式 boundary、Windows、Docker、实际 PostgreSQL、真实规划或后端/GUC/事务验收；原入口、依赖、锁与全部真实准入不变。新增专项独立于默认 ready/boundary，原预计 383 与独立 pg 20 项不变。详见 ADR-0080 第 11.8.64 节。

## 2026-12-12 · A9-07c3b2 固定 RC25 同一认证连接规划线协议联合回归

基线 04b1f9fdb165bf4533eaedb0c1af6ca02a7c8f6a，原十份专项源码 Git Blob 与远端一致。复用原固定 Node 24.18.0 Linux x64、pg 十四包、RC25 133 槽位/205 边/5690 文件材料及公开接口。依据上一轮真实 RC25 请求日志及固定 pg serializer 独立 Python struct 计算 20 个批次长度、完整原文 SHA-256 和帧数，校验复用后 19 个批次；确认真实 SDK 输出与金样吻合。真实 pg 和 RC25 在合成回环 TCP 上共用一次 SCRAM 认证连接，固定 BEGIN、20 条规划请求、一项 additive SQL 预览（不执行）、19 条严格校验及缺表三路径、固定 ROLLBACK 与实际测试连接/监听资源回收。成功场景均 39 条目录请求、141 个客户端查询帧含事务首尾、328 个事务交接协议消息。合成对端与门禁使用同一固定响应模型；空结果零列 RowDescription，非真实数据库目录元数据。未连接实际 PostgreSQL、未执行实际 SQL、真实事务/GUC/目录/权限尚未验证。

最终在独立材料目录执行非 root oai、env -i PATH=/usr/bin:/bin、固定 Node --test gateway-trust-db-native-auth-transport.cases.mjs gateway-trust-db-native-control-sdk.cases.mjs gateway-trust-db-native-control-plan.cases.mjs：73/73、零失败/取消/跳过/todo，6956.681433ms，退出 0，日志 SHA-256 c97ca996f4bcacdcc4212a423392be5435c08f4b94041d6409363a12181d8601。新六项为完整批次、双向逐字节分片、响应漂移、Bind 参数篡改、额外 Sync、错误签名。客户端篡改均仅 BEGIN 到达合成对端，无规划请求；错误签名零事务，响应漂移仅 BEGIN 与首个完整五帧查询到达，均无成功报告。原 67 项保留，无测试重复注册。六份 MJS node --check 与固定 TS6.0.3 CLI --noEmit --allowJs --checkJs --strict --target ES2023 --module NodeNext --moduleResolution NodeNext --types node --typeRoots 指向固定 @types/node 槽位退出 0；原中文检查器 Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在局部六份代码及六配置占位文件检查 12 个文件通过（非全仓）。E-283 记录候选 JSDoc 实际 TS7006 修正。最终实测 Git Blob：auth-transport a41c72a581a4ecb2a43f987768643686904b55e1；control-wire 5a0cb33f0470e2d0a1164eec526380686418c1ba；sdk.cases 348e7245fe37793b9b09b0918b8cd27bf320952b；control-plan.cases bef32c560fbac939d393c3b336b3d7e45bee610b；control-plan-fixture e8a78e54cf35702989f50ca78dbec6943b2ed9b4；control-sdk.cases 1a0716c06d00d3fb19ea42728e5639aefdee255b。未运行正式 Vite+、config:check、docs:check、全仓 messages:check、正式 boundary、Windows 或 Docker；原默认入口/依赖/锁不变，boundary 预计 383、独立 pg 20 项不变，不将局部联合结果重复累加。planningConnectionVerified、databaseAdmissionPassed 等实际准入均保持 false。见 ADR-0080 第 11.8.65 节。

## 2026-12-12 · A9-07c3b2 实际十表候选静态取证（非原生回归）

基线 a89d4fd55166f3b81a7bad497f7f6feb883fe0ac；GitHub 插件读取该提交固定文件，独立 JavaScript UTF-8 SHA-256 实现以标准 abc 金样自检后复算以下五份源码，与 gateway-trust-plan-review.mjs 的固定值全部一致：

| 文件（apps/server/prisma）   | SHA-256                                                          |
| ---------------------------- | ---------------------------------------------------------------- |
| contract.prisma              | e35bc6e946220df310ce39bdc61e3072ac00630c76efdbb449770e6606e8d61b |
| initial-comments.sql         | 06a47418f3477c263cb19c7a3550a6be3810a4ffd9c22afada7ecd28f6322fb7 |
| gateway-trust.prisma         | ee499b716f81a3dd83a9bce223580875a69a81cd97f5d0945db13c8f10832452 |
| gateway-trust-comments.sql   | 49feff507c67e09fecc6316ee9c5fd6b998faacb24954497eda2ec84f9444156 |
| gateway-trust-inventory.json | d9bd8fecb23c45fda9130b992358c42e36ec942e2da57b9fb00bec18a4b98d76 |

独立解析固定 PSL 模型、物理列名、主键、索引、CHECK、关系及表映射，十二表和十表无重名；十表的模型与上述对象名集合均与库存逐项相符。按库存目标精确比较全部 COMMENT ON COLUMN/TABLE/INDEX 语句，88+10+32=130 条均有中文内容、零重复、零缺失或额外目标。22 个非主键索引中 12 个唯一，12 个外键的 onDelete/onUpdate 均为 Restrict；其中唯一指向基准表的是 scada_gateway_mappings_version_fk，引用 scada_project_versions 的 tenantId/projectId/revision/contentHash。此检查只是源级对象名、注释目标与固定摘要核对，不是 PSL 编译、生成契约语义复算、SQL 执行或原生计划审核。

原件审查锁中 baseline/contract.json、candidate/contract.json、review.json 的字节摘要仍存在，但本会话未取得这三份原始文件，不重新发射或伪造契约。已核对原单表 fixture、transcript 和 wire：20/19 请求名册及 39 批次只适用于现有固定合成探针；未证明实际候选具有相同请求、参数、类型元数据、响应或计划。后续按 ADR-0080 11.8.66 固定独立基准/目标证据和原生请求名册。

当前 Linux Node.js 22.16.0，git ls-remote 直连 GitHub DNS 失败，当前挂载及 Library 标题检索未找到上轮固定 Node 24.18.0、RC25 133 槽位和 pg 十四包的原件。AI_MISTAKES 当前全文已取得（2466 行，含末尾空行），但未逐段通读，按 AGENTS 仅修改文档。未实际执行 73 项历史联合回归、新原生回归、正式 Vite+、类型、中文、文档或全仓质量链；原 boundary 预计 383、独立 pg 20 项保持，不新增或重复累计测试。未执行 Docker、PostgreSQL、DDL/DML、迁移、授权或生产操作，所有实际准入保持 false，PR #308 继续 Draft。

## 2026-12-12 · A9-07c3b2 实际十表固定原件及原生合成规划取证

基线 75125ebce6a55d57d3aa40dbb608d2acfa751638。维护者重新附加四份原始 ZIP，实际 SHA-256、CRC 及成员数量核对如下：

| 原件                                              | SHA-256                                                          | 成员数 |
| ------------------------------------------------- | ---------------------------------------------------------------- | -----: |
| gateway-trust-contract-1KsPwn                     | cd5dec378164565f8d08ccde325b9e2d198a4db584c01a35beeabe711c41c2eb |      3 |
| ADui-PR308-Node-v24.18.0-linux-x64-material       | 71fe06b6919206da56a47e6f89e95b469ad89dca53665909884e29616cdb0392 |      3 |
| ADui-PR308-RC25-npm-01-of-01                      | cb4a6251772942a051a38a529f1a166bbcf99af9604cb606cc0bc7ca6fde3c5f |    119 |
| adui-pg-material-5ca5690639394355be69f50308a2e97a | fba5dd5132cc3386882f7c87b94280f08d146554ef8dfd4774a73b5ec60fe5d3 |     14 |

实际 Node 发行归档 SHA-256 55aa7153f9d88f28d765fcdad5ae6945b5c0f98a36881703817e4c450fa76742 和取出的 bin/node SHA-256 41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c 与 §11.8.60 已独立签名核验的值相符，实际版本 v24.18.0；本轮复用已核验签名绑定，不重复运行 GPG。固定锁 Blob c84d33e449f228fee0e2818966603a8713d78efb 独立推导 133 坐标/205 兼容边，紧凑投影 4175 字节 SHA-256 16bfffb4d7438bf25bf211e18183a21b3092e0cff38212bd994e9b2a7258697b 与历史一致；133 份归档 SRI 规范名册 15646 字节 SHA-256 489a523c53d91e368cfce28ca54d2aa851754a2331e07ebdd605652e9e88ea1a，展开文件名册 5690 文件/150830573 字节 SHA-256 b16df91c5d06f86ea00ca545990f66aae6693b67bbdcd1ea5e503be3b2d277a9，均与固定值相符。独立物理槽位及链接目标复核，不执行安装脚本。临时装配初稿误假定所有包根目录为 package，三个 @types 包实际不同；修正并重新核验成功，属于独立实验装配问题而非仓库代码变更。手工传递锁图时一处空边数组遗漏，经索引名册重建后精确匹配已审核摘要。独立实验加载器核验紧凑投影，不称原仓库材料加载器的 c90b3bb7 原始 graph.json 摘要复验成功。

实际读取三份原始发射文件：baseline/contract.json 110385 字节 SHA-256 715e66ae145d69dbce57c56ddad7bf8cb4569b5ae047abc9bd9ffd73d8e0887d；candidate/contract.json 209557 字节 SHA-256 263df494f208f9d4d629bcbfe9c17647819c828cd2044eccc93d616bb6708e15；review.json 2472 字节 SHA-256 9e08c1ec2a65af6c72646444911e531cc587c603fb440834831595fccbd0ab7b。复算新增十表语义 SHA-256 e80915ce7498a89ee3c4c5e3c94ef533b374d6edd0844c030074f571fe0a6bb5；基准 12、目标 22、去除十表后完整原存储命名空间相等，新增表与审核报告相同，未生成新契约。

真实原生逻辑和内存协议解析两个独立探针各完成 10 场景/11 次调用。基准十二表严格校验零差异；原十二表同一逻辑驱动上候选计划恰好 44 additive 操作、44 SQL 预览（10 CREATE TABLE、12 CREATE UNIQUE INDEX、10 CREATE INDEX、12 ALTER TABLE 外键），完整有序计划公开 value SHA-256 8221d9b911b37e7786a4c5bad7e1147e947f74f839477f20d8c990aeee04f86d，独立比较全部操作 ID；有序 operations 摘要 cdba18d6f8091f70556fbe6754da1cf511f840d81e92be0501b43534fdbaf592、preview.statements 摘要 a97845ff5ff025f016b1b75d748ac6d919c25a4c11a45063b4b68b28298f2376。目标 storageHash 2d92a256136a7a5eba77d08a936fe85e66c1d1632d43bbb759f00b5ddf3d41de。计划不改变原目录，随后真实 strict 拒绝，188 条差异（10 表、88 列、10 主键、22 索引、12 外键、46 CHECK），完整 issues SHA-256 fe6e2a216d14f7b64f5657acba6df800b35635d7e02ad2b2c7ee6e8a884de824；独立二十二表目录严格零差异。七类负向目录分别产生 1、1、2、1、1、1、1 条差异：原工程表列可空性、主键列序、增量到原工程版本外键目标列序、唯一索引、缺 CHECK、额外表及 RLS。每场景一次 descriptor 创建与一次逻辑 end，临时迁移目录保持空。目录行由同一契约派生，属于合成自洽性验证，不能替代独立物理目录证据。

最终真实 pg-protocol@1.16.1 serialize、Parser 和 pg@8.23.1 Result 实验编解码匹配所有原 20/19 固定查询对象/参数及既有客户端批次长度、SHA-256、帧数；各响应有明确列描述（含空结果）、文本 OID、NULL、数据行、命令标签及合成 ReadyForQuery/T。OID/列元数据均为源审查后选定合成值，未向实际 PG19 取证。每个响应完整及逐字节送入实际 Parser 后 Result 深比较相等。最终 11 次原生调用，共 210 请求、742 客户端帧、5777 服务端帧、4881 行、720483 服务端字节（按一次名册计数，不重复计入两种分片）。基准 verify 19 请求/42557 服务端字节/367 帧、向量摘要 27eb4d7eddd590ef025cb389d1cdb6b15e6a676f09954e18beee4cc1dadb4566；计划 20/42625/372，向量摘要 731de69589222479aa893d022ae6925fe1d2c7ab5a704f6789efa2312cb09cc7；完整目标 verify 19/84617/656，向量摘要 33d8b5701d32997a29d45fb374e454a81da7416da81687ec96b89c752411d2e1。独立用固定 RC25 实际公开入口及模块解析槽位审核；直接逻辑探针记录 477 模块 URL/47 实际跨槽关系，编解码探针记录 462/40（部分解析器在 hook 前从已审核槽位加载，非全部加载边计数）。未使用真实 pg Client Socket，未实际进行 SCRAM 或真实网络帧交付。

最终 Linux 非 root oai、清空环境、固定 Node 读权限、宿主 45 秒上限；libseccomp 禁止 socket/connect/bind/listen/accept/accept4，实际 socket 调用以 EPERM 拒绝。逻辑实验日志 SHA-256 a0b58184277c1f20cf40a81304e844f68315e9b378f091176d82c5b4a818eecc；内存协议最终两次均退出 0，日志逐字节一致，SHA-256 3147872de5a333b1b267bee0fa29fbfe14c48ca4866b850571645464deddf0c5。实际临时源码 candidate.mjs SHA-256 6cac5feedd71383702fa1da48fcfb003137148ca4aa298529db76d4cd181a5e3，candidate-wire.mjs 0651707f6cc1792ac66dac44d0ec3b9510e184e0896175725de43f4cdf9ab0f1，wire-roundtrip.mjs 1ee7781a540a9c29f9d90e7ae5cb615bc81585d74c4b062b20286633650734b5。证据 ZIP ADui-SCADA-PR308-RC25-candidate-evidence.zip SHA-256 2b7f66161beaaa7ccfb5c4942bb93d28e2efe5f717d922e18a074717a33e1fe9，含原始日志、临时源码及复现条件。原 73 项联合专项未复跑，以上不是仓库 Node 测试套件通过数；AI_MISTAKES 全文取得但未逐段通读，依 AGENTS 不提交正式代码。本轮未执行正式 Vite+、类型、中文、文档、全仓、Windows、Docker、PG19、真实 GUC/ACL 或实际事务；默认 boundary 预计 383、独立 pg 20 项及所有实际准入不变。见 ADR-0080 第 11.8.67 节。

## 2026-12-12 · A9-07c3b2 固定实际候选双向批次回归

父提交 7813ff642cbb908a9c0d575c7b736f9bd307021d。本轮重新核对四份历史原件 ZIP 与上一轮证据 ZIP，五份 SHA-256 匹配，已有固定实验槽位及 Node 二进制仍在；GitHub Git 直连 DNS 实测失败，采用 GitHub 连接器逐文件核对 Git Blob。错误复盘原文完整重新取得并程序逐行筛查，原防复发段落及本批相关条目详细审查，未声称所有历史案例逐字逐段人工式通读。只新增独立合成协议专项，不改生产执行入口。

从上轮已固定原生 RC25/pg 内存编解码探针仅追加实际完整请求/响应字节记录，非 root、清空环境、宿主 45 秒限制、沿用 libseccomp 六种 Socket 系统调用拒绝与 EPERM 探针，实际退出 0。全部 210 对请求/响应长度和 SHA-256 与历史实际日志一致，十场景原件名册 55 个唯一批次，JSON 305002 字节，SHA-256 30a0d302c622ef8971ab0a8308d1f1444aea6086f1b6ae07dfae589511051985。完整及逐字节测试均使用同一已固定原始数据，未新造预期响应；上轮 44 项计划与 188 缺项等仍为原生内存实证，非本批 TCP 结果。

新增 gateway-trust-db-native-control-candidate-wire.mjs 及 .cases.mjs，实际测试源码 Git Blob 分别为 dffa69c3b98fc958b3edb763a30b629b65d8d183、1692d43d5ac6b2f004357d367fc87b0afc081b19。固定 Node v24.18.0 非 root 最终 24/24、0 失败/跳过/取消，232.933857ms、退出 0（十场景完整/逐字节各一次，加四项组合负向与复制隔离）。两份 node --check 通过；固定 TypeScript 6.0.3 局部 allowJs/checkJs/strict/noEmit/NodeNext，第一次独立命令缺少显式 --types node 产生 TS2591，补齐固定 Node 类型名册后退出 0，未修改项目类型配置；最终代码复验通过。使用原中文扫描器 Git Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 及六份空配置占位独立验证新增两文件，退出 0，不称全仓中文检查通过。

证据 ZIP ADui-SCADA-PR308-candidate-wire-evidence.zip SHA-256 d4130fc9c961ae21ee159afd6c1927b0944508af9db04cf844a6635a106efe60，含两份源码、固定原件、临时捕获源码、日志、摘要及复现说明。原件置于独立目录 scripts/rc25-fixture/candidate-wire-fixture.json，仅独立专项使用，未提交第三方归档或安装树；此处不纳入默认 ready/boundary。原认证传输代码未修改、未新做 SCRAM 或 TCP 接线、未复跑历史联合 73 项；正式 Vite+、全仓类型/中文/文档、Windows/Docker、真实 PG19 与后端身份、事务/GUC/ACL、回滚回收均待。boundary 预计 383、独立 pg 20 项不变，不把新增 24 项计入历史联合通过数。全部真实准入关闭。

## 2026-12-12 · A9-07c3b2 实际候选原生 SCRAM 同连接 TCP 合成专项

父提交 7407ce0869a771d599bc724a7df4e13f530258c0。原始四 ZIP 与两轮证据 ZIP 的六个 SHA-256 全部实际一致，固定 Node 二进制 SHA-256 41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c、三份原始契约和 305002 字节协议原件均复核。由已审阅紧凑投影恢复独立 RC25 槽位和十四包平铺 pg 专项目录，原 pg 加载器完整 168 条路径/469685 字节名册通过；RC25 新明确紧凑加载器在实际执行前后核对 133 槽位、205 边、5690 文件/150830573 字节及完整摘要，固定 Node 和实际公开模块解析边界保持不变。原 c90b3bb7 图文件仍未恢复，原入口拒绝紧凑图，未以另一摘要替代原校验。Git 直连 DNS 实测失败；恢复原源码逐份复算 Git Blob 与远端一致（一次单表向量转写误差由 Blob 核对发现，修复后才运行）。错误复盘全文重新取得并程序逐条筛查，相关案例详细复核，未逐段通读全部历史案例。

旧 pg 20 项和上一轮候选字节门禁 24 项在接线前及首轮接线后分别实际联合 44/44；原 39 请求候选计划的完整与逐字节 TCP 两项实际 2/2。最终增加连续基准与候选场景，复用原始 baseline 19 向量和 delta 39 向量，固定 58 请求紧凑 JSON 9007 字节、SHA-256 90d1c5e8de8b431719d2cfb33aef5908cddbbf3cfb17b2049adbc3be6a099d3c；206 客户端/1106 服务端目录帧、127739 服务端字节、858 行，另有合成 BEGIN/ROLLBACK 共 6 帧。实际固定 RC25 同一 Client/控制器先基准 strict 零差异，再候选 plan 精确 44 项、44 条 SQL 预览，完整公开 value 摘要 8221d9b911b37e7786a4c5bad7e1147e74f839477f20d8c990aeee04f86d；随后目录仍为基准，strict 拒绝 188 项，完整 issues 摘要 fe6e2a216d14f7b64f5657acba6df800b35635d7e02ad2b2c7ee6e8a884de824；独立完整目标及七类漂移完整 issues 摘要与 §11.8.67 实证一致。每次实际底层命令与行数、原固定 SQL/有序参数摘要、完整线协议批次和原生最终结果分别核对；临时迁移目录空，无预览 SQL 转发。

最终 11 场景（原十场景与连续组合）各完整/逐字节 22 个合成 TCP 回环，单次场景名册合计 268 目录请求、948 客户端/6883 服务端帧、848222 服务端字节、5739 行，双模式实际 536 目录请求、15662 目录帧，另 132 个事务包络帧；不计八个故障回环的部分请求。8 个故障：错误服务端签名零查询、Bind 漂移及额外客户端尾帧不交付任何候选批次、响应篡改/截断/沉默均不交付首个候选响应、提前结果与完整线协议后错误结果均拒绝。全部故障无成功报告，不发送后续回滚请求；已建立逻辑驱动者独立确认创建和结束各一次、Promise 已结算。实际 pg 合成证明、单次连接、双方 Socket close、stream close、client end、监听停止和原端口重绑独立断言；成功场景精确 BEGIN/候选目录/ROLLBACK。两项材料负例为紧凑图旧入口拒绝及等长篡改、坏候选材料认证前零读/零交付/零 probe 且关闭一次。仅真实 SDK 与合成回环 TCP，不连接实际 PostgreSQL，不执行 DDL/DML/实际 GUC，不证明真实后端物理回收或 ACL。

最终协作 Linux 非 root oai，env -i PATH=/usr/bin:/bin，固定 Node v24.18.0，独立运行 node --test gateway-trust-db-native-control-candidate-sdk.cases.mjs gateway-trust-db-native-control-candidate-wire.cases.mjs，78/78、0 失败/取消/跳过/todo，14931.196943ms、退出 0；原 pg 20、候选字节门禁 26（增加连续场景两项）、新增真实 SDK 回环 32（22 正向传输、8 故障、2 材料）。日志 SHA-256 cc9bc4512cc1cf412ea6b27b152e5d2123342f42869e3162b6fa59aac5aef7ed。固定 TS6.0.3、@types/node 24.19.2 局部 allowJs/checkJs/strict/noEmit/NodeNext/ES2024 退出 0；组合扩展中间态 TS2741 已修正，详见 E-284。六份变更 node --check 均通过；原中文扫描器 Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在六变更及六空配置占位文件上实际检查 12 文件通过。最终本地实测及远端候选 Blob：auth-transport 7d8d125e7c75b1d9f0c34a948760d870961aea60、control-sdk-material 944e4f90ff4e0412b23d8df75a36fdcb72b02156、sdk.cases d101a389934a432263ca075d5a42f9bae21285a3、candidate-sdk.cases cc996ebc3d03997aebbc272e4703d36db59c7bc8、candidate-wire 3341ec5ac99a6c84c3b36b7fe3eb1953ab3bac67、candidate-wire.cases 921d158a07b416059358d1e93f61d95aa22741ca。

证据 ZIP ADui-SCADA-PR308-candidate-tcp-evidence.zip SHA-256 b737480914889dca9c9cac0dd3941badc161c8ceb23d820de8149814cc3e9688，25 文件，含源码、固定原件、实际日志与复现说明，未提交第三方归档及外部材料树。新专项独立于默认 ready/boundary；原历史 73 项联合未整体复跑（原图材料仍缺），不能混同本次 78 项；默认 boundary 预计 383、原 pg 20 项不变，未执行完整 Vite+、全仓类型/文档/中文、Windows/Docker/PG19、真实身份/目录/ACL/GUC/事务及后端回收。所有真实准入保持 false。

## 2026-12-12 · A9-07c3b2 初始空库预览独立回归

父提交 2368757e63e27334716c692711ea78a0e3d0a6fc；父提交六份变更字节及既有固定证据复核，在协作 Linux 非 root oai、env -i PATH=/usr/bin:/bin、固定 Node 24.18.0 真实联合回归 78/78，16327.651929ms，日志 SHA-256 41211868846bf8b87d1da642fabb5f14236d310026b1fb623dd68d2c8c6f8da3。固定原生包、紧凑锁图及原始契约沿用上一轮验证。原 c90b3bb7 图未恢复，旧历史 73 项联合不声称整体复跑。

新增独立内存探针使用实际 RC25 public API 与实际 pg-protocol 编码；seccomp 禁止 socket/connect/bind/listen/accept/accept4，实际 EPERM 拒绝。仅合成 public 空目录、固定安装角色及 plpgsql 等响应；初始 UTC、ISO DMY、postgres、hex、en_US.utf8 为模型设置，不是实测 GUC。真实 plan 45 additive，45 预览；当前父提交 PSL Blob b325d67b3e212c94bbbe51da9dada79cdf343294 的独立对象名提取与实际输出 45/45 一致（12 表、20 非主键索引、13 外键）。完整 plan SHA-256 07d735a8576af69a53417a0ce1186bd785692be877d15bc7461b27eff9f45c49，operations 4ca2a8ae309959e61a225b5331c2c14b148fc92319919c3070c14f527055b6e4，preview.statements 9bb7aeba01716c59432f448f04d0ca05e2418b57bf8ccf70402eef7c70734514。同一合成空目录严格 189 缺项，含 12 表、85 列、12 主键、20 索引、13 外键、36 CHECK、11 默认值；完整 issues SHA-256 4c0e994e5dc7f5dd2fd1e45faec8747b89f1a54156a3a0b0c1d97c3dc28049b3。去角色、去扩展、旧设置三个独立对照所得完整计划与严格差异不变，表明不能以计划/严格差异证明真实身份与权限。

独立无 Socket 的 pg-protocol serialize/Parser 和 pg Result 完整及逐字节响应取证，固定 39 请求、139 客户端/185 服务端帧、6872 响应字节、18 行；向量紧凑 JSON 6014 字节 SHA-256 c853ffe167a59e7f94616f5ba97da133c2a011ae9907702334f8343edbadcffc；外部 initial-wire-fixture.json 26079 字节 SHA-256 7ff137b8b2d0b8fde9bc20c46c539d9bb16dd18e93079d65c6e635a11915b755。恢复设置真实请求对象摘要 593f2f6dd6db14045ce667c5de3d118d5521e267929bac9eeaf1c0667906517e，线协议 344 字节 SHA-256 d133e43a40b8e1070dc385b64cff2fb3c91a3d44b9ec2af5d6008cdc77f2ef5f；不复用旧恢复参数。合成 TCP 实际 pg/RC25 接线复用旧截止、取消、关闭、固定合成 BEGIN/read/ROLLBACK；新增完整与逐字节门禁 2、真实原生回环正向 2、故障 6，所有旧 78 项保留。六故障分别在固定服务端时区/安装角色/扩展/搜索路径/恢复响应及客户端恢复 Bind 篡改处拒绝，交付完整批次数及逻辑创建、结束和调用结算精确断言；没有成功报告或后续回滚请求。

最终实际 Node 联合 88/88，0 失败/取消/跳过/todo，15868.812387ms，日志 SHA-256 bcd73bded30182a1dc71247343333c9d841e087f58afb06e430ce45ab5cebf06；固定 TS6.0.3、@types/node 24.19.2 局部 allowJs/checkJs/strict/noEmit/NodeNext/ES2024 通过，六份 node --check 通过，原中文扫描器在局部工作树实际检查 13 个文件通过。六实测 Blob：auth-transport 327cc46519933d39ed46d8bee9d714066c9552da、candidate-sdk.cases 7bdb81ec80f5602f4eefaf9a846e01f542e90d6a、candidate-wire.cases c564ad1c41973a1697d0e8f2d3a0cdc9f308dea2、candidate-wire 23178fcbb75567f3d7b72d694fd87be8fb7558bc、plan-transcript 5d9b4f6afacacbd84fb47d9c9fbdde383d0e3fb9、sdk.cases 9cea7c919a995ea40fa767a593a4b65984e5ad84。

证据 ZIP ADui-SCADA-PR308-initial-preview-evidence.zip SHA-256 5436bbe132a8b00faf53cdffc5a3783b7ec58b1ac3fb7a2a804fd1362ebb4c3c，20 文件；含本批六源码、独立捕获原件、探针、日志、复现说明。原件仍独立于仓库默认质量链。AI_MISTAKES 原文已完整取得并对全部记录程序化扫描、核查相关条目；未逐段人工复读全文。协作环境无法 git 直连或运行完整 pnpm/Vite+、Windows、Docker/PG19，因此仅声明上述局部实测；默认 boundary 预计 383、独立 pg 20 项不变。真实身份/目录/ACL、GUC、实际事务及后端回收均未验收；不连接 PostgreSQL、不执行 DDL/DML、授权或初始化，全部真实准入 false。

## 2026-12-12 · A9-07c3b2 同一原生连接身份与初始 ACL 静态取证

父提交 `321776cc80f96cdfdb5e2ce7e36ba0680b67c762`，实际远端 PR #308 Draft/Open，Assignee adui-dev。本次通过 GitHub 读取固定父提交源码，在协作 V8 对源码执行十项结构条件核查，10/10 与源码事实一致；这是源码审查条件，不是单元、协议、SQL 运行或实机通过数。

| 固定源                                                        | 父提交 Git Blob                            |
| ------------------------------------------------------------- | ------------------------------------------ |
| `scripts/gateway-trust-db-initial.mjs`                        | `ed96fd0b7b33fef65b84d1bba7de7453ea5a3aee` |
| `scripts/prisma8-fresh-empty-preflight.mjs`                   | `81ac154f4e587916745c9d449f36072625faae26` |
| `scripts/gateway-trust-db-psql.mjs`                           | `595207c4da3eada93f6133545f9bdfdd033f95e3` |
| `scripts/gateway-trust-db-initial-session.mjs`                | `2228505e0d132dc3da8f59fedc6ed720be569d02` |
| `scripts/gateway-trust-db-native-auth-transport.mjs`          | `327cc46519933d39ed46d8bee9d714066c9552da` |
| `scripts/gateway-trust-db-native-control-plan-transcript.mjs` | `5d9b4f6afacacbd84fb47d9c9fbdde383d0e3fb9` |
| `scripts/gateway-trust-db-catalog.mjs`                        | `87fdce57109d8622d51911bc0b7927ef74e10bfc` |
| `scripts/gateway-trust-db-bootstrap.mjs`                      | `b1e88a2c39a89ffb8dedb9ad5d8d80b00ac8aa44` |

静态条件依次为：六项 SET LOCAL；初始两次读取后回滚和关闭；身份行包含集群/后端/SCRAM/回环/只读；23 类空目录；仅排除非 plpgsql 扩展；初始集群 SQL 仅含 public 直接 ACL 而无 datacl/pg_auth_members/pg_init_privs；安装后 ACL 模块依赖检查角色和 marker 且系统 ACL 查询排除控制函数；psql 启动选项提供强制 SCRAM 及只读默认而固定服务端启动选项未提供后者；初始登记复核限定单容器；原生认证传输固定三步及合成初始 GUC。另人工审阅 `gateway-trust-db-native-session.mjs`（Blob `83d60a8a538d7e71e043bfb19ffa4b40c7b1e187`）和 `gateway-trust-db-dual-runtime.mjs`（Blob `b2206d0f02408637eb8edecbaf867755f9909c9a`），现有身份候选持有事务及关闭生命周期、只检查 rows 形状且未知在途不回滚；双容器过渡仅纯快照比较，不签发认证或实际网络证据。未重新计算这些源码的本地 Blob，不称本轮原生测试执行。

Git 直连 DNS 失败；当前协作容器 Node 22.16.0，未取得原固定 Node 24.18.0、133 包 RC25 材料和上轮初始预览证据包。错误复盘全文 2472 行已取回并扫描相关记录，未逐段通读；遵循 AGENTS 本批仅文档审查及取证，不修改正式代码/测试/依赖/锁/入口。未复跑历史联合 88/88、未执行 Vite+、正式文档校验、Windows、Docker 或 PG19。默认 boundary 预计 383、独立 pg 20 项保持，真实身份、目录/ACL、GUC、回滚、后端回收及生产/写入等准入仍未通过。后续按 ADR-0080 第 11.8.71 节实施离线候选，真实操作仍须独立授权。

## 2026-12-12 · PR #308 初始原生身份、目录及选定 ACL 候选

父提交 `0254e930a8f8da23aac8fa6aaa0241c598fc2f88`。由连接器获取真实候选 Blob，实际在隔离 V8 中使用原文模块体、替换 ESM 导入/导出连接以及 Node util/assert/test/perf_hooks 和 Atomics 同步阻塞替身，顺序执行原 native-session 17 项、原 psql 初始 8 项与新增 10 项。首轮 34/35：新增固定 SQL 断言将 SELECT 换行误判为非法；改用 SELECT 后空白边界，不变更生产 SQL。最终 35/35（214ms，零失败）。适配装载首轮遗漏 target 导入别名，修复适配器后才执行上述测试；不是生产模块失败或真实 Node 测试。原安装后成员查询、系统 ACL 查询逐字比对一致，实际适配目录列表包含原系统 ACL、不混入初始系统 ACL，新增固定补充查询5条。

| 最终候选文件                                           | Git Blob                                   |
| ------------------------------------------------------ | ------------------------------------------ |
| `scripts/gateway-trust-db-initial.mjs`                 | `7c5c94ff6a589fed396f44e88699532eae239fce` |
| `scripts/gateway-trust-db-catalog.mjs`                 | `19ddb77724859a20404bd306e1721867d86834a6` |
| `scripts/gateway-trust-db-native-session.mjs`          | `c9ec0c2d487753b89360f5a9e519a2102ab155f1` |
| `scripts/gateway-trust-db-native-initial-evidence.mjs` | `74f0cd825c2d9f3417981feb50e2385d61448995` |
| `scripts/gateway-trust-db-native-session.cases.mjs`    | `3945a191883426ddd2b71062990c3a916dd1a35a` |

正向顺序为 BEGIN、6 SET、原身份、8 固定目录/补充 SELECT 两轮、原身份、ROLLBACK、关闭（26条查询、一次关闭）；原独立身份与 psql 行为不退化。初始扩展缺失/额外/错误 owner/ns/版本漂移、初始四库名册重复/缺项/越权、原始 ACL NULL/显式空跨轮漂移、额外成员及系统 ACL、五项输出设置逐项漂移、未知在途与关闭失败脱敏、跨入口竞争均纳入新增回归。固定成员数组及每项冻结，不能从外部修改既定预期。当前仅候选观察，允许两次一致且形状合规的显式空 ACL 并保留独立基准 false；不是实际完整四库授权合格，不证明真实初始 public 原始 ACL、plpgsql 版本/成员独立金样或真实 GUC 恢复。

Git 直连 DNS 失败，当前 Linux Node 22.16.0，无 pnpm、固定 Node24.18.0 与 RC25 材料，未恢复完整 Node 工作区或实测 ESM 链、正式 checkJs、Vite+、中文、文档、Docker、真实 PG19。已重新取得 AI_MISTAKES 2472 行全文并核对相关条目，未逐段重新通读；记录 Draft 候选的流程缺口，不声称完整 AGENTS 编码前阅读已通过。既有 package.json 和共享配置精确测试入口原文不变（新增用例进入原 cases 文件），ready 不变；默认 boundary 预计 393（383+10），不是本轮已运行数量；独立 pg20 和历史 88/88 未复跑。所有真实认证、规划、安装、权限、写入、启动及生产准入 false，真实后端回收未核验。见 ADR-0080 第 11.8.72 节、E-285/E-286。

## 2026-12-12 · PR #308 PostgreSQL 19.0 初始 ACL 独立源码证据

父提交 `50b098a1675d1aca82403a4b2022430a4db7e23e`，PR #308 Draft、Assignee adui-dev、70 提交。连接器实际解析 PostgreSQL [REL_19_0 标签](https://github.com/postgres/postgres/tree/REL_19_0) 为提交 `5c839a2a08b9b87a349be97371fac6c5a2873b10`，按固定 ref 读取相关原文。关键源 Blob（上游，不是项目或镜像 Blob）：

| 源路径                                      | Git Blob                                   | 核对依据                                                                             |
| ------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `src/bin/initdb/initdb.c`                   | `d41707246e62ca72dc3a55c22d0c3ee29ee7ef07` | 1313–1336 locale/GUC、1820 初始 Schema 授权、1996 扩展、2033/2052–2053/2073 四库来源 |
| `src/backend/commands/dbcommands.c`         | `5ca1a299efdf72901ab7d692e45324c250143c9a` | 1498–1503 新库 ACL NULL、不继承模板 ACL                                              |
| `src/backend/utils/adt/acl.c`               | `12a6e0153b1ba7dbaa9e2fb86f8bac6e42f72d06` | 850–854 默认库 ACL、912–935 授权者及无显式 grant option                              |
| `src/backend/catalog/aclchk.c`              | `8c70e65d03b8cd434253a31949dc79ef1c8858b0` | 2163/2197/2211–2218 展开默认 ACL、合并变更及持久化                                   |
| `src/include/utils/acl.h`                   | `13fe6df098894bf75faab3df01c32ff810404aa4` | 46 PUBLIC=0、162/169 库与 Schema 权限集合                                            |
| `src/include/catalog/pg_database.dat`       | `4ce20dbe81ff8be3da791e5689454cb277d8c8ba` | template1 初始 NULL                                                                  |
| `src/include/catalog/pg_namespace.dat`      | `3075e142c735663e49949d2b76b5947707003f19` | public owner=pg_database_owner                                                       |
| `src/include/catalog/pg_authid.dat`         | `2960707c7293ae3af337c10ff0a4b5aa85c24cb0` | OID 10/6171 与预定义角色                                                             |
| `src/include/catalog/pg_auth_members.dat`   | `246373251d431b168c54ab47c9c94a7853304be5` | 三项 pg_monitor 成员关系                                                             |
| `src/include/catalog/pg_auth_members.h`     | `b029cc575a5cc043383a79e5ba953621f4697371` | grantor=POSTGRES、admin=f、inherit/set=t                                             |
| `src/pl/plpgsql/src/plpgsql.control`        | `42e764bf36b11a5909ad493a9c0214c53262f8bd` | 默认版本1.0、pg_catalog、trusted/non-relocatable                                     |
| `src/pl/plpgsql/src/plpgsql--1.0.sql`       | `6e5b990fccc068e1782f72b58684a6efd29dbdcb` | 三函数、一语言及所有者                                                               |
| `src/backend/utils/misc/guc_parameters.dat` | `f08536af5c31baf1a06ce9a43da4ff2018bcd05d` | 397/623/1364/1570 编译默认，区别 initdb locale                                       |
| `src/include/catalog/pg_proc.dat`           | `35d7d3c55a8f43e334f0de80a295f482ff5fd975` | 12319 附近 pg_control_system OID3441                                                 |
| `src/include/catalog/pg_proc.h`             | `2f9e0b695e26b8df56f101ce0e2d6e3c2e30b5ed` | 43/64/129 函数原始 BKI 属性                                                          |

项目引导 Blob `b1e88a2c39a89ffb8dedb9ad5d8d80b00ac8aa44` 调用固定 initdb（UTF8/en_US.utf8/OID10 安装角色）及 createdb，不附加权限修改。当前候选 Blob `74f0cd825c2d9f3417981feb50e2385d61448995` 的数据库 ACL 仅禁止展开后的额外条目，没有证明必需条目均存在；扩展版本与输出设置仅观察。实际 V8 原文模块体（替换 ESM 和 isDeepStrictEqual；SQL 未执行）使用六组合成读取行：

| 合成输入                                    | 实际候选读取结果         |
| ------------------------------------------- | ------------------------ |
| 四库均 NULL                                 | 接受                     |
| 四库均显式空 ACL                            | 接受                     |
| plpgsql 版本 2.0                            | 接受                     |
| 普通库 NULL、模板库显式 ACL                 | 接受                     |
| IntervalStyle=iso_8601、bytea_output=escape | 接受                     |
| 四库一项 selectedAclMatched=false           | 拒绝（初始四库直接授权） |

前五项不是独立基准验收通过；本批只执行单轮共享读取函数，复用上一批双次一致性测试的机制，不声称重复执行了完整会话或35/35。上述合成 SQL 返回布尔不能验证真实 ACL。源推导仅产生待独立核实的名册，特别是模板库不能用全 NULL 金样。pg_control_system 的完整初始化 ACL、扩展实际成员及完整系统对象名册仍缺证；不以 pg_proc BKI 默认或数据库自报 pg_init_privs 单独证明最终 ACL。

既有维护者清单查询证据为 PG19.0-trixie index `sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e`、AMD64 manifest `sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e`，官方目录 config `sha256:d4bc84774caeb69f85d1453368c340824392d6ca9bca20ba8594b7f47ffa39e2`；未在本轮恢复这些实际镜像字节或证明包构建与上游源码一致。当前 Linux Node22.16.0，无 pnpm；GitHub DNS 不通，原始下载未成功，当前 HEAD 的 pull_request/push Actions 查询均无记录。已重新获取 AI_MISTAKES 2484 行全文，未逐段重读，故本批仅取证文档，不改代码/测试/配置/锁，未执行 Node ESM、TS/Vite+、中文/文档正式检查、历史35或88项、真实 Docker/PG。默认 boundary 预计393、独立 pg20 不变；所有实际准入 false。详见 ADR-0080 §11.8.73。

## 2026-12-12 · PR #308 初始四库精确 ACL 候选验证

父提交 `7552f8571177d18d922fd16d92e28aa9ddcc6f2b`；已按 AGENTS 逐段读取完整 AI_MISTAKES 2484 行（含补读截断段）。本批最终候选 Blob 为 `scripts/gateway-trust-db-native-initial-evidence.mjs` `18e0a4cf719a5c493c517c61c0c5b65c37c429c2` 与 `scripts/gateway-trust-db-native-session.cases.mjs` `767cf5626710afe6c2f3be386f3a54730dac066b`。第一份及固定引导 Blob `b1e88a2c39a89ffb8dedb9ad5d8d80b00ac8aa44` 已在隔离目录按 Git Blob SHA1 验证原始字节一致；未启动引导程序。核心 `node --check` 与 TypeScript 5.8.3 `--allowJs --checkJs --strict --noEmit --module NodeNext --moduleResolution NodeNext --target ES2022`（本地 Node 类型）退出0。

Node22.16.0 实际独立临时探针（真实 ESM、Node 内置 assert/test，合成查询行、未执行 SQL）：6/6、无失败/取消/跳过，97.309461ms。覆盖四库18条及顺序无关、原始 NULL 状态、空/缺/额外/重复授权、错误 grantor/grantee/privilege/grantable/额外字段、畸形/超界/非法控制字符输入、模板 PUBLIC 差异、固定扩展及 GUC、固定 SQL 结构；临时探针不提交，不计入正式 boundary 数量。

另以最终候选和父提交依赖原文模块体、替换 ESM 加载及 isDeepStrictEqual/assert/test、Date.now 计时与 Atomics 阻塞替身执行 V8 适配：native-session30/30、旧初始8/8，合计38/38；原安装后系统 ACL、初始系统 ACL、成员关系 SQL 和成员名册均与父提交相等。该结果不是实际仓库 Node test runner 验收。新增3项并加强旧用例，默认 boundary 预计396（原393+3），独立 pg20 不变，历史88项未复跑。完整仓库仍未恢复，固定 Node24.18.0、TS6/Vite+、中文及文档检查、真实 PG19/镜像、RC25、认证/规划接线和实际后端回收均未验证。DateStyle、lc_monetary 及扩展完整成员、系统 ACL 独立名册仍待实际证据。原始 ACL 不输出，全部实际准入及 initialIndependentBaselineVerified 保持 false；无实际初始化、授权变更、写入、启动或生产操作。

## 2026-12-12 · PR #308 原生扩展成员候选验证

父提交 `7cd68f89fefe3e9465f9a69ce236f6be9f69f240`。新核心 Blob `e0b2d4c2a947a6c53a7deee507e4172807318dea` 与隔离本地 git hash-object 一致；候选初始证据 Blob `bb33a286420b90fed1e0b45cdd0f147ebf6e3041`，会话回归 Blob `e97d566aa62fcc72ed4536abac4adab812bb8600`。

按固定 PostgreSQL REL_19_0 提交 `5c839a2a08b9b87a349be97371fac6c5a2873b10` 的 plpgsql 安装脚本、控制文件、pg_proc、proclang、pg_depend、functioncmds 和固定类型/语言目录，精确读取并核验指向唯一 plpgsql 1.0 的全部 e 类成员依赖：三个 C 函数和一个受信过程语言，双端 subid 为0，固定 Schema/所有者/参数类型/返回类型/严格性/函数种类/安全属性/库路径及 C 符号，语言必须引用实际三函数 OID。未知对象类别保留后拒绝；稳定错误、缺项/重复/额外及错误关联拒绝。动态成员 OID 仅用于同事务两轮精确一致性，不固定实际数值、不进入报告。扩展不可迁移且无配置表及条件；原八项读取/轮、事务边界、四库 ACL 和安装后核验均不变。未涵盖其他类型依赖边、全部函数属性、实际共享库字节或完整系统 ACL；不得视为独立镜像基准。

本批已逐段通读 AI_MISTAKES 全2484行。实际 Node22.16.0 隔离 ESM 探针6/6（合成目录行、真实 node:test/assert），新核心 Git Blob 与本地字节一致，语法和 TS5.8.3 strict checkJs 通过。仓库新增3项尚未运行完整 Node runner，默认 boundary 预计399、独立 pg20 不变；历史88项未复跑。固定 Node24/TS6/Vite+、中文/文档检查、实际镜像/数据库及 RC25 原件仍待验收；所有实际准入保持 false。临时探针覆盖正常/无序、扩展属性、成员边、对象定义、JSON/动态身份及固定只读 SQL 结构；复跑202.74641ms，无失败、取消或跳过。临时探针不提交，不计入正式用例数；未实际执行 SQL。新增仓库用例覆盖顺序无关及报告脱敏、稳定错误成员、末次错误与动态成员身份漂移。未执行这些新增仓库用例，不能将独立探针计作集成测试。

## 2026-12-12 · PR #308 系统 ACL 独立源码取证及共享 SQL 兼容缺口

父提交 `1d09c0eef164305993cdfe54fde43f521b213f11`；重新固定官方 PG19.0-trixie 镜像目录提交 `c0314bde8d86ef4bdf06678d1dd8634e9afdcb86`：index、AMD64 manifest、config 三摘要一致，12 层压缩大小逐项合计 169873667 字节；实际 AMD64 软件包为目录声明的 19.0-2.pgdg13+1，未取得镜像实际文件字节。独立提取固定 PG19 上游 67 个显式 proacl（51 owner、11 owner+pg_monitor、5 owner+pg_read_all_stats，共83条直接 EXECUTE）及 information_schema 69 个关系声明、63 个 GRANT（1 Schema、62 关系）。确认 initdb 的 setup_privileges 先于 setup_schema，而普通授权不会自动记录 pg_init_privs；现有初始和安装后共享 systemAclSql 的默认回退会在固定源模型误拒绝 information_schema 的 63 个合法授权对象。pg_control_system() 初始源码候选为原始 NULL、owner/PUBLIC EXECUTE、无 i 类初始记录，安装后专用门禁不混用。完整名册、来源、反例及后续独立取证要求见 [ADR-0080 §11.8.76](adr/0080-gateway-trust-postgresql-transaction.md)。

实际从固定 Git Blob 原文按对象记录解析 proacl、独立核对字段次数 67/67、唯一 OID 67；按 CREATE VIEW/TABLE 与 GRANT 逐名匹配，69/69 声明唯一，62/62 SELECT 授权目标唯一且存在，另 1 条 Schema USAGE，未授权关系 7 个。官方目录逐项核对 12 个层及压缩大小，先识别带括号的整数大小得到 10 层，补充两条仅以 B 表示的 116、183 字节后，12 层总和精确匹配。该统计为连接器取得原文后的独立静态提取，不是 Node 测试、镜像内容审核、SQL 实测或现场故障复现。源码引用、完整名单和原候选失败机理详见 ADR-0080 §11.8.76。

仅文档取证及候选缺陷登记；未逐段重读 AI_MISTAKES 全文，不改代码/测试/依赖/锁或执行入口，不执行真实 SQL、数据库、Docker 或正式 Node/TS/Vite+。默认 boundary 预计399、独立 pg20 不变，未复跑历史88项；实际镜像字节及完整系统 ACL 仍待取得，全部真实准入 false。保持原 Draft PR。

## 2026-12-12 · PR #308 系统 ACL 独立候选验证

父提交 `e4e4181a9dbdb761846111269fc5810071bcfa50`。

按 ADR-0080 §11.8.76 将固定 REL_19_0 67 个显式 proacl 函数（83 条直接 EXECUTE）、information_schema 一个 Schema 与全部69个关系（62个 PUBLIC SELECT、7个未授予），以及初始 pg_control_system() 精确候选名册接入初始和安装后共享 SQL。两个阶段分别核验138/137个对象；按固定名称、类别、函数 OID/输入类型 OID、owner、原始 ACL NULL 状态、完整 grantor/grantee/privilege/grantable 及初始记录 subid/类型/完整授权匹配。只排除进入独立名册核验的对象原通用自比较，列/类型/语言及其余系统对象保留原双向 EXCEPT ALL；安装后控制函数仍由原专用契约核验。额外显式或记录初始 ACL 的 pg_catalog 函数进入独立比较后拒绝，不按权限过滤授权条目；无序名册、稳定错误、伪造初始 ACL 和错误阶段独立验证。仍为上游源码候选，动态关系/Schema OID 不作为固定金样，其他对象完整独立名册与实际指定镜像待核实。

最终候选 Blob：

- `scripts/gateway-trust-db-native-system-acl.mjs`：`a24349e48840d2200d43e5c0cd97407fbc61ee81`
- `scripts/gateway-trust-db-native-system-acl.cases.mjs`：`b85b77ae03a630cf6dad645841cb907180e52833`
- `scripts/gateway-trust-db-native-initial-evidence.mjs`：`c4edddd651da716565b739af9977c49630aab3ee`
- `scripts/gateway-trust-db-catalog.mjs`：`fe032abd045ecf5fbf6b28ba04f3c303bf28b8f5`
- `scripts/gateway-trust-db-native-session.cases.mjs`：`0740da11fbc3904ea557b0c7b3b9d699424ebaaf`
- `scripts/gateway-trust-db-boundary.cases.mjs`：`89ec54013f06bb06f313b77cf8e9bb99c20eb127`
- `package.json`：`e9768f74d7779ba8a79ecd6048916cdee2cc7f49`
- `scripts/check-shared-config.mjs`：`2becb728e32d855bfa699754aaac1f35f288e1c6`

本批已逐段通读父提交 AI_MISTAKES 全2484行（补读截断段）；新核心及独立回归的最终 Git Blob 与本地逐字节一致。固定源码重新逐项解析和对比 67/67 函数、69/69 关系、62个唯一 PUBLIC SELECT 及 Schema USAGE 一致。Node22.16.0 实际运行新增独立仓库专项6/6（合成目录证据和固定 SQL 字符串检查；524.658863ms，零失败/取消/跳过），两文件 node --check 与 TS5.8.3 strict checkJs 通过；初始/安装后合成 JSON 字节43007/42812，初始 SQL 字节5160，不改变已有查询数、超时、输出预算或驱动权限。新增会话集成用例1项、扩充安装后既有回归，两个入口和测试配置静态核对通过，未运行完整会话/边界套件或固定 Node24/TS6/Vite+、全仓中文/文档检查、真实 SQL、Docker、PG 或 RC25。默认 boundary 预计406（399+7）、独立 pg20 不变，历史88项未复跑。独立镜像基准与全部真实准入保持 false，原 Draft PR 不合并。

## 2026-12-12 · PR #308 固定 PostgreSQL 镜像原件采集预检

父提交 `5c52cf1e7671c0198d30068dbfcc057d313c1b69`。已核实 [PGDG 官方软件包目录](https://ftp.postgresql.org/pub/repos/apt/pool/main/p/postgresql-19/) 列有 `postgresql-19_19.0-2.pgdg13+1_amd64.deb`，目录日期 2026-11-20 17:54（原目录未标时区），大小 7728968 字节，与既有固定 Dockerfile 声明的 PG_VERSION 一致；对应 client 包目录大小 2220368 字节。公开目录不是包的 SHA-256、APT 签名、真实安装文件或镜像身份。

协作容器实际 Node 22.16.0，找不到 Docker、skopeo、crane 或 psql；curl 访问 registry-1.docker.io 与 apt.postgresql.org 均为 DNS 无法解析（退出 6、HTTP 000），网页端固定 registry manifest 及确切 .deb/.buildinfo 不能直接读取，二进制下载端口失败。未取得任何镜像或包原始字节；不宣称实际 PostgreSQL 19 安装内容通过。

下一步优先采集固定官方 registry 原始 index、AMD64 manifest、config 与12个压缩层（15个原始对象；层大小合计169873667字节），按固定摘要及描述符大小验证全部对象，并用 config 的有序 DiffID 核验完整解压层。已存在的本机镜像可用 `docker image save --platform linux/amd64` 导出固定 manifest 引用作备用原件，只允许保存镜像、不自动 pull 或启动；导出可能重建清单或重压缩，必须区分导出证据与原始 registry 证据。 具体采集与后续文件核验见 ADR-0080 §11.8.78。保留原生工具归档的构建回执及依赖目录约束，不为官方 PostgreSQL 镜像伪造工具构建回执或修改该门禁。只在实际原件取得后评审独立 PostgreSQL 审核路径；不将受检镜像自报文件或数据库目录用作独立预期。默认 boundary 预计406、独立 pg20 不变，历史88项及正式质量链未复跑。已重新取得当前错误复盘2490行并筛查相关条目，未逐段通读；本批仅取证及文档，不编写或修改仓库代码、测试、配置或依赖。所有真实数据库、启动、写入与生产准入仍关闭，PR #308 保持 Draft。

## 2026-12-12 · PR #308 镜像 index 匹配及集成验证范围调整

父提交 `1e3ad3e406dc5e058ea52b56a54a4b1b47d3e7e6`。维护者于 2026-12-12 明确同意收敛验证范围、优先真实 PostgreSQL 集成验证。维护者 Windows 实际执行 `docker image inspect postgres:latest --format '{{json .RepoDigests}}'`，返回 `["postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e"]`，与已锁定 index 完整摘要一致。这是本地 RepoDigest 观察，不是 AMD64 manifest/config 原始字节或实际运行版本的证明；仍使用 §11.8.76 固定 AMD64 manifest（`sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e`），禁止按 latest 启动。

维护者批准范围见 [ADR-0080 第 11.8.79 节](adr/0080-gateway-trust-postgresql-transaction.md)。复用当前 `pnpm run db:prisma8:gateway:host:preflight`（固定 Windows 本机 Docker Runner，仅读取 info/inspect/ls，检查固定 manifest 引用、平台和同名/同项目资源为空并双次复核；不拉取、创建、删除、启动或访问库）。实际预检未取得，不能以 RepoDigest 替代。若固定 manifest 无法在本地解析或资源不为空，停止并诊断，不自动拉取、接管、清理或改锁。

本次仅核对维护者提供的完整摘要、远端固定候选与现有只读入口；未取得原始 registry 对象、未运行 Docker 宿主预检、数据库、原生 Prisma、正式 Node/Vite+ 或文档质量链。协作环境只有 Node 22.16.0，未找到 Docker、pnpm、vp，Git 克隆因 DNS 失败；未修改代码、测试、配置、依赖或执行入口，不宣告任何新增测试通过。默认 boundary 预计 406，原独立 pg20 与历史 88 项证据不变，PR #308 保持 Draft，待独立操作授权。

## 2026-12-12 · PR #308 固定 PostgreSQL 镜像本地解析修复（E-288）

父提交 `a8595c7f43d335126783bc80ec18dddbed4fe320`。维护者 Windows 宿主预检先报“可信采集宿主查询失败：固定本地镜像”，退出 1。随后同机只读对照：直接 `docker image inspect --format ... docker.io/library/postgres@sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e` 返回 No such image（退出 1）；以 `postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e` 并显式 `--platform linux/amd64` 查询退出 0，Id 与 descriptor.digest 均为固定 AMD64 manifest，媒体类型为 application/vnd.oci.image.manifest.v1+json、size=3251、os=linux、architecture=amd64、版本 annotation=19.0。证明该本地存储未提供可独立解析的子 manifest 仓库引用，但已能通过固定 index 选择目标平台；不等于完整镜像原件或 PostgreSQL 实际运行版本验收。

最小修复：宿主只读 inspect 改用固定 index 引用及显式 AMD64 平台，非镜像 inspect 参数不变；停止态 PostgreSQL 创建同步使用相同固定 index、原有 --platform linux/amd64 和 --pull never。仍严格核验选定平台 manifest Id/描述符或既有传统固定 Config Id 形态，拒绝用 index Id 代替平台身份、摘要/架构/描述符异常及查询失败；不使用 latest、不切换镜像、不重试或拉取。资源独占、双次复核、停止态/运行态容器实际 Image 身份核验、密码、ACL 和全部准入门禁原样保留。真实容器创建的选定镜像身份仍须在独立授权后实测；不能由 inspect 成功推断 create 成功。

协作 Linux Node 22.16.0 使用从本次候选实际提取的 inspect/readImage、固定身份与容器创建参数函数（引导命令采用有限替身）运行独立原生 node:test 6/6，0 失败、取消、跳过（94.570806ms）；两份提取模块 node --check 通过。覆盖真实返回形状、传统 Config、错误平台/摘要/描述符、缺失时无回退及脱敏、非镜像参数保持、固定创建参数及禁止拉取。提取模块 SHA-256 分别为 d57bd745dd78f73f2c7f188ccd3274945f50792982a8cdf523d1aac97c4f40ef 和 490b7501694de9249d06cfe85d1d0bb39ccb970c5f574845933e09f3b505bed3。五份候选 MJS 使用移除 ESM 导入/导出及替换 import.meta.url 的 V8 适配语法解析通过，非完整 Node 模块执行。新增一项宿主回归，扩充原宿主、资源及引导测试断言；未执行完整仓库宿主联合测试、正式 Node24/Vite+、中文或文档门禁、修复后 Windows 宿主预检和真实 Docker/PG19。错误复盘重新获取完整 2490 行并核对 E-187/E-204/E-235 等相关案例，未将历史结果作为本轮实测。

本轮不改依赖、锁文件、业务库、网络/卷隔离或生产权限；不创建、启动、删除资源或操作数据库。按 §11.8.79 继续原 Draft PR #308，全部实际准入保持 false。下一步只需维护者复验 `pnpm run db:prisma8:gateway:host:preflight`；正式宿主回归和质量检查集中执行，不重复原镜像取证或 c3b1。

## 2026-12-12 · PR #308 Windows 宿主预检实际验收

核对远端候选父提交 `245b4d388e01d9c4b06766a6b06b6d646ef38656`。维护者于 2026-12-12 提供修复后 Windows 实际命令 `pnpm run db:prisma8:gateway:host:preflight` 的完整 JSON：version=1、status=GATEWAY_TRUST_HOST_PREFLIGHT_PASS、imageId=imageManifestDigest=sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、imageIdKind=TARGET_DESCRIPTOR、descriptorSize=3251、descriptorMediaType=application/vnd.oci.image.manifest.v1+json、resourcesAbsent=true、preparedHostVerified=false。databaseAccessed、databaseWritten、resourcesCreated、resourcesRemoved、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 全部 false。终端正常返回提示符，未单独打印数值退出码和本机 HEAD，不将日志严格绑定到某 SHA。E-288 实际只读宿主解析阻塞关闭，不再重复取证或预检验收；后续实际创建前的程序内身份复核仍保留。

协作环境实际 Node v22.16.0，仍缺 Docker/pnpm/vp，GitHub 直接 git ls-remote DNS 失败。通过 GitHub 读取并恢复引导模块，git hash-object 与远端 Blob 9d32d38bd33f38d6fa392b84980770f9b27197f5 一致；实际 node --check 及 Node assert 独立三组局部检查退出 0：固定 index+AMD64+--pull never、固定网络与禁止端口/特权等参数；四种非法创建记录拒绝；固定 Bash 脚本 /bin/bash -n 仅解析成功。原 cases 文件本地 Base64 转录失败，Blob 不匹配，未运行该文件，不宣称完整 Node 测试套件通过。上一轮提取函数 6/6 属历史报告，本轮不重复计入实测。正式宿主/边界联合回归、Vite+、中文、文档及真实 Docker 创建/PG19 未执行。

本轮仅实际预检验收记录、原引导模块局部核验与既有内部入口衔接审查。重新获取当前 AI_MISTAKES 全文 2496 行，未逐段完整重读；因此不修改代码、测试、配置、依赖，不新增可执行入口。未创建、启动、停止、删除 Docker 资源或连接数据库。原 Draft PR #308 保持不合并，准入全部关闭。

#### 2026-12-12 · A9-07c3b2 首次隔离空库编排局部验证

协作环境实测 Node v22.16.0，核心 Blob 340ac5db644bf2b0a002fd0bc83357b8d61ffb56、CLI Blob 8b1d59af006b36407841b93ac16142e282f127a0 本地 git hash-object 与远端候选逐字节一致；两个 node --check 通过；TypeScript 5.8.3 对核心 strict checkJs 通过。基于精确核心及 CLI 的独立替身 Node 探针实际 8/8 通过，覆盖参数/平台拒绝、阶段顺序、同一对象、就绪超时及异常输出、指纹/证据缺失、失败脱敏、两项独立回收、CLI 拒绝。正式新增 cases Blob 0abe13fcf8b5c4298c9c0eba9bfde74f47bd8612 本地传输解码不一致（E-171 同类）而未运行该文件，不将独立探针算作正式仓库测试；新增 cases 已接入原宿主回归脚本及共享配置检查，脚本映射静态核对通过。协作环境无 Docker、psql、pnpm、Vite+，未执行全量正式 Node24、Vite+、中文、文档门禁或真实 Docker/PostgreSQL，不声称实际空库验证通过。

维护者实际创建/启动授权已取得；待本机正式宿主回归、共享配置、中文检查及一次性固定实际空库命令结果，不将授权或模拟等同真实验收。保持全部业务准入拒绝，保留远端现场。

#### 2026-12-12 · A9-07c3b2 Windows 首次空库失败及现场诊断

维护者 Windows 同步父提交 216b10a 后执行宿主专项 118 项（117 通过、0 失败、1 项 Windows Bash 平台跳过），共享配置 11 个消费端及中文文案 776 个文件通过；首次实际空库入口在“停止态容器创建与核验”阶段退出 1，随后再次运行在“固定宿主预检”阶段退出 1。首次失败发生在启动入口之前，第二次失败可能与首次保留资源有关，尚无现场目录证据，不能认定具体 Docker 失败原因或资源状态；禁止继续重试。

协作环境 Node v22.16.0，缺 Docker、pnpm、Vite+，GitHub Git 直连 DNS 失败；从实际远端候选 Blob 提取固定宿主函数及原夹具、执行新增资源测试 6 项及 Lab 编排测试 9 项，V8 适配 15/15，使用密码学摘要、随机数、深比较、计时及 Node 断言替身，未执行真实 CLI 子进程项；五份 MJS 去除 ESM 声明并替换 import.meta.url 后适配语法解析通过，非原生 Node、TypeScript 或 Vite+ 通过。正式宿主专项预计 126 项（原 118 + 新 8），配置、中文、文档及真实只读诊断待本机验证。不重新运行已失败的空库入口。

新增固定 Windows 本机只读入口 `pnpm run db:prisma8:gateway:lab:diagnose`，仅通过原 Runner 执行 info、ls、inspect，核对固定容器、网络、卷、创建标签、镜像摘要类别、启动策略及挂载的脱敏观察，复用原停止态快照断言，不恢复原登记或凭据、不生成可启动记录。输出 GATEWAY_TRUST_STOPPED_LAB_DIAGNOSTIC；CONTAINER_ABSENT 表示现场未找到目标容器，CREATE_RESULT_UNKNOWN 不是证明未发生创建；MISMATCH、READ_FAILED 或 METADATA_MATCH_ONLY 均不是原创建证据、数据库身份或准入，后者只表示本次观察目录符合当前比较条件。READ_FAILED 退出 1，其他观察结果退出 0，不表示空库成功。原创建失败只从本模块签发的对象映射 CREATE_PRECHECK、CREATE_COMMAND、CREATE_POSTCHECK；编排仅输出固定白名单，不传播外部错误文本。

原固定镜像、资源独占、双次核验、同进程记录、认证及生产/计划/数据库写入准入保持拒绝；不创建、启动、接管、删除资源，不执行 SQL 或 Prisma，不合并原 Draft PR #308。下一步只收集现有现场脱敏诊断，然后针对实际拒绝项修正；现场处置及下一次实际运行须独立授权。

#### 2026-12-12 · A9-07c3b2 实际停止态容器镜像身份诊断与兼容修复

维护者 Windows 同步 70b89d7 后执行固定 `pnpm run db:prisma8:gateway:lab:diagnose`，实际退出 0，返回 MISMATCH / CONTAINER_IDENTITY_OR_STATE。同名及项目容器各 1、网络及卷各 1；volumeReferencesMatch、creationLabelsMatch、neverStarted、bootstrapMatches、securityOptionsMatch、tmpfsMatches、dataMountMatches 均 true。本地 imageIdKind=TARGET_DESCRIPTOR，容器 .Image=INDEX_DIGEST，实际 ImageManifestDescriptor=TARGET_DESCRIPTOR，原直接比较结果 containerImageMatches=false。六项准入及资源创建/删除、数据库访问/写入均 false。此为实际现场只读观察，证明原直接摘要等式拒绝已创建且从未启动的目标容器；不证明其余完整停止态断言均通过，也不证明可接管、空卷内容或实际数据库。E-289 诊断入口实机有效，首次创建后核验的已知身份不兼容定位完成。

本轮 Node v22.16.0 独立原生探针 7/7（0 失败、0 跳过），仅对从候选提取的 matchesContainerImage 函数及固定摘要运行，函数源码 1166 字符、FNV-1a 7327151e 一致，不是完整仓库测试。实际四份候选 MJS 适配语法解析通过；提取固定宿主函数并使用原资源/宿主/双容器测试夹具，V8 适配 41/41（含新增 6 项），密码学、Node 断言、附着及子进程为替身。正式宿主专项预计 132 项（126 + 6），Windows 正式 Node、Vite+、中文、文档及实际诊断复验待执行。协作无 Docker、pnpm、Vite+，不宣称实际镜像全量验证或真实数据库通过。

最小兼容修复：在同一次固定容器 inspect 投影中读取 .ImageManifestDescriptor，沿用原本地 linux/amd64 平台及固定镜像摘要核验。传统 CONFIG_DIGEST 模式仍仅接受固定 config 摘要、无描述符；TARGET_DESCRIPTOR 模式仅允许容器 .Image 为固定 index 或固定平台 manifest，同时强制实际描述符 digest 等于锁定 AMD64 manifest，size 与本地已核验描述符一致且为正安全整数，mediaType 与本地一致且属于允许的 manifest 类型；若提供 platform，必须为 linux/amd64。仅索引、描述符缺失、错误摘要/大小/类型/架构、其他镜像引用均拒绝。原停止态、运行态、双容器数据库宿主核验及旧准备态宿主核验共享该判定；原始引用及描述符留在快照指纹内，单库启动前后保持一致，双容器交接原完整比较也拒绝该漂移。只读诊断新增 containerImageIdentityVerified，保留 containerImageMatches 表示原始值严格相等，固定 Index 表示下后者 false 并非单独拒绝原因；不再分两次读取容器描述符。不得以现场自报身份恢复原登记、凭据或签发启动准入。

现有专用容器、网络、数据卷均保留，不执行删除、停止、启动、创建、接管、SQL 或 Prisma；旧一次性进程登记不可恢复，不能直接启动现有容器。更新后先运行原固定只读诊断，检查 containerImageIdentityVerified=true 与完整快照是否返回 METADATA_MATCH_ONLY；如仍不匹配，保留现场继续定位。即使只读匹配，也须另行明确授权并设计固定资源精确处置及新一轮同进程 Lab，禁止自动清理或重试。原路线不变，所有业务/生产准入关闭，PR #308 保持 Draft。

#### 2026-12-12 · A9-07c3b2 镜像身份实际复验通过及处置候选

维护者 Windows 同步 42e0bfb8 后执行 `pnpm run db:prisma8:gateway:lab:diagnose`，退出码 0，实际返回 GATEWAY_TRUST_STOPPED_LAB_DIAGNOSTIC、METADATA_MATCH_ONLY、rejectedCheck=NONE、containerImageIdentityVerified=true、containerImageMatches=false、localImageKind=TARGET_DESCRIPTOR、containerImageKind=INDEX_DIGEST、containerManifestKind=TARGET_DESCRIPTOR。固定容器、网络、卷各 1，创建标签、独占卷引用、neverStarted、引导命令、安全选项、tmpfs 和数据挂载均匹配；访问、写入、资源变更、恢复记录、启动及生产准入均 false。E-290 镜像身份兼容问题的实际只读复验通过，不再重复镜像取证；这不是空卷内容、数据库启动、SCRAM、业务基准或生产安全验收。

最终候选两份 MJS 适配语法解析通过；提取实际候选宿主函数和原资源夹具，V8 适配 21/21（新增处置 6 项），Node 密码学及断言为替身。覆盖缺少确认、全流程精确处置、已启动或身份漂移、逐项删除失败、外部引用、卷/网络身份及最终残留。另扩展原真实 CLI 子进程参数拒绝用例（本轮未运行），脚本和共享配置静态映射一致，默认宿主专项预计 138 项（原 132 + 6）。协作环境 Node v22.16.0，缺 Docker、pnpm、Vite+；未执行完整正式 Node、Vite+、中文、文档门禁或真实 Docker 处置。已获取 AI_MISTAKES 全文并核对相关历史约束，未逐段完整重读。

新增独立维护处置入口 `pnpm run db:prisma8:gateway:lab:cleanup --confirm-delete-disposable-stopped-lab`。维护者执行该命令须明确确认仅这三个专用资源可丢弃，特别是 adui-scada-gateway-trust-data 的内容无需保留；不得仅凭 neverStarted 或元数据推断数据卷为空。关闭其他可能操作这些资源的进程，确保 Docker 独占维护窗口。真实入口仍仅 Windows 本机 Docker Desktop、固定目标及唯一明确参数，独立于 ready 与空库入口。复用原诊断的完整停止态快照，私有保存本次观察对象、删除前再次核对，不恢复旧创建登记或凭据；依次使用非强制 container rm 完整 ID、volume rm 固定名称、network rm 完整 ID。每次删除后检查项目及创建标签、同名资源、独占卷引用、网络成员、剩余卷和网络身份；漂移、失败或结果未知立即停止并保留剩余资源，不重试、强制删除、prune、停止容器或自动启动新实验。最终要求原标签全部消失及原新建前预检通过，才返回 GATEWAY_TRUST_STOPPED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true，其余数据库及生产准入仍 false。Docker inspect 与删除不是原子操作，卷删除不可恢复；不抵御同宿主高权限操作者并发替换，不支持运行过、部分残留或不匹配资源的自动清理。

维护者同意继续原阶段；先集中执行 `pnpm run test:gateway:trust:host`、`pnpm run config:check`、`pnpm run messages:check`、`vp check`、`pnpm run docs:check`。全部通过并明确确认专用卷可删除后，仅执行上述独立处置一次，核对其退出 0 与删除/无残留字段；随后由维护者明确执行一次原 `pnpm run db:prisma8:gateway:lab:empty --confirm-create-start-empty-lab`，使用新的同进程创建记录与凭据，保留原有失败门禁及新实验现场。禁止直接恢复原容器、自动重试、运行十二表基准或连接正式库。PR #308 保持 Draft，原路线与依赖、锁文件不变；实际处置及空库验证尚未执行，不视为已授权合并。

#### 2026-12-12 · A9-07c3b2 Windows 宿主专项及格式后质量阻塞

维护者 Windows 在 53cb6dff 及格式提交 511b1e16 上两次完成宿主专项 138 项（137 通过、1 项 Windows Bash 平台跳过、0 失败），共享配置 11 个消费端通过。首次中文检查 776 个文件通过，随后 Vite+ 报 106 个文件格式问题；维护者执行 vp check --fix，740 个受检文件零错误、4 警告，并推送 106 文件格式提交 511b1e164a891b3d43944a98f66e82ce87951d75。再次验收在中文检查报告 8 处 JSDoc 缺少中文后中止，未执行 docs:check、专用资源删除或新空库实验。未将格式提交说明视为零警告或全部验收。

协作 Node v22.16.0 独立探针 4/4，通过固定候选提取的控制字符函数及 Docker 容量函数 FNV-1a 指纹核对（90e24e3e、bb02d739），使用实际 node:path、全部 65536 个 UTF-16 码元及 Windows/POSIX 路径语法，零失败。候选八份 MJS 移除 ESM 声明后的 V8 语法解析通过；按原中文检查规则在八份源码上复现原 8 处失败、修复后 0 处，原风险入口路径前置检查片段拒绝 33/33 控制字符且接受合法空格路径（路径替身，未执行扫描）。Git 直连 DNS 失败，协作无 pnpm、Vite+、Docker，未运行正式全仓质量链、SDK 原件测试或真实资源操作；已重新取得 AI_MISTAKES 全文并审阅相关复盘，未逐段完整重读。

最小修复：三份原生测试的 JSDoc 类型断言补充中文解释，避免格式器将双重断言分行后触发既有中文检查；删去未使用 expectedFailure，边界测试保留 close 参数并按既有约定命名为 _role。两个归档路径控制字符正则改为 E-242 已用的 charCodeAt 逐码元拒绝 0～31、127，原绝对路径、固定目录及文件名、扫描器命令和输出容量规则不变，不关闭 Lint 或调整中文检查。新增两项定向测试，穷举全部 33 个 ASCII 控制字符，分别验证容量降级及扫描器调用前拒绝；保留合法空格路径。

正式验收先执行 vp check --fix，再检查中文文案、Vite+ 零警告、共享配置及文档，定向验证两处路径守卫；保留既有 511b1e16 的宿主专项证据（本批未改变宿主编排、身份和认证逻辑，最终全量验收仍待实际执行）。通过后由维护者明确确认专用数据卷可丢弃，再执行已有 lab:cleanup 和一次 lab:empty；任何失败保留现场，不重试、不接管、不执行十二表初始化。PR #308 继续 Draft，不合并，不改变依赖、路线或生产准入。

#### 2026-12-12 · A9-07c3b2 真实空库及质量门禁本机验收

维护者 Windows 从 511b1e16 快进至 b9603c2cc9be214e33eb84a73f7fe591ea6084d6 后执行集中验收。vp check --fix 后 messages:check 776 个自有文件通过；vp check 929 个文件格式正确、740 个受检文件零警告/Lint/类型错误；config:check 11 个 TSConfig 消费端通过；两份路径安全及原生镜像风险专项 26/26，零失败、取消、跳过（95.4449ms），覆盖全部 33 个 ASCII 控制字符拒绝；docs:check 114 份 Markdown 通过，git diff --check 通过。git status --short 仍显示 scripts/gateway-trust-db-native-package-patch.cases.mjs 有本机修改，未提供差异原文或格式提交；以上质量证据绑定格式化后的实际工作区，不冒称远端 HEAD 逐字节一致或该测试文件已执行完整边界专项。既有宿主专项 137 通过、1 平台跳过、0 失败不重复计数；E-291 的中文与 Lint 阻塞在本机工作区关闭。

维护者输入 DELETE-LAB 后实际执行原固定停止态专用资源处置，返回 GATEWAY_TRUST_STOPPED_LAB_REMOVED：resourcesAbsent、containerRemoved、volumeRemoved、networkRemoved、resourcesRemoved 均为 true，databaseAccessed、databaseWritten、resourcesCreated 及全部准入为 false。随后一次独立 lab:empty 实际退出 0，返回 GATEWAY_TRUST_EMPTY_LAB_VERIFIED：resourcesCreated、resourcesRetained、clusterInitialized、databaseWritten、databaseAccessed、ownerScramVerified、initialClusterCatalogChecked、hbaFileChecked、initialSchemasChecked、initialPublicAclChecked、initialLocaleChecked、transactionRolledBack、transportClosed、localAttachmentClosed、hostSecretLeaseReleased 均为 true，checkedEmptyCategories=23。databaseWritten=true 指本次专用 PostgreSQL 集群引导而非业务写入；businessSchemaWritten=false。remoteRuntimeAfterDetachVerified、reusableSession、inspectorAuthenticated、databaseBackendsReclaimed、baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。HBA 文件核验不是完整生效策略证明，本地关闭及秘密释放不是远端进程、数据库后端或资源回收证明。按实际证据完成有限真实空库验收，不宣告 A9-07c3b2 整体通过。

源码核对：runGatewayTrustEmptyLab 在返回报告前独立关闭本地附着和释放秘密租约；registerGatewayTrustDbInitial 与 verifyRegisteredGatewayTrustDbInitial 使用本进程 WeakMap/WeakSet 绑定原 Runner 和运行态登记，refreshGatewayTrustDbInitial 仅支持仍有效的原单数据库容器阶段。上次报告、集群标识、容器 ID 或指纹均不是新进程连接凭据，不可重新登记、接管或恢复已关闭的租约。当前返回 resourcesRetained=true 且未核验脱离附着后的远端运行态，保留新现场，不推断其运行或停止状态；既有 lab:cleanup 仅允许精确核验从未启动的停止态现场，不得用于本次已初始化集群，不重复执行 lab:empty、自动停止/删除、重置口令或扩大 HBA。

下一阶段的原生只读会话、预览、业务基准和完整权限验证尚未执行，具体验收顺序与独立许可见 ADR-0080 §11.8.87。本轮只记录维护者日志、核对实际远端实现并锁定下一研发边界；重新取得错误复盘全文并筛查相关条目，未逐段完整重读，按 AGENTS.md 未修改代码、测试、配置、依赖或锁文件。协作未执行新的正式质量链、Docker 或 SQL，不声称本次文档提交已通过本机检查。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-12 · A9-07c3b2 保留现场独立只读诊断

协作环境以远端候选精确宿主核心、引导常量、资源夹具及新增测试原文进行 V8 适配执行，新增 5/5 通过；覆盖两类镜像存储及三态、空现场/部分残留/同名工具/项目额外资源、异常容器状态、外部卷引用、网络成员及权限挂载漂移、两次观察变化和读取失败，并验证旧处置拒绝已启动现场。使用深等、摘要、随机字节、断言、Docker 等替身，不是 Node 原生完整测试。静态核对注册快照调用、CLI 分支、JSON 脚本及共享配置断言；旧 CLI 非法参数测试扩充但未实际运行。新增后完整宿主专项预计 143 项，原平台跳过项保留。已逐段通读当前 AI_MISTAKES 全文 2524 行。协作无 pnpm、Vite+、Docker，完整 Node/Vite+/中文/共享配置/文档门禁及真实诊断待维护者本机执行。上轮本机未提交格式差异保持不动。

新增 `pnpm run db:prisma8:gateway:lab:diagnose-retained`，仅允许 Windows 本机 Docker Desktop 已有受限 Runner 的 info、list、inspect 读取，精确命令行参数，不纳入 ready 自动执行。复用原固定项目、创建标签、资源独占、实际 AMD64 镜像身份、引导命令、权限、网络及数据卷核验；内部快照明确区分 created、running、exited，运行/退出均要求可解析且非零的启动时间，退出态要求网络无活动成员。双次复核、拒绝同名工具及外部引用。原停止态处置仍要求从未启动，新诊断不向处置提供私有快照。

报告 `GATEWAY_TRUST_RETAINED_LAB_DIAGNOSTIC` 区分 METADATA_MATCH_ONLY、RESOURCES_ABSENT、MISMATCH、READ_FAILED；容器状态为 CREATED、RUNNING、EXITED、OTHER 或 UNKNOWN，仅是元数据观察，漂移时不证明当前状态。读取失败退出 1，其余结构化诊断退出 0，不得将退出 0 或 METADATA_MATCH_ONLY 当作退役、集群身份或连接许可。完整无残留需要固定名称及项目标签重复核对；部分残留、未知状态、隔离漂移或读取失败保留现场。报告不输出口令、宿主路径、原始容器/网络 ID 或未知外部错误原文；不恢复旧登记、秘密租约或会话，retirementAdmitted、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、数据库访问/写入、资源创建/删除及既有全部准入字段保持 false。

通过本机质量链后，仅执行一次新只读入口并回传脱敏 JSON；仍不执行原 lab:cleanup、lab:empty，不停止、删除、接管或重启现有资源，不读数据库秘密或执行 SQL。取得实际状态证据后再设计并单独授权已使用专用现场精确退役及新同进程双容器编排；原阶段、依赖/锁文件、镜像固定身份、十二表基准及所有生产/计划/写入门禁不变，原 PR #308 保持 Draft。

#### 2026-12-12 · A9-07c3b2 保留现场只读诊断验收及独立停止候选

维护者 Windows 从 b9603c2c 快进至 afe92f85 后执行正式增量验收：宿主专项 143 项，142 通过、1 个既有 Windows Bash 平台跳过、零失败/取消/todo（15856.4948ms），新增保留现场诊断五项通过；中文文案 776 文件、Vite+ 929 格式文件及 740 受检文件零警告/Lint/类型错误、共享配置 11 个消费端、114 份 Markdown、Git 差异检查通过。实际独立只读诊断返回 GATEWAY_TRUST_RETAINED_LAB_DIAGNOSTIC、containerState=RUNNING、METADATA_MATCH_ONLY、rejectedCheck=NONE、containerImageIdentityVerified=true、neverStarted=false、容器/网络/卷各一且创建标签、独占引用、固定引导、安全选项及挂载匹配，退出码 0；原始容器引用与本地 Id 不等是已确认的固定索引/平台描述符合法形态。所有认证、集群身份、后端回收、会话复用、退役及实际操作准入仍 false。随后维护者提交并推送 a1e796e9ed8296186b7cf051ad19f33fc9598ba9；远端三文件 diff 仅排版，包含此前未提交的原生包补丁测试格式差异。不将该日志扩展为完整 boundary 套件或数据库后端实测。

本轮协作 Linux Node.js 22.16.0 实际从候选恢复独立停止核心 7900 UTF-8 字节（FNV-1a 1b322208，与远端提取一致），执行 node --check 及真实 Node 原生探针 8/8（111.960374ms，零失败、取消、跳过），使用 Node crypto、assert/strict、util 和受限宿主替身，验证稳定 SHA-256 与 PID 变化、拒绝非法参数/旧摘要、单次 SIGINT 与等待、非预期信号输出/等待结果、后置进程/资源漂移及生命周期复验。实际远端候选宿主和资源夹具原文的 V8 适配回归 13/13（原保留诊断 5 项+新增停止 8 项），摘要、随机字节、Node 断言和 Docker 使用适配替身，不是完整 Node ESM 执行。四份 MJS 适配语法解析通过：首次解析遇原有 import.meta 非模块语法限制，替换适配器中的 import.meta 后通过，未修改仓库 ESM；不计正式语法验收。JSON 解析、两个脚本及共享配置精确断言核对通过，原 ready 和宿主测试入口逐字不变，真实入口不进入默认链。当前错误复盘全文重新获取（2524 行，同上一轮版本），结合前轮全文与相关 E-222/E-224/E-241/E-289/E-290/E-291 核对，未逐段重新通读；协作缺固定 pnpm/Vite+、Docker 且 GitHub Git 直连 DNS 失败，未执行正式全仓 Node/TS/Vite+/中文/文档质量链、真实只读计划、停止或数据库操作。宿主正式增量预计 151 项（143+8），保留 1 项平台跳过，须以维护者实际日志为准。

新增 `pnpm run db:prisma8:gateway:lab:stop:plan` 只读核对固定 RUNNING 现场。私有元数据快照在既有独占资源、固定镜像、命令、隔离、挂载门禁上，追加同次容器 Id、状态、实际正 PID、启动时间、未结束时间、退出码、OOM 和错误为空等固定字段的独立两次复核；禁止同名工具或漂移。SHA-256 stopFingerprint 绑定用途版本、完整快照及当前进程代次，仅供维护者确认目标，不是数据库身份或操作授权。公开原诊断不返回私有快照，既有仅从未启动的 lab:cleanup 限制不变。独立停止入口 `pnpm run db:prisma8:gateway:lab:stop` 仅接受精确 `--confirm-stop-retained-lab` 及本次实际摘要；未获明确实际停止许可不执行，不能根据上次报告或摘要恢复登记。

停止编排再次读取并核对摘要后，仅对核验的完整容器 Id 发送一次 `docker container kill --signal SIGINT`，按 Docker 官方 CLI 的显式信号语义和 PostgreSQL 19 的 Fast Shutdown 语义设计（https://docs.docker.com/reference/cli/docker/container/kill/ ，https://www.postgresql.org/docs/19/server-shutdown.html）；可能中断活跃事务、写入内部持久化状态。仅一次 `docker container wait`（https://docs.docker.com/reference/cli/docker/container/wait/），沿用 30 秒单命令预算，要求返回唯一零退出码，再独立双次复核 EXITED、PID=0、退出码 0、非 OOM、无状态错误、同一启动代次、合法结束时间，固定镜像/容器/卷/网络身份与数据挂载不变，仅允许已复核的运行状态和网络端点、非持久挂载表示变化。资源全部保留；不执行 Docker 默认 SIGKILL 或超时升级、不发第二个信号、不执行 SQL、读取口令或删除资源。任何失败脱敏、非零退出、保留现场并停止编排；跨进程的人工重复调用和外部并发操作不由指纹原子阻断，必须独占本机 Docker 且失败后禁止重跑停止命令，改用只读诊断。成功仅证明同次容器退出元数据，不独立证明 PID1 的实际二进制、PostgreSQL 内部事务回收/磁盘内容、集群身份或清洁检查点；databaseWritten=false 指本入口未执行 SQL 写入，postgresMayFlushData=true 明确保留可能的数据库关闭内部写入。退役删除、原生工具双容器、业务初始化及计划/数据库写入/生产准入保持关闭。

维护者下一步仅执行定向质量验收和新只读停止计划，回传脱敏 JSON（不回传容器原始标识或秘密）。当前继续保留运行现场，不执行 stop、旧 cleanup、lab:empty 或任何删除/启动、SQL 操作；取得实际 stopFingerprint 后，停止本次专用运行 Lab 仍需独立明确许可。后续在实际同次零退出及资源保留证据基础上另行设计并明确授权已初始化专用卷精确退役；不得自动清理、重启、创建新库或改变原路线、依赖、锁文件及所有准入门禁。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-12 · A9-07c3b2 独立停止计划实际验收及单次停止边界

维护者 Windows 从 a1e796e9 快进至 d6dbcac67e0f43cbcc71807ea5a6f0d234cc9527 后先格式化，再完成中文文案 776 文件、Vite+ 929 格式文件及 740 受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、正式宿主专项 151 项（150 通过、1 个既有 Windows Bash 平台跳过、零失败/取消/todo，15897.2012ms）、114 份 Markdown 及 Git 差异检查。新增停止编排八项均实际通过。维护者随后提交并推送 ceeb2950a9ed526ef7d82f5601647a463a2c6af7；已核对远端两份 MJS 差异，仅 CLI 布尔表达式与测试调用排版调整（10 行新增、2 行删除），未发现逻辑或断言改变。上述证据对应格式化后的实际工作区，不冒称最终提交后再次运行完整质量链或关闭全部数据库专项。

真实 `pnpm run db:prisma8:gateway:lab:stop:plan` 返回 GATEWAY_TRUST_RETAINED_STOP_PLAN、containerState=RUNNING、diagnosticOnly=true、resourcesRetained=true，退出码 0。固定 TARGET_DESCRIPTOR 平台描述符 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、3251 字节、OCI Manifest 媒体类型与原身份一致；stopFingerprint 为本次实际生成的合法 64 位小写十六进制 SHA-256，完整值保留于维护者原始日志，不写入仓库。stopAdmitted、retirementAdmitted、containerStopped、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、数据库访问/写入、资源创建/删除及既有全部准入均 false。只读停止计划验收关闭，不代表实际停止、远端数据库后端回收、完整退役或业务准入通过。

维护者在提供上述实际验收日志和停止计划后回复“同意，继续”；本轮将其限定为继续当前专用 Lab 的单次受控停止，不扩展为数据卷删除、其他容器操作、新建或业务初始化授权。由维护者在本机独占 Docker 环境，核对专用实验允许中断后，以原计划摘要和固定 `--confirm-stop-retained-lab` 参数执行既有 `pnpm run db:prisma8:gateway:lab:stop` 一次。不得使用自动生成的新摘要替换原确认目标；若当前快照与原摘要不符、发送信号结果未知、等待非零/超时或退出后复核失败，保留现场，不重试停止、不升级信号、不清理，仅独立只读诊断并回传结果。成功需实际返回 GATEWAY_TRUST_RETAINED_LAB_STOPPED、EXITED、containerExitCode=0、containerStopped=true、fastShutdownSignalSent=true、exitMetadataVerified=true、resourcesRetained=true、resourcesRemoved=false、postgresMayFlushData=true，所有退役及既有数据库/生产准入仍 false。仍不证明 PostgreSQL 内部事务回收或清洁检查点。当前不执行旧 lab:cleanup 或 lab:empty；取得实际退出证据后另行设计并明确授权已初始化专用资源精确退役，再按原顺序推进同进程双容器和原生基准。

本批仅同步维护者实测证据、审查远端格式提交及现有停止入口，未修改代码、测试、配置、依赖或锁文件，不重复正式测试、镜像取证或实际空库实验；协作环境未连接维护者本机 Docker、未发送任何停止信号、未访问数据库、未创建或删除资源。新增文档尚待静态文档检查。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-12 · A9-07c3b2 受控停止实机验收及已初始化现场精确退役候选

维护者 Windows 从 ceeb2950 快进至 e3441f4807385d214e790b8289387c04b8de6ae1，114 份 Markdown 静态检查通过；以此前真实计划原摘要执行一次固定 stop 入口，实际退出码 0，返回 GATEWAY_TRUST_RETAINED_LAB_STOPPED、containerState=EXITED、containerStopped=true、containerExitCode=0、fastShutdownSignalSent=true、exitMetadataVerified=true、resourcesRetained=true、postgresMayFlushData=true。固定平台描述符仍为原 TARGET_DESCRIPTOR、3251 字节。resourcesRemoved、databaseAccessed、databaseWritten、resourcesCreated、retirementAdmitted、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。关闭本次实际受控停止专项，不据此宣告 PostgreSQL 内部事务、清洁检查点、集群身份或磁盘内容验收通过；停止可能刷新数据。保留原 151 项正式宿主（150 通过、1 平台跳过、0 失败）和零警告质量证据，不重复停止或空库实验。

协作对远端候选原文、原资源/停止/旧清理夹具和新增用例进行 V8 适配执行，27/27（新增退役 8、保留诊断 5、停止 8、旧清理 6），使用摘要/随机字节/深等/Node 断言及 Docker 替身，不是完整 Node ESM 或真实 Docker；覆盖两种镜像存储、稳定摘要与结束代次、错误确认和旧停止摘要、异常退出/状态/卷、唯一删除顺序、删除失败或结果未知、外部引用、同名工具、网络漂移及最终残留。四份候选 MJS 移除模块声明并替换 import.meta 后适配语法解析通过；package JSON 解析及两条共享配置断言核对通过，原 ready、宿主专项脚本和旧处置函数逐字不变。实际协作 Node v22.16.0 可用但 GitHub Git 直连 DNS 失败，无固定 pnpm、Vite+ 和 Docker；本轮未运行完整原生 Node、Vite+/中文/共享配置/文档质量链或任何真实退役操作。AI_MISTAKES 重新读取全文 2526 行、358746 字符，按全部 285 段程序筛查并定向复核资源回收/漂移相关案例及 JSDoc、共享脚本约束；未人工逐行完整通读，不宣称完成该层级的复核。正式宿主预计 159 项（151+8），保留 1 项平台跳过，以维护者实际日志为准。

新增独立 `pnpm run db:prisma8:gateway:lab:retire:plan`，只读取现有专用 EXITED 零退出现场。复用 readRetainedRetirementSnapshot 的完整固定镜像、容器、独占网络/卷、创建标签、权限/命令/挂载、同次启动及结束时间、PID=0、非 OOM、无状态错误及双次复核；拒绝 CREATED、RUNNING、其他状态、外部引用、未知或漂移现场。新 retirementFingerprint 使用独立 GATEWAY_TRUST_RETAINED_RETIREMENT_V1 用途及完整当前退出快照 SHA-256，不接受此前 stopFingerprint，报告不返回原始 ID、路径或口令。该摘要绑定本次重新观察的现场而不是历史停止报告的签名证明；dataVolumeDeletionRequired=true、dataVolumeContentVerified=false、retirementAdmitted=false，不证明卷内无数据或可自动删除。

独立 `pnpm run db:prisma8:gateway:lab:retire` 只接受精确 `--confirm-delete-disposable-retained-lab` 加实际退役摘要。重新核验完整退出现场和摘要后，固定顺序单次删除完整容器 ID、专用卷名、完整网络 ID；不使用 force、prune、compose down、自动重试或其他容器/镜像操作。每次删除后复用原 reserveSnapshot 的项目和创建标签名册、卷引用、固定镜像和网络隔离核验，确认剩余卷身份、空活动网络成员、网络身份及同名原生工具不存在后才继续。最后执行宿主只读预检、原镜像身份、同名工具、原创建标签及固定资源名册复核；仅全部满足才报告 GATEWAY_TRUST_RETAINED_LAB_REMOVED、retirementCompleted=true、resourcesAbsent=true、resourcesRemoved=true、三项删除与 imageRetained=true。失败只报告固定阶段，保留剩余现场，禁止重新发出删除命令；不恢复旧会话、读取卷内容、SQL、创建或启动资源。Docker 卷按名称删除，重复读取不是原子锁或安全擦除证明，必须独占本机 Docker，确认已初始化专用数据卷永久删除且无需备份；跨进程竞争或外部管理员行为不由摘要防止。原从未启动的 lab:cleanup 函数逐字保持，退役及计划不纳入 ready；所有数据库、启动、业务写入和生产准入继续拒绝。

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

维护者 Windows 实际核验两份固定 pnpm 12.23.0 归档 SHA-512 通过，执行既有固定构建入口，原始报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 返回 `GATEWAY_TRUST_NATIVE_TOOL_BUILD_RECEIPT_RECORDED`、localBuildReceiptMatched=true、contextReclaimed=true、candidateImageRetained=true、containersCreated=false。镜像标识类别 TARGET_DESCRIPTOR，reportedConfigDigest=null，构建回执本身 buildMetadataBound=false；不得误认该回执已完成身份或内容审核。保留证据目录 `.artifacts/gateway-trust-native-tool/build-evidence-Y8QBgF`，以下为维护者日志记录的四份证据，未将本机原件复制进 Git：

| 原件                | 字节 | SHA-256                                                            |
| ------------------- | ---: | ------------------------------------------------------------------ |
| metadata.json       | 2885 | `4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60` |
| inspect.json        | 1872 | `74450c3dd4f8a8764473b6faeff4f895f69703d1e55ccdbbad8385d685bc7a4a` |
| iid.txt             |   71 | `49025fc0268370416af46e16d52f91d3919bb5c9866ef3461347a64206923781` |
| input-evidence.json | 4462 | `ddc7b510aa24dcff7fbeb9b14b727595e46f6c7a1d62ae0a53354fd2ba4cd159` |

随后维护者将上述独立原始报告输入 `pnpm run db:prisma8:gateway:lab:dual:identity --confirm-review-gateway-trust-dual-identity`，实际返回 version=1、`GATEWAY_TRUST_DUAL_IDENTITY_PREFLIGHT_PASS`，退出码 0。实际摘要如下：

| 身份                               | 摘要                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------- |
| nativeImageId / nativeTargetDigest | `sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e` |
| nativeManifestDigest               | `sha256:e9947f0a7b20efad7b43c0f4434aa8b067f393f26685247b84eadc811182139e` |
| nativeConfigDigest                 | `sha256:d68d5886e2ad2cd9ed76fd3441b4748c987a0c5d4de168388473ed55d1398498` |
| buildMetadataDigest                | `sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60` |

buildMetadataBound、retainedEvidenceRechecked、localImageIdentityBound、archiveReclaimed、resourcesAbsent 均为 true；layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、resourcesCreated、resourcesRemoved、databaseAccessed、databaseWritten、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。构建与身份预检专项按此实机日志关闭；不是完整供应链审计、风险接受、资源创建/启动许可或 c3b2 总验收。协作端未直接访问维护者 Docker、未取得四份原件或独立重算摘要；命令执行时的 Git HEAD 未单独提供，远端当前 c0b0a2f4 只代表文档父提交，不将其冒称为实机构建源码提交。

独立操作审批范围及拒绝边界见 [ADR-0080 第 11.8.96 节](adr/0080-gateway-trust-postgresql-transaction.md)。真实双容器创建、数据库引导、工具握手、原生 SCRAM、十二表及实际业务事务均未执行。

本次仅提交实机证据和下一阶段操作审批设计，不改变业务代码、测试、依赖、锁、Schema、默认 ready 或任何真实门禁。未执行新增文档质量链、真实 Docker 或数据库操作；未逐段重新通读 AI_MISTAKES 全文，故不开始修改代码。已有 199/200 正式质量结果（1 既有平台跳过、0 失败）保持，不要求重复构建、身份专项或已关闭单库实验。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 双容器独立审批及有限实机入口候选

维护者在 §11.8.96 实际镜像身份预检通过后明确同意三项有限非生产操作的范围：创建本次专用独占网络、数据卷和两个固定容器；启动固定 PG19 并执行专用实验空库引导；启动固定 Node 工具探针并核验握手、隔离快照和退出。此为实现及有限实验范围授权，不包含业务十二表初始化、业务 DDL/DML、原生实际数据库连接、检查角色授权、生产部署或风险普遍接受。每次实际入口仍须维护者显式在 Windows 本机独占 Docker Desktop 执行三项确认，不把本段文档或聊天记录当作可重放凭据。

协作 Linux Node.js 22.16.0 新增独立审批 9/9（285.467611ms、0 失败/取消/跳过），覆盖三项固定参数、五个摘要字段与拒绝标志、顺序、重放、复制、错误端口/创建代次、停止态及交接证据、失效和四种真实 CLI 子进程非法确认。三份新 MJS node --check、两个独立审批 MJS TypeScript 5.8.3 strict checkJs（使用已安装 ts-node 的 Node 声明目录）通过；实际本地 Git Blob 分别 cf164ffe54c136d7c64afd50ba0542d7bf450305、11f6b5d9be16670ba3762ccfd792194c825952e9、3a653a93a495d372517691f79436848d613638ae 与远端候选一致。真实 Linux 完整三确认 CLI 也在导入宿主模块前退出 1；未运行 Windows 正向入口。

从候选 Git Blob 提取原同进程编排及新增宿主接线、三道真实门禁和私有登记函数，用固定合成端口执行 V8 适配 5/5（正向顺序、默认拒绝、复制 Runner、复制交接、漂移）；无真实 Docker、凭据或数据库。四份变更 MJS 移除 ESM 声明、替换 import.meta 的 V8 语法解析通过，不是完整 Node/TS/Vite+ 检查。package JSON 与共享配置精确测试入口及实际入口排除 ready 静态核对通过。新增既有宿主两项拒绝回归尚未在真实 Node 完整仓库执行；正式宿主预计 180 项（169+9+2，保留 1 个既有 Windows Bash 跳过）。AI_MISTAKES 重新取得全文 2540 行、360024 字符并程序扫描全部条目、复核相关 E-015/016、E-169、E-263/265、E-288～293 等，不冒称逐段人工通读。协作缺 Docker、pnpm、vp，Git 直接连接 DNS 失败，未完成正式 Windows/Vite+、中文、共享配置、文档或实际双容器运行；没有新增依赖、锁、Schema、原生工具构建定义变化。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

质量验收先格式化再执行 `pnpm run messages:check`、`vp check`（必须零警告错误）、`pnpm run config:check`、`pnpm run test:gateway:trust:host`、`pnpm run docs:check`、`git diff --check`；不重复此前真实构建、身份独立验收或归档/导出 31 项。正式质量通过后，使用已保留原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 的原始标准输入运行固定命令：

```powershell
Get-Content -Raw -LiteralPath ".artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json" |
    pnpm run db:prisma8:gateway:lab:dual:probe --confirm-create-gateway-trust-dual-resources --confirm-bootstrap-gateway-trust-dual-database --confirm-start-gateway-trust-dual-probe
```

本次不要求重新构建、重选报告、自动重试、清理现场或操作其他容器；取得实际 JSON、退出码后再核验远端资源状态与独立处置方案。

实际双容器资源创建、引导、握手和退出尚未执行；证据边界见 [ADR-0080 第 11.8.97 节](adr/0080-gateway-trust-postgresql-transaction.md)。

#### 2026-12-14 · A9-07c3b2 独立审批正式质量通过与双容器引导实机阻塞

维护者 Windows PowerShell 7.6.11 从 f5497a19 快进至 72ce4726，先执行 vp check --fix（746 个受检文件零警告/Lint/类型错误），随后中文文案 782 文件、Vite+ 935 个格式文件及 746 个受检文件零警告错误、共享配置 11 个 TSConfig 消费端、正式宿主 180 项（179 通过、1 个既有 Windows Bash 平台跳过、0 失败/取消/todo，15901.2378ms）、Markdown 114 份及 Git 差异检查通过，增量质量链退出 0；新增独立审批 9 项与既有宿主拒绝 2 项全部通过。维护者推送 cad7d21424ea15e85028040936e3c50aafc64566，远端比较为 72ce4726 的直接后续提交，6 份文件、160 行新增/65 行删除，逐文件核对两份文档表格与四份 MJS 仅排版，未发现执行逻辑或断言变化。正式质量证据对应格式化工作区，未声称格式提交后重复执行整组。

随后维护者使用既有原构建报告 build-report-b2813a6a71b94d908f8fe92de7e31e72.json 与三个固定确认实际执行 db:prisma8:gateway:lab:dual:probe，首次运行返回“可信采集双容器实验失败：可信采集双容器候选失败：数据库引导与交接；保留远端现场，禁止重试或自动删除”，退出码 1。按当前编排源码阶段顺序，前置身份复验、空资源检查、独立审批、凭据租约、网络/卷、数据库停止态创建、工具停止态创建及来源核验已进入后续阶段；但这是依据失败阶段的程序路径判断，未独立获取当前 Docker 目录、实际数据库启动或退出状态，不能宣称集群初始化、运行隔离或工具退出已通过。外层只保留固定“数据库引导与交接”，而 startGatewayTrustDbDualDatabase 内部还有启动前停止态复核、独立数据库审批、引导及凭据/附着、交接态双次快照、原运行审批绑定与回收等拒绝路径；本次无法由日志区分。属于 E-289 已有诊断粒度问题的同类风险；暂不编造真实故障根因或已修复的新错误记录。

下一步先通过现有 createLocalDockerRunner 的固定本机端口，仅执行本次专用项目容器、网络、卷的 ls/inspect 投影；收集两座容器是否存在、状态、启动及退出时间、PID、退出码、OOM、错误字段是否为空、同次创建标签是否一致、工具网络模式与原数据库完整 ID 是否匹配、网络成员及卷引用名册。不读取 Config.Env、日志、原始 State.Error、口令、数据库或业务数据；不使用原单库诊断/停止/退役入口接管双容器现场，不重新生成授权或恢复原进程登记。根据真实现场再定位失败发生在启动之前、启动期间或交接后复核，后续如需增加阶段分类必须独立测试固定脱敏与伪造异常拒绝；若需重新运行或处置远端资源必须另行审批，不自动重试、停止、删除、拉取、重建或执行 SQL。

本批仅记录维护者实机证据、核对远端格式差异及现有失败路径；未修改代码、测试、配置、依赖、锁、Schema 或门禁，未执行新增文档质量检查，也未连接维护者 Docker。原 180 项质量链通过（179 通过、1 跳过），不要求重复执行或重新构建镜像；真实双容器引导专项未通过，原生认证、业务十二表、业务 SQL、生产/计划/数据库写入准入保持未验收及关闭。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 双容器保留现场观察与未发布端口兼容候选

维护者 Windows 固定本机只读观察返回 GATEWAY_TRUST_DUAL_RETAINED_OBSERVATION、退出 0；项目容器 2、固定数据库和工具各 1、固定网络及数据卷存在、卷引用 1、工具网络模式匹配。数据库完整 ID 52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286，运行态 PID 12449，StartedAt=2026-12-13T23:52:51.472839974Z（北京时间 2026-12-14 07:52:51），FinishedAt 为零值；工具完整 ID 6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c，created、PID 0、起止时间均零值，从未启动；两座均 OOMKilled=false、Error 为空，工具 NetworkMode 为 container: 加数据库完整 ID。数据库运行态 ExitCode=0 不代表已经正常退出。诊断自身 resourcesCreated/Removed、databaseAccessed/Written、productionAdmitted 全 false，不代表此前实际实验未创建或写入专用集群。已确认固定资源及数据库容器实际启动，工具未启动；未获得进程名称、原引导帧、当次停止态快照、当前端口投影或数据库认证，不宣告实际引导或交接通过。

源码核对发现 E-294：原 registeredSnapshot 允许未发布端口空映射，而 reviewGatewayTrustDualDatabaseTransition 的 stableSnapshot 仍直接比较 container.ports；Moby 上游 daemon/container_operations.go 在端点加入时更新 NetworkSettings.Ports，daemon/network.go getEndpointPortMapInfo 为已声明而未绑定宿主端口记录 nil（核对 master 文件 Blob efa72c13f57d604a53f89a1a6259e68b6496a3d6；上游源码不等于本机确切版本证据）。旧实现对 {} 到 {"5432/tcp":null} 的合法未发布形态在实际 Node 独立探针中明确拒绝；该代码缺陷已复现，但当前现场未提供实际 Ports、原停止态快照或精确失败子阶段，不能认定它是本次真实引导失败的唯一或已证实根因。另确认外层 executeGatewayTrustDualLabCandidate 吞掉 startGatewayTrustDbDualDatabase 固定子阶段，属于 E-289 诊断粒度同类复发。

协作 Node v22.16.0 实际恢复候选 runtime 文件并校验 Git Blob 79f7d4cf8ed96dab2d5a7fa69fe1901f3ef8f47a；由候选逆向恢复原文件并重算原 Blob 92c50394466b2b65b41c7f6a95a852724cfa4f28 一致。真实 Node 独立探针 4/4（84.571156ms、0 失败/跳过）：旧拒绝及新兼容、九种无发布组合、七种非法端口形态、宿主绑定及其他身份负例；候选 runtime 的 node --check 与 TypeScript 5.8.3 strict checkJs 使用既有 Node 声明通过。完整候选 runtime cases 本地压缩传输一次出现无效距离，未写入错误文件，不冒称正式 Node 12/12；E-171/E-272 同类验证边界保留。基于最终候选 Git Blob 的 V8 适配完整 runtime 12/12、lab 10/10（合计 22/22，Node 断言/深比较/克隆采用局部替身）；提取实际宿主函数与固定合成端口，九类子阶段含独立租约失败、回收失败及成功路径 12/12，拒绝复制异常；宿主与资源测试文件适配语法解析通过，不等于真实完整宿主 ESM、TS、Vite+ 或 Docker 验收。新增正式测试 5 项（运行态 3、编排 2），既有宿主一项增加真实分类对象及伪造异常断言；预计正式宿主 185 项（旧 180+5，保留 1 个既有平台跳过）。本轮重新取得 AI_MISTAKES 全文 2540 行、360024 字符，筛查相关 E-169、E-171、E-272、E-288～293，未逐段人工通读。Git 直连 DNS 失败，协作无 Docker/pnpm/vp，未执行完整正式 Vite+、中文、共享配置、文档、实际实验或真实现场读取。

下一步只读收集当次数据库完整 ID 的当前 NetworkSettings.Ports、HostConfig.PortBindings、Config.ExposedPorts、PublishAllPorts，并以 Docker top 的 pid/comm 投影观察原 PID 当前是否已为 postgres，核对当前两座容器的创建标签和固定网络名册；不打印环境、命令参数、日志、口令或业务数据，不执行 docker exec/SQL。即使当前为固定未发布映射及 postgres，也不能恢复已丢失的启动前快照/原附着/秘密租约或追认本次成功。当前专用资源保留；若需再次实际运行，先由维护者独立批准双容器停止及专用数据卷可丢弃，评审精确退役，不调用旧单库处置入口、不自动清理或重试。继续原 PR #308 Draft，Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 PostgreSQL 主进程与未发布端口实机证据、双容器退役评审

维护者 Windows 第二次固定只读观察返回 GATEWAY_TRUST_DUAL_HANDOFF_OBSERVATION，退出码 0。数据库 running、PID 12449，Docker top 的 pid/comm 投影确认同一 PID 主进程为 postgres；NetworkSettings.Ports={"5432/tcp":null}，HostConfig.PortBindings={}，Config.ExposedPorts={"5432/tcp":{}}，PublishAllPorts=false。原生工具仍为 created、Ports={}、PortBindings={}；同次创建标签及工具共享数据库网络模式配置匹配。本次观察 databaseAccessed、databaseWritten、resourcesModified、productionAdmitted 均 false。结合 §11.8.98～99 的真实失败和首次只读报告，确认 PostgreSQL 主进程已切换、工具未启动、无宿主端口发布；固定引导源码表明到达引导末段，不等于原附着已收到交接帧、数据库就绪或认证成功。

当前本机运行态端口形态与 E-294 已复现的未发布映射一致，支持 5188a418 的限定兼容修正；原失败时的停止态原快照及具体子阶段未保存，仍不能认定唯一根因或关闭真实回归。原执行进程已经结束，不能从只读结果恢复原附着、秘密租约及私有审批登记；不再重复同类诊断，不启动保留工具或接管已初始化集群。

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

#### 2026-12-14 · A9-07c3b2 E-296 集中质量验收阻塞及独立观察脚本最小修复

维护者 Windows 在 `e9a4f891` 对应格式化工作区运行集中检查：Vite+ 自动格式化完成，754 个受检文件零错误、6 条顶层 Node 测试 Promise 警告；宿主 244 项（243 通过、1 项既有 Windows Bash 平台跳过、0 失败/取消），七项新增 OOM 回归全部通过，共享配置 11 个 TSConfig 消费端通过。中文检查发现 `e296-hostconfig-observe.cases.mjs` 一处及 `e296-hostconfig-observe.mjs` 三处原 JSDoc 未附中文说明，退出 1。最终 Vite+、文档及 Git 差异检查没有执行，不能宣告集中质量通过。

E-299 仅修正上述两个独立观察文件：六个顶层测试沿用 `void test`，四处原类型注释同行补中文，不改变测试体、断言、观察行为、OOM 启动期规范化或安全门禁。协作 Linux Node 22.16.0 实际从父提交恢复两个完整文件及原中文检查器，Blob 一致；隔离夹具原中文检查复现四处失败、修复后通过（两份目标源码和六个空配置占位），两份语法检查及独立原生六项测试全部通过，81.840116ms，零失败、取消或跳过。测试使用查询替身。正式 Windows Vite+、全仓中文、文档和 Git 差异复验尚待完成；已有宿主测试证据只对应维护者提供的工作区。未执行实际 Docker 观察、任何资源处置、数据库访问或写入；E-296 真实双容器与原生 SCRAM 未关闭，保留原 Draft 及现有现场。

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

源码审查：`gateway-trust-db-bootstrap.mjs`（Blob c3f9c2c945796e7f96f2ed5a8a815e08cbcd4baa）在数据库容器自身 64 KiB tmpfs 保留 owner/inspector 两份 0600、999:999 的 pgpass 文件，临时 init/maintenance 文件在交接前移除；当前存在性与权限尚未实测，检查角色尚未创建。`gateway-trust-db-host.mjs`（02ad09d2249c78da991457880036b8a590b260a6）原 verifyGatewayTrustDbDualDatabaseRunning 依赖同一 WeakMap、原附着和有效租约；本代成功后均不可重建。`gateway-trust-db-initial-session.mjs`（30161373755a2c1d5d47abe0e314687a1352d49d）原独立集群登记也依赖原运行态对象，不能接受自报 systemIdentifier。`gateway-trust-db-psql.mjs`（6c35d0d6cf7fa2da7c83937581bebe12de4837ef）已有固定容器内 postgres 用户、PGPASSFILE、PGREQUIREAUTH=scram-sha-256、回环及只读设置候选，仅可在新独立宿主门禁和操作授权后复用其固定参数/查询，不可把 psql 认证替代原生认证。

原 `gateway-trust-db-native-entry.mjs`（17d20ee4dfc3aedd84342740a84390dbfed1c7db）只接受 READY/FINISH/DONE 探针，不读口令或连接数据库；Dockerfile（1f7555204417fe5106e6dbeac287926241125057）仅复制该入口，默认 /bin/false。`gateway-trust-db-native-auth-transport.mjs`（4e6b89d328c675377db9b72f56b023bb846821d6）启动帧为合成 adui_scram_probe，`gateway-trust-db-native-control-handoff.mjs`（1b21bdd00b29f7bf7e578102fce4d11ba24ea466）仅合成 SELECT 1；不得直接绑定真实 socket 或改报告布尔值充当真实认证。`gateway-trust-db-native-session.mjs`（6dfa76d00e8bcaa3626728a595665a1c5e3b6027）已固定两次事务身份、PID/后端启动时间/事务时间、SYSTEM_USER、回环、服务设置及 ROLLBACK/驱动关闭候选，返回 clientScramRequired、nativeConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed 等仍 false。

已核对现有引导、租约、宿主、psql、固定探针与合成原生认证候选，不能恢复原运行态 WeakMap 或直接运行已退出工具。下一步按 ADR-0080 §11.8.134 开发保留成功代次的独立实际集群登记、一次性受控 owner 凭据内存交接（仅候选，须另行批准）、新认证专用工具身份及同一物理 SCRAM 连接门禁与独立后端回收证明；不改变原探针、镜像、资源或正式权限，不提前执行认证。

本轮仅补录真实观察和源码设计评审。错误复盘全文已重新取得并核对尾部相关记录，未逐段通读；按 AGENTS.md 不修改正式 MJS、依赖、镜像、配置、Schema、现有门禁或路线。重新读取远端源码并核对原文 Blob、观察围栏 FNV 与实测身份格式；未运行新的正式 Node 专项、Vite+、全仓文档检查、真实 Docker、数据库访问或资源操作。独立原生 SCRAM、45 项空库新增对象预览、业务十二表、完整目录 ACL、事务与生产准入继续未验收；本轮不是启动、密码读取、数据库访问、资源处置或合并授权。PR #308 保持 Draft、Assignee adui-dev。

### 2026-12-14 · A9-07c3b2 保留成功代次独立宿主登记候选

本批按 ADR-0080 §11.8.134 固定已取证成功代次 `69f7cf837d51a25cf627bbfa91a452eb`，新增 `scripts/gateway-trust-db-retained-auth-state.mjs` 及五项 Node 回归，并在 `gateway-trust-db-host.mjs` 接入独立 registerGatewayTrustRetainedAuthHost / consumeGatewayTrustRetainedAuthHost。旧运行记录、租约、探针、退役门禁和现有镜像、依赖不变。固定完整数据库、工具、网络 ID、卷创建时间、原标准输入报告 SHA-256 和两容器实际生命周期；复用已评审工具镜像原对象、原回执复验端口、选定平台镜像、引擎能力、registeredSnapshot、工具零退出审核、共享网络来源、PostgreSQL 主进程名和外部引用核验。只计算用途隔离 SHA-256，不输出完整目录、环境、路径、凭据或原始异常。此候选尚未装配真实 CLI 及原回执读取，未签发真实数据库访问、凭据使用或新资源操作许可。

登记与消费分别双次独立读取，指纹必须一致；同一运行端口仅允许尝试登记一次，WeakMap 仅绑定本实例原始冻结对象、原端口和读取器。复制、序列化、跨登记器、跨端口、已消费、漂移及异常拒绝；消费开始即废止原记录，失败不恢复。报告的 clusterIdentityVerified、databaseAuthenticated、databaseAccessed、databaseWritten、databaseBackendsReclaimed、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。进程内记录不提供跨进程、外部并发或实际 PostgreSQL 身份认证保证；无真实连接、新凭据交接或第三个容器。下一步完成新宿主完整仓库回归与独立实际集群登记候选，不把宿主证据当作 SCRAM 认证。

协作 Linux Node 22.16.0 两个完整新文件 node --check、原生 node:test 5/5（零失败、取消、跳过）、TypeScript 5.8.3 strict checkJs 通过；模块 Blob d0b887ad48e02864559b2bf7edf2ceea4b9e5681、测试 Blob 3ab68e3ed8c496fb9a3fde3b803444ba3c69dcc9 与本地实测文件一致。宿主新增接线片段 4625 个 UTF-16 码元、FNV-1a 55227227，与实际 Node 片段夹具一致；使用现有宿主依赖替身验证正常登记/消费四读、引擎/生命周期/共享网络/主进程/外部引用拒绝、回执失败、消费漂移，4/4。片段测试不是完整宿主文件或真实 Docker 实测。宿主联合脚本及共享配置精确断言同步加入新专项；未执行 Windows 全仓宿主、Vite+、中文、文档或真实 Docker/数据库操作。错误复盘全文已取得并逐节程序化扫描，结合相关防复发规则和当前源码核查；未声称逐段人工通读或正式质量链通过。PR #308 保持 Draft，不合并。
