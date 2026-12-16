# ADui SCADA · AI 编码错误复盘与防复发清单

> **强制执行**：任何 AI Agent 在本仓库**每次开始编写或修改代码之前，必须先阅读本文件全文**，不能依赖上一次阅读、对话摘要或历史记忆替代。本要求由根目录 [AGENTS.md](../AGENTS.md) 强制执行。
>
> 适用范围：TypeScript、Vue、React、NestJS、Prisma、SQL、浏览器测试、构建脚本、部署配置、工程 Schema、依赖声明与锁文件。修复某项问题后，应在开始下一项代码修改前重新核对本文件及目标文件的相关约束。
>
> 本文只记录有仓库变更、维护者实测日志或复盘文档支撑的实际错误。**预防性规则**单独标明，不得将推测写成已发生的事故。

## 研发管理复盘：路线偏移与重复开发建议（2026-12-08）

- **现象**：原计划 A9-15 为 Vue / React 设备管理与 Tag 映射、A9-16 为统一采集部署与质量监控；仓库历史记录却将其用于 HTTP / REST、MC / SLMP。后续 AI 又提出重新规划版本及恢复已验收的 A9-07c2 离线发射任务。维护者明确指出研发路线反复偏移。
- **原因**：未以已确认路线和实际验收为唯一执行基准；将协议扩展优先级调整扩大为阶段重新定义，并未充分核查已完成范围。
- **防复发**：所有研发任务先读 [ROADMAP.md](ROADMAP.md) 及相关实际证据；锁定原阶段、任务范围、非目标、验收与暂停事项。未经明确批准不得重新编号、重排、替换或扩大路线；已完成任务只复用或补齐经确认的缺口。历史冲突及新扩展分别追踪，不覆盖原任务。
- **证据**：[协议路线历史](GATEWAY_PROTOCOL_ROADMAP.md)、[PR #300](https://github.com/adui-studio/adui-scada/pull/300)、[PR #301](https://github.com/adui-studio/adui-scada/pull/301)、[ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 与维护者 2026-12-08 的纠正要求。
- **验证边界**：本记录为管理流程复盘，不占用代码错误 E 编号，不代表所有冲突已经解决或任何工业专项重新验收通过。路线文档与 Agent 规则合入后逐批核对执行情况。

## 一、每次写代码前的检查顺序

1. **先读** `AGENTS.md` 与**本文件全文**；识别本次修改可能重复触发的错误编号。
2. 读取目标代码、相邻测试、现有工具配置、相关 `REQUIREMENTS` / `SDD` / `ARCHITECTURE` / ADR 及适用的仓库 Skills；以当前分支代码为准，不把规划能力当成已实现能力。
3. 检查依赖 Catalog、锁文件、Schema/迁移、Vue/React 共享契约、浏览器与工业安全边界；只作最小必要变更。
4. 写测试时先核对本仓库 Vitest、TypeScript 6、Vite+、Prisma 和浏览器 CDP 的实际约束；错误/日志/测试名称/注释使用简体中文。 新增 JSDoc 类型标签（包括 `@type`）须在同一行保留中文说明；提交前单独执行 `messages:check` 或在环境受限时用未修改的检查器进行局部复现与验证，不以 Lint 通过代替中文门禁。
5. 修改后执行对应的 `vp check`、`pnpm run test:unit`、`pnpm run docs:check`、`pnpm run ready` 等检查；**只有真实运行结果及退出码才能标记“通过”**。需要本机 Windows、隔离数据库或浏览器时明确标记“待维护者执行”。
6. 本次如出现新错误，先定位最小根因，修复并复验，然后在本文件增加案例；同步 `VALIDATION.md` / `PROJECT_CONTEXT.md`。禁止为了让测试通过而降低既有质量或安全断言。

## 二、已经发生过的错误

### E-001 · Dexie 逻辑版本误当成原生 IndexedDB 版本（第三十二批）

- **现象**：历史草稿浏览器测试中 `VersionError: The requested version (1) is less than the existing version (10).`。
- **原因**：把 Dexie `database.version(1)` 误当成原生 IndexedDB 版本，直接执行 `indexedDB.open(name, 1)`；实际数据库原生版本为 10。
- **避免**：不要向原生 `indexedDB.open` 传 Dexie 的逻辑版本；先由真实 Dexie 仓储初始化数据库，确认现有 stores 后以不带版本的 `indexedDB.open(name)` 访问测试数据。不得为使测试通过而修改线上 IndexedDB Schema。
- **验证**：React/Vue 两端真实浏览器旧草稿迁移、revision 推进和恢复，`pnpm run test:legacy:browser`。
- **证据**：[ADR-0064](adr/0064-legacy-browser-migration-validation.md)、PR #54、`docs/VALIDATION.md`。

### E-002 · CDP 注入函数引用 Node 作用域 helper（第三十二批）

- **现象**：旧 Project Snapshot 注入阶段 `ReferenceError: stableLegacyValue is not defined`。
- **原因**：`evaluateStudioPage` 通过 `action.toString()` 仅序列化当前函数，浏览器没有 Node 模块的词法闭包。
- **避免**：所有要在页面执行的函数必须自包含；只引用入参、函数内 helper 和真实浏览器 API。涉及快照 SHA-256 的递归对象键排序必须与 Core 的规范化算法一致。
- **验证**：真实浏览器旧快照校验、只读迁移、历史原摘要与原数据未被改写，`pnpm run test:legacy:browser`。
- **证据**：[ADR-0064](adr/0064-legacy-browser-migration-validation.md)、PR #54。

### E-003 · 忽视 Vite+ / Vitest 当前 Lint 规则（第三十三批）

- **现象**：`vp check --fix` 出现 7 条警告：五处无参数 `toThrow()`、一处 `catch` 分支内的条件式 `expect`、一处字符串 `[...raw]` 展开。
- **原因**：初稿未遵守 `vitest(require-to-throw-message)`、`vitest(no-conditional-expect)`、`typescript(no-misused-spread)`。
- **避免**：`toThrow()` 必须包含准确中文错误消息或受控正则；断言不应藏在条件分支中；检查控制字符时使用索引遍历与 `charCodeAt()`，而不是为字符串展开引入多余警告。
- **验证**：`vp check` 必须零警告、零错误；执行相关单测及 `pnpm run test:unit`。
- **证据**：PR #55、`apps/server/src/config/oidc-startup.config.spec.ts`、`docs/VALIDATION.md`。

### E-004 · PostgreSQL 中文注释 SQL 排版与既有测试契约不符（第三十三批）

- **现象**：`prisma-schema-comments.spec.ts` 失败，`TypeError: .toMatch() expects to receive a string, but got object`；首轮仅 447/448 单测通过。
- **原因**：新迁移的部分 `COMMENT ON TABLE/COLUMN/INDEX` 把 `IS` 与中文说明换到下一行；仓库已有测试按**单行** `COMMENT ON ... IS '中文';` 查找，导致未匹配而返回 `null`。
- **避免**：每条真实 PostgreSQL 注释必须写成一行 `COMMENT ON ... IS '中文说明';`；每个业务表/物理字段保留中文注释，常用索引也要有中文注释；先阅读 `apps/server/src/database/prisma-schema-comments.spec.ts`，不能通过弱化测试掩盖问题。**已应用的迁移严禁回改；只有未应用的新迁移可在提交前调整。**
- **验证**：`pnpm run test:unit` 中 Prisma 注释检查 2/2 与全量单测通过；实际 SQL 仍需在隔离 PostgreSQL 测试库核对元数据。
- **证据**：PR #55、`docs/VALIDATION.md`。

### E-005 · Vitest Mock 函数缺少类型参数（第三十二批之前）

- **现象**：`vitest(require-mock-type-parameters)` 提示 `vi.fn()` 缺少类型参数。
- **原因**：对有明确签名的 Mock 直接使用未泛型化的 `vi.fn()`。
- **避免**：根据真实函数签名显式写 `vi.fn<() => void>()` 或相应泛型，不使用 `any` 绕过类型限制。
- **验证**：`vp check` 和相应单测。
- **证据**：维护者 Windows `vp check --fix` 报错记录（2026-11-13），`apps/server/src/demo/local-demo-telemetry.controller.spec.ts`。

### E-006 · TypeScript 6 与单测/入口声明约束在初次集成时遗漏（V0.1）

- **现象**：初次 `vp check` 遇到 `erasableSyntaxOnly`、React CSS / Vue SFC 声明、Node 类型及 Vitest 断言规则等问题。
- **原因**：按通用 TypeScript 写法直接实施，没有先核对本仓库 TS6、根 Vite+ 共享配置及测试规则。
- **避免**：避免不支持的参数属性简写；使用仓库已有 CSS/Vue 声明、TSConfig、根工具配置和 Vitest 显式 `expect`；不要为单个子项目复制一套格式/Lint 配置。
- **验证**：`vp check`、`pnpm run typecheck:web`、`pnpm run typecheck:server`、`pnpm run ready`。
- **证据**：`docs/HARNESS.md`「工具链初次集成反馈」。

### E-007 · 把 Vite 开发代理当成桌面发布能力（V0.1）

- **现象**：Vue MSI 安装版读取 `/demo/project` 时得到 HTML，JSON 解析报 `Unexpected token '<'`。
- **原因**：开发环境的 Vite 代理不会自动出现在 Tauri 发布包中。
- **避免**：桌面模式显式使用已定义的离线模拟或受控正式服务地址；解析 JSON 前验证状态码和 `Content-Type`；`SIMULATION` 必须明确标识，数据中断不得伪装成 `GOOD`。
- **验证**：React/Vue **安装版**分别启动，演练离线、`STALE → GOOD` 恢复，不以开发服务器测试代替 MSI 安装测试。
- **证据**：`docs/HARNESS.md`「MSI 安装后的 HTML/JSON 数据源问题与回归测试」。

### E-008 · 将部分构建成功误写成全链通过（V0.1 和后续批次）

- **现象**：Tauri MSI 已输出，但 NSIS 工具下载 HTTP 504，原打包命令整体失败；部分 `ready` 日志只显示最后 Prisma Client 生成，还缺最终退出码。
- **原因**：把子步骤的成功或截断日志误认为整条命令成功。
- **避免**：区分单步成功、完整命令退出码、用户人工运行验收和生产/现场验收；`vp check --fix` 出现警告不是零警告通过；最后必须检查 `$LASTEXITCODE`。未提供最后一段日志时写“待确认”。
- **验证**：Windows 查看 `Write-Host "退出码：$LASTEXITCODE"`；桌面打包优先使用明确的 MSI 专用命令与安装运行验收。
- **证据**：`docs/HARNESS.md`「Windows Tauri Release 打包记录」、`docs/VALIDATION.md`。

### E-009 · 测试环境与真实运行上下文的初始化边界未核对（第三十二批）

- **现象**：旧浏览器迁移测试起初在 Dexie 数据库尚未由 Studio 初始化时直接写库；随后历史快照列表刷新需要明确控制菜单打开/关闭状态。
- **原因**：测试夹具把浏览器存储初始化、业务仓储、UI 刷新当成同一个同步操作。
- **避免**：先通过真实业务入口初始化存储，等待状态稳定，再注入隔离数据；恢复/版本菜单必须经过实际 UI 刷新，不能只靠修改 IndexedDB 后立即检查 DOM。
- **验证**：独立浏览器 Profile、React/Vue 双 Origin 的完整旧数据迁移与恢复。
- **证据**：PR #54、[ADR-0064](adr/0064-legacy-browser-migration-validation.md)。

### E-010 · 使用控制字符正则触发 ESLint no-control-regex（第三十三批阶段 B）

- **现象**：维护者 Windows 执行 `vp check --fix` 时，`oidc-login-transaction.service.ts` 的回跳路径校验触发 `eslint(no-control-regex)` 警告。
- **原因**：为了拒绝 URL 中的 ASCII 控制字符，直接使用包含 U+0000 至 U+001F、U+007F 的正则表达式；该规则会将此类正则判为需要人工审查。
- **避免**：对字符串逐字符调用 `charCodeAt()`，检查小于 32 或等于 127 的码元；不要关闭 ESLint 规则，也不要删除控制字符校验。测试应覆盖原始换行、NUL、DEL 与百分号编码的 CR/LF。
- **验证**：`vp check` 必须零警告、零错误；运行 OIDC 登录事务单测，确认原始控制字符和编码控制字符均被拒绝。
- **证据**：维护者 2026-11-14 Windows `vp check --fix` 日志；`apps/server/src/auth/oidc-login-transaction.service.ts`。

### E-011 · Mock 记录类型手工收窄第三方函数参数类型（第三十三批阶段 B）

- **现象**：维护者 Windows 执行 `vp check --fix` 时，`apps/server/src/auth/oidc-callback.service.spec.ts` 第 193 行触发 TS2322：`string | symbol | undefined` 不能赋值给 `string | undefined`。
- **原因**：Mock 调用记录类型 `GrantCall.checks.expectedState` 被手工写成 `string`，但 `openid-client@6.8.9` 的 `authorizationCodeGrant` 第三个参数中，`expectedState` 还允许 `skipStateCheck` 对应的 Symbol。生产代码传入普通 State 字符串没有问题，错误来自测试夹具自行缩窄了第三方 API 的类型。
- **避免**：Mock 参数记录、包装器和测试夹具应从被 Mock 的真实函数签名派生类型，不要凭当前调用值手写更窄的类型。对于可选参数，使用 `NonNullable<Parameters<typeof 函数>[参数索引]>["字段"]` 获取字段类型；不要使用 `as string`、`any` 或修改第三方声明绕过错误。
- **验证**：维护者 Windows 最新日志确认 `vp check`：286 个文件格式正确，146 个受检文件零警告/Lint/TypeScript 错误；`pnpm run test:unit`：43/43 文件、477/477 测试通过，其中 OIDC 回调 12/12；`pnpm run docs:check`：83 个 Markdown 通过；完整 `pnpm run ready` 最终退出码 **0**。
- **证据**：PR #55，`apps/server/src/auth/oidc-callback.service.spec.ts` 的 `OidcExpectedState` 类型别名，维护者 2026-11-14 Windows 验收日志。

### E-012 · Supertest Cookie 响应类型与 HTTP 测试断言未核对（第三十三批阶段 B）

- **现象**：维护者 Windows 执行 `vp check --fix` 时，OIDC Controller E2E 报 `vitest(expect-expect)`（401 测试只有 Supertest `.expect(401)`，没有 Vitest `expect` 断言）；`TS2339`（`response.headers["set-cookie"]` 在当前 Supertest 类型中是 `string`，不能调用 `.join()`）；数据库模块测试还报告 `ScadaAuthController` 导入未使用。
- **原因**：测试只依赖 Supertest 链式状态断言，未满足仓库 `expect-expect` 规则；将 Set-Cookie 头误认为始终是数组，没有核对当前依赖声明；此前自动修改模块测试时加入了 Controller 导入，却没有成功插入对应的模块元数据断言。
- **避免**：HTTP 状态测试在 `.expect(status)` 之外显式断言 `response.status` 或响应契约；按当前 Supertest 类型处理响应头，Set-Cookie 读取函数兼容字符串和数组，合并字符串只在受控 Cookie 名称前拆分，不能按逗号直接切分（Expires 自带逗号）；新增导入后确认其在实际断言中使用。
- **验证**：维护者 2026-11-14 Windows 复验已通过：`vp check` 291 个文件格式正确、151 个受检文件零警告/Lint/TypeScript 错误；`test:unit` 45/45 文件、494/494 测试；`test:e2e:server` 4/4 文件、26/26 测试，其中 OIDC Controller E2E 9/9；`docs:check` 83 个 Markdown；完整 `ready` 最终退出码 0。
- **证据**：维护者 2026-11-14 Windows `vp check --fix` 日志；PR #55 `oidc-auth.controller.e2e-spec.ts` 与 `database.module.spec.ts`。

### E-013 · NestJS 启动入口 Promise.catch 缺失闭合括号（第三十三批第六小批）

- **现象**：维护者 2026-11-16 在 Windows 执行 `vp check --fix`，格式化阶段报 `Expected ) but found EOF`，定位到 `apps/server/src/main.ts:73:1`，导致整批格式检查无法继续。
- **原因**：AI 修改 HTTP 启动入口后，将 `void bootstrap().catch((error: unknown) => { ... });` 的结尾误写为单独 `}`，漏掉关闭 `.catch(...)` 的 `);`；此前只检查静态导入路径，没有先解析整个 TypeScript 文件就推送候选提交。
- **避免**：对修改过的 TS/JS 文件至少执行语法解析，再执行仓库真实 `vp check`；静态检查相对导入、Git Blob 创建成功或 `git diff --check` 都不能代替语法检查。启动入口闭合函数后必须核对外层回调与调用表达式的括号。
- **验证**：已将末行修为 `});`。本次重建的完整文件 `git hash-object` 与 GitHub 新 Blob SHA `f7b575a927d51311c8a40d5688109e9ec7654e3b` 一致，容器中 TypeScript 5.8.3 语法解析为 **0 个错误**。2026-11-16 维护者 Windows 已完成回归：`vp check` 297 文件/157 受检零警告错误，`test:unit` 46 文件/505 项、`test:e2e:server` 5 文件/40 项全部通过（工程 API 单测 10/10、HTTP E2E 13/13），完整 `pnpm run ready` 退出码 0。**仅完成工程质量链验证；真实 PostgreSQL `test:db` 尚未执行。**
- **证据**：维护者 2026-11-16 Windows 原始报错、PR #55、`apps/server/src/main.ts`、`docs/VALIDATION.md`。

### E-014 · Node.js 内置测试注册 Promise 未显式处理（第三十三批空库迁移专项）

- **现象**：维护者 2026-11-16 在 Windows 执行 `vp check --fix`，`scripts/verify-fresh-postgres-migrations.cases.mjs` 的一处 `describe()` 与六处 `it()` 触发 `typescript(no-floating-promises)`，合计 7 条警告；格式化阶段成功但代码检查未达到零警告要求。
- **原因**：新增脚本采用 Node.js 内置 `node:test`，其测试注册函数返回 `Promise<void>`，初稿按旧式同步测试调用方式直接调用，没有核对本仓库 Vite+ 的 Promise 处理规则。
- **避免**：编写 `node:test` 测试时，若由 Node 测试运行器负责执行与报告失败，测试注册语句应显式使用 `void describe(...)` 与 `void it(...)`；不能通过关闭 `no-floating-promises`、删除断言或放宽数据库安全约束消除警告。新测试文件提交前必须执行仓库真实 `vp check`。
- **修复**：仅在现有七个调用表达式前添加 `void`，保留六个断言用例、数据库目标名称/地址/端口/Schema 校验及全部测试条件。
- **验证**：维护者的原始日志只确认 **7 条警告，格式化完成**；维护者 2026-11-16 Windows 复验已通过：`node --test scripts/verify-fresh-postgres-migrations.cases.mjs` 6/6；`vp check` 299 个文件格式正确，159 个受检文件零警告/错误；`pnpm run docs:check` 83 个 Markdown 通过；`pnpm run ready` 505/505 单元测试、40/40 HTTP E2E、SSE 8/8、故障代理 4/4、React/Vue/NestJS 构建成功，最终退出码 **0**。**E-014 已关闭；真实全新空库迁移与二次部署尚未执行**。
- **证据**：维护者 2026-11-16 Windows `vp check --fix` 输出、PR #55、本文件与 `docs/VALIDATION.md`。

### E-015 · Windows 子进程使用 shell: true 触发 DEP0190（第三十三批空库迁移验收）

- **现象**：维护者 2026-11-16 在本机全新隔离库 `adui_scada_fresh_20261116` 首次部署四项迁移时，Node.js 输出 `[DEP0190] Passing args to a child process with shell option true` 安全弃用警告；首次及重复部署最终仍成功，退出码 0。
- **原因**：`scripts/verify-fresh-postgres-migrations.mjs` 在 Windows 使用 `spawnSync("pnpm.cmd", [...], { shell: true })`，Node.js 会将参数交给 shell 重新解析，存在潜在命令行注入风险；虽然本脚本目前只传固定命令，但不应保留此调用方式。
- **避免**：从当前服务端依赖解析已安装的 Prisma CLI 入口，用 `spawnSync(process.execPath, [prismaCli, "migrate", 固定动作, "--config", "prisma.config.ts"], { cwd: server, shell: false })`（实际省略 shell 选项）直接启动。只允许 `deploy` 和 `status` 两种动作，不引入 `cmd.exe`、字符串拼接执行、浮动版本依赖或破坏性迁移命令。
- **修复与验证**：已准备去除 shell 的最小改动；当前协作容器 Node.js 22 下脚本语法检查通过，原有数据库连接保护测试 6/6 通过，并以模拟 Prisma CLI 验证了 Node 直接启动参数及环境传递（退出码 0）。**已在 Windows 用真实 Prisma 7.10.1 完成复验**：修复后保护测试 6/6、`vp check` 299 个格式文件/159 受检零警告错误、`docs:check` 83 Markdown、`ready` 505/505 单测、40/40 HTTP E2E，退出码 0；维护者另建全新空库 `adui_scada_fresh_20261116_b`，首次应用全部四项迁移、二次部署无待执行项、`migrate status` 最新、元数据一致，脚本退出码 0，**未再出现 DEP0190**。E-015 已完成 Windows 真实进程专项验收。两座空库均保留，不重置、不删除。
- **证据**：维护者 2026-11-16 PowerShell 迁移日志、PR #55、`scripts/verify-fresh-postgres-migrations.mjs`、`docs/VALIDATION.md`。

### E-016 · Vitest Mock 被接口宽化导致 unbound-method 警告（第三十三批第八小批）

- **现象**：2026-11-16 维护者在 Windows 执行 `vp check --fix`，`packages/api-client/test/studio-session.test.ts` 的 `vi.mocked(api.getProject)`、`expect(api.getMe)`、`expect(api.appendVersion)` 等共触发 **19 条 `typescript(unbound-method)` 警告**；受检 163 个文件零错误，但不是零警告通过。
- **原因**：测试夹具把由 `vi.fn<ScadaApiClient["方法"]>()` 构造的 Mock 对象显式注解为 `const client: ScadaApiClient`，返回值丢失每个属性的 Vitest Mock 类型，变成可能依赖 `this` 的普通接口方法；解引用并传入其他函数时触发 unbound-method。
- **避免**：对于需要继续配置 `mockResolvedValue`、`mockRejectedValueOnce` 或传给 `expect` 的测试夹具，使用 `const client = { ... } satisfies ScadaApiClient` 保留推断的 Mock 属性类型，并直接调用 `api.方法.mock*()`；保持 `vi.fn<真实函数类型>` 泛型。不要把整个 Mock 对象用接口注解宽化，不要为消除测试告警去修改正式 API 签名、禁用规则或删除断言。
- **修复候选**：仅调整 `packages/api-client/test/studio-session.test.ts` 的 `mockClient` 类型表达及 6 处 `vi.mocked` 调用，保留 **9 项测试、29 处 expect 调用**和所有身份、CAS、草稿保护断言。正式 API Client、React/Vue、IndexedDB 与 Prisma 均不改。
- **验证**：上述 19 条警告与格式化完成来自维护者 Windows **修复前**日志。修复候选已在 GitHub Blob 中做文本和断言数量检查；**2026-11-16 已由维护者 Windows 实测关闭**：`vp check --fix` 163 个受检文件零警告错误，完整 `ready` 中 305 个文件格式正确、163 个受检文件零警告错误；`test:unit` 共 48/48 文件、529/529 项通过（新增会话测试 9/9），NestJS HTTP E2E 40/40、SSE 8/8、故障代理 4/4、React/Vue/NestJS 构建完成，完整 `ready` 最终退出码 0；React 与 Vue 分别在 1440×900、1024×768 完成 19/19 浏览器回归，`test:versions:safety` 的草稿取消/确认、跨刷新持久化与跨 Origin 保护通过。**E-016 已关闭；真实 IdP、HTTPS Cookie 及服务端双框架端到端仍未验收。**
- **证据**：维护者 2026-11-16 上传的 `vp check --fix` 日志、PR #55、`packages/api-client/test/studio-session.test.ts` 与 `docs/VALIDATION.md`。

### E-017 · HTTPS 实际探针吞没失败类别，无法指导本机联调（第三十三批第十小批）

- **现象**：2026-11-16 维护者 Windows `pnpm run test:oidc:https:readonly` 9/9、`vp check` 310/168 零警告、完整 `ready` 529/529 单测及 40/40 HTTP E2E、退出码 0；紧接着单独执行 `pnpm run verify:oidc:https:readonly` 失败，退出码 **1**，仅显示一条泛化提示，无法判断是联调开关、服务未启动、证书链还是 HTTP 契约问题。**实际网络失败的根因尚未确定**，不能将此结果标为 TLS/IdP 通过。
- **代码原因**：`scripts/verify-oidc-https-readonly.mjs` 的 CLI 入口使用无参数 `catch`，将所有配置验证、TLS/网络错误与响应断言合并成同一句输出；这是诊断信息不足，不是可以降低安全检查的理由。
- **避免**：只允许固定中文配置断言和白名单中的 Node 网络/TLS 错误码映射为可公开的诊断；对未知异常返回固定通用提示，禁止直接输出 `error.message`、异常堆栈、证书路径、Cookie、Token、IdP 凭据和请求细节。不放宽可信 TLS、OIDC 开关、固定 Origin、匿名 401 JSON 及只读边界。
- **修复与验证**：新增 `describeReadonlyProbeFailure` 及两项安全测试，覆盖原始敏感错误脱敏、缺失开关、证书 SAN/证书链、端口未监听和未知错误。协作环境 Node.js 22 执行脚本语法检查和离线单测 **11/11 通过**；使用未配置 OIDC 的环境执行实际命令，返回受控缺少开关提示与退出码 **1**。**2026-11-16 Windows 最新日志**：`vp check` 315/171 零警告、完整 `ready` 530/530 单测且质量链完成，探针离线 11/11；在 NestJS 根模块注入修复后，真实 HTTPS 匿名路径从两个 Web Origin 均返回 401 JSON、退出码 **0**，诊断与联调专项完成。**E-017 已关闭**；实际 IdP 登录、Cookie/CSRF 和服务端工程互通仍待专项验证。
- **证据**：维护者 2026-11-16 Windows 第十小批完整日志、PR #55、`scripts/verify-oidc-https-readonly.mjs` 与其 `cases.mjs`、`docs/VALIDATION.md`。

### E-018 · NestJS OIDC 真实根模块启动时工程 Guard 跨模块依赖缺失（第三十三批真实联调）

- **现象**：维护者 2026-11-16 在本机 Keycloak 26.8.2 OIDC Discovery 成功、独立 PostgreSQL Lab 四项 Prisma 迁移成功后，运行 `dev:server` 的 TypeScript Watch 编译通过，但 NestJS `OidcEnabledAppModule` 初始化在 `ProjectApiModule` 上抛出 `UnknownDependenciesException`：`ScadaSessionGuard` 的第二项依赖 `ScadaSecurityAuditService` 无法解析。React HTTPS 已监听 15173，但 API Vite 代理访问 NestJS 13001 出现 `ECONNREFUSED`，真实匿名 401 探针因此失败。用户曾在日志中粘贴本机测试凭据；任何文档/PR/测试均不得复制其值，需后续受控轮换。
- **根因**：`ScadaIdentityModule` 将 `ScadaSessionGuard` 与 `ScadaProjectGuard` 导出给 `ProjectApiModule`，但未同时导出 Guard 在工程 Controller 装饰器上下文中所需的 `ScadaSecurityAuditService`、`SCADA_OIDC_STARTUP_CONFIG` 与共享 `DatabaseModule`。此前 HTTP E2E 以局部 TestingModule 独立注册 Mock Guard 依赖，没有编译真实 `OidcEnabledAppModule` 的跨模块图，无法捕获该启动缺陷。
- **修复**：只补充 `ScadaIdentityModule.exports` 中上述三个依赖的显式导出，保持身份模块只在 OIDC 显式启用的根模块中加载，沿用原数据库单例及现有 CSRF/ACL 拒绝逻辑；不设置 `@Global()`、不在工程模块创建第二份 Guard 或审计服务、不修改数据库与生产环境。新增静态导出契约单测和使用真实 OIDC 根模块装配、Mock Prisma/测试 OIDC 配置的 E2E，检查未登录身份及工程路由必须返回 401 JSON。
- **验证与关闭**：维护者 2026-11-16 Windows 实测 `test:e2e:server` **6/6 文件、42/42 项**（新增真实根模块装配 2/2）、`vp check` **315 格式文件/171 受检零警告**、`ready` **530/530 单测**且完整质量链已执行；真实 NestJS OIDC 根模块成功启动、`127.0.0.1:13001` 在监听，React/Vue 两端 HTTPS 匿名 `401 JSON` 专项 **退出码 0**。**E-018 已关闭**。未独立提供本地 HEAD 和 `ready` 数值退出码，亦未证明 Keycloak 完整用户登录、Secure Cookie/CSRF 或工程历史/CAS 互通；这些继续待验收。
- **证据**：维护者 2026-11-16 Windows NestJS `UnknownDependenciesException` 与 Vite `ECONNREFUSED` 原始日志、PR #55、`apps/server/src/auth/scada-identity.module.ts`、`apps/server/src/database/database.module.spec.ts`、`apps/server/test/oidc-module-bootstrap.e2e-spec.ts`。

### E-019 · ADR 状态混入验收说明导致文档门禁失败（第三十三批 Docker 单栈）

- **现象**：2026-11-16 维护者在 Windows 执行 `pnpm run docs:check`，报告 `ADR 状态无效：0066-single-local-compose-project.md`，退出码 1；同次 `pnpm run ready` 在文档检查阶段中止。此前 `test:docker` 17/17、`vp check` 318 个格式文件/175 个受检零告警、单测 530/530、NestJS E2E 42/42 均已通过，但不能宣称完整 `ready` 通过。
- **原因**：ADR-0066 写成 `- 状态：Proposed（Windows 实际切换待验收）`，而仓库 `scripts/validate-docs.mjs` 只接受严格的单行枚举值 `Proposed|Accepted|Rejected|Superseded|Deprecated`；额外中文括号说明使状态不匹配。
- **修复**：仅将状态拆分为 `- 状态：Proposed` 和独立 `- 验收：Windows 实际切换待执行`，不放宽或修改文档校验器，不改 Docker、OIDC、数据库或测试逻辑。
- **避免**：新增或修改 ADR 前检查 `scripts/validate-docs.mjs` 的状态枚举契约；业务状态和详细验收进度分行记录，提交前运行 `pnpm run docs:check`，并在 `ready` 执行到末尾后才报告其通过。
- **验证**：已对修复候选应用仓库相同的 ADR 状态正则进行静态核对；Windows `pnpm run docs:check`、`vp check` 与完整 `pnpm run ready` **修复后尚待维护者复验**。真实 Docker 项目迁移、数据备份与回归未因本次文档修复执行。
- **证据**：维护者 2026-11-16 Windows 验收日志、PR #55、`docs/adr/0066-single-local-compose-project.md`、`scripts/validate-docs.mjs`、`docs/VALIDATION.md`。

### E-020 · 把已删除的 Docker 历史卷当作必须存在，阻断全新安装

- **现象**：维护者已删除原 Demo、独立 PostgreSQL 与 OIDC Lab 三组 Docker 项目，随后确认连全部历史数据卷也已删除、没有数据库备份；而此前生成的单 Compose 仍通过 `external: true` 强制引用 `adui-scada-oidc-lab_*` 历史卷，并要求 `docker:migrate`。这种配置会在不存在历史卷时拒绝启动，不符合“只保留一个全新 adui-scada”需求。
- **根因**：只根据先前“保护已有身份数据”的上下文推断旧卷仍存在，没有及时根据维护者最新确认的实际状态收敛部署目标，同时 `.env.example` 中库名和端口存在与最新环境契约不一致的风险。
- **修复**：统一唯一 `deploy/docker/compose.yaml`，取消历史外部卷与 `docker:migrate`，由 Docker 创建新的 `adui-scada_postgres-data` / `adui-scada_redis-data`。业务库、账号统一 `adui_scada`，Keycloak 在同一 PostgreSQL 上创建独立逻辑库。根 `.env.example` 与校验脚本同步，随机密码保存在 Git 忽略目录；`docker:up` 首次启动后执行 Prisma `migrate deploy`，不触碰历史数据或生产环境。
- **避免**：部署方案必须先确认“全新安装、原位升级、数据库恢复”三种状态，不得将历史数据卷存在视为事实。检查 Compose 卷的 `external`、名称、端口及秘密文件生命周期，并验证复制默认 `.env.example` 就能启动。用户明确删除数据并无备份时，不得声称历史用户、工程或会话可以自动恢复。
- **验证**：新增单项目/新卷/数据库命名/Prisma 迁移连接保护离线测试；提交后的 Windows `test:docker`、`test:docker:db`、`env:check`、`ready` 及真实 Docker 首次启动均须维护者验收，尚未完成。
- **证据**：维护者最新 Docker Desktop 截图与“全部数据卷已删除、无备份”说明、PR #55、ADR-0066 与 `docs/VALIDATION.md`。

### E-021 · Docker 随机数据库密码与根 .env 旧密码混用导致 Prisma P1000

- **现象**：2026-11-16 维护者本机 Docker `postgres:17-alpine` 在 `127.0.0.1:15432` 正常运行，`pnpm run docker:db:init` 使用随机本机凭据实际完成全部 4 项 Prisma 迁移，退出码 0；但随后运行通用 `pnpm run db:migrate:status` 报 P1000 密码认证失败。容器内 `pg_isready` 和 Unix Socket `SELECT 1` 正常，并不能证明宿主机 TCP 密码一致。
- **根因**：Docker 初始化脚本从 `.local/docker/secrets.env` 读取首次生成的强随机数据库密码，而通用 `db:migrate:status` 经 `apps/server/prisma.config.ts` 从根目录 `.env` 读取历史手工密码和 URL。两套独立配置被误认为相同。维护者的 `.env` 同时包含上一环境的 OIDC Client Secret、事务密钥和旧证书路径；这些不应直接用于全新 Keycloak 联调。
- **修复**：为单项目 Docker 另增 `pnpm run docker:db:status`，复用 `scripts/init-docker-db.mjs` 的回环地址、随机凭据和受控 Prisma 子进程，通过唯一白名单 `--status` 执行只读 `prisma migrate status`。通用 `db:migrate:status` 不改动，以免影响外部受控数据库工作流；不自动修改 `.env`、密码、Keycloak、已有数据或 Prisma 迁移。
- **避免**：每个 Docker 本机数据库命令必须明确同一凭据来源；不要把容器内 Peer/Unix Socket 查询当作宿主 TCP 密码验证。新环境启用 NestJS OIDC 前，在本机核对并安全同步真实密码、Client Secret、证书路径和用户身份绑定；不复制旧密钥到仓库，也不以静态固定密码代替随机凭据。配置发生真实暴露时必须受控轮换。
- **验证**：维护者原 `docker:db:init`、`pg_isready`、`SELECT 1` 已实测通过；新增命令及防回归测试为代码候选。提交后 Windows `pnpm run test:docker:db`、`env:check`、`vp check`、`docs:check`、`ready` 与新 `docker:db:status` **尚待复验**，不得声称新命令已经连接成功。
- **证据**：维护者 2026-11-16 原始 P1000/Prisma 迁移/容器查询日志、PR #55、`scripts/init-docker-db.mjs`、`docs/VALIDATION.md`。

### E-022 · Docker 数据库状态命令的条件日志触发中文文案门禁（第三十三批）

- **现象**：2026-11-16 维护者 Windows 真实执行 `pnpm run test:docker:db` **9/9 通过**，`pnpm run docker:db:status` 成功检查 `127.0.0.1:15432/adui_scada` 的四项迁移为最新；`vp check` 320 个格式文件、177 个受检文件零告警；`docs:check` 84 个 Markdown 通过。但完整 `pnpm run ready` 在 `messages:check` 阶段报 `scripts/init-docker-db.mjs:104：日志文案缺少中文`，整体退出码 1，后续质量步骤尚未执行。
- **根因**：新增 CLI 使用 `console.log(action === "status" ? inspectDockerDatabase() : initializeDockerDatabase())`；虽然两个函数返回的日志文本都为中文，仓库 `scripts/check-chinese-messages.mjs` 仍按单行正则检测到 `console.log` 和英文字符串 `"status"`，且这一行没有中文，于是标记失败。此前只执行 `vp check`、Node 测试和数据库状态查询，没有在提交前单独执行仓库的 `messages:check`。
- **修复**：仅将分支计算与日志调用拆成两行，先计算 `result` 再 `console.log(result)`。输出内容、命令白名单、随机凭据及数据库操作完全不变；不放宽中文扫描规则。
- **避免**：新增日志即使输出来自中文结果函数，也要检查 `console` 调用所在行是否同时含英文协议字面量；优先分离计算与输出。每次添加脚本日志后必须先执行 `pnpm run messages:check`，再执行完整 `ready`，不以 `vp check` 或单元测试代替。
- **验证**：修复候选已按仓库原有单行扫描正则进行静态检查，未发现该文件触发相同规则的日志。**修复后的 Windows `messages:check`、`vp check`、`docs:check` 和完整 `ready` 尚待维护者重新执行**，不能宣称最终质量链已通过。
- **证据**：维护者 Windows 原始 `ready` 失败日志、PR #55、`scripts/init-docker-db.mjs`、`scripts/check-chinese-messages.mjs`、`docs/VALIDATION.md`。

### E-023 · OIDC 配置保护测试与共享校验的中文异常文案不一致（第三十四批第三小批）

- **现象**：维护者 2026-11-16 在 Windows 执行 `pnpm run test:projects:oidc:config`，7 项中 6 项通过、1 项失败；`ready` 在相同测试处退出码 1。失败信息明确显示 `assert.throws` 的期望正则是 `/必须显式启用可信 OIDC 开发代理/`，但共享 `resolveReadonlyProbeOrigins` 实际抛出“只读 HTTPS 探针要求显式启用可信 OIDC 开发代理”。
- **根因**：新增浏览器环境测试自行编写错误文案断言，没有以已存在且复用的 `scripts/verify-oidc-https-readonly.mjs` 为准；共享安全校验已经正确拒绝 `SCADA_OIDC_ENABLED=false`，失败只来自断言文本不匹配。
- **修复候选**：只调整 `scripts/test-project-browser-oidc.cases.mjs` 中这一处 `assert.throws` 正则，匹配共享校验已有的完整中文文案。保留测试用例数、其他全部拒绝断言和真实安全校验逻辑，不修改 OIDC/TLS/数据库白名单或任何业务代码。
- **避免**：测试复用共享验证函数时，先核对其当前抛错契约，不自行把“要求”改写为“必须”等近义词；涉及固定错误文案的检查应同时核对正反两种配置路径，并执行离线测试后再报告 `ready` 状态。
- **验证**：维护者修复前原始日志确认 `vp check` 328 格式文件、183 受检零警告，544/544 单测通过，新增 OIDC 离线检查 6/7；`ready` 退出码 1，其后的 HTTP E2E、文档与构建阶段未运行。**修复后的 Windows `test:projects:oidc:config`、`vp check`、`docs:check` 与完整 `ready` 尚待重新验收，不得标为已通过**。
- **证据**：维护者 2026-11-16 Windows 原始验收日志、PR #58、`scripts/test-project-browser-oidc.cases.mjs`、`scripts/verify-oidc-https-readonly.mjs` 及 `docs/VALIDATION.md`。

### E-024 · 真实 OIDC 登录后浏览器阶段异常被统一脱敏而不可定位（第三十四批第三小批）

- **现象**：维护者在 Windows 执行交互式 `pnpm run test:projects:oidc:browser`，真实 Keycloak 登录后出现“真实 OIDC 会话已在 React Origin 验证”，紧接着报告“浏览器页面操作失败，请检查当前 Studio 状态”，退出码 **1**；浏览器窗口被测试的 `finally` 关闭，未进入 Vue 验收。
- **已确认原因**：`ChromeSession.evaluate` 对所有 CDP `Runtime.evaluate.exceptionDetails` 都转换为同一个固定字符串，并且 `projectsInPage` 对任何非 2xx HTTP 直接抛出页面内部错误，终端既看不到所处测试阶段，也不能判断是否是工程列表的 401/403/404。**真实页面抛出的具体异常仍待新诊断日志确认**，不能猜测为认证失败、数据库故障或工程 ACL 问题。
- **修复候选**：继续在失败后清理隔离临时浏览器 Profile，不保持含有有效 Cookie 的调试窗口；对 CDP 错误只识别已知固定中文页面异常或 JavaScript 错误**类别**（不转发异常原文/堆栈/URL），对列表 HTTP 只返回状态数字；React/Vue 分别输出静态步骤标记，缺少授权工程时显示固定可执行提示。增加离线测试确保未知错误、私密 Cookie 与 Token 不会出现在诊断中。
- **避免**：新建需要真实登录的浏览器验收脚本时，必须在每个外部请求、页面导航和核心断言阶段提供可定位但脱敏的诊断；用户身份成功不能推导出已授予 `project:read` 和 `version:read`。操作开始前核对隔离 Lab 的工程 ACL；不得通过输出浏览器原始异常或关闭 TLS/认证规避故障。
- **验证**：维护者此前 `test:projects:oidc:config` **7/7**、`ready` 全链 **退出码 0**，但交互式浏览器脚本**退出码 1**。本补丁的离线错误脱敏测试、`vp check`、`ready` 和双端真实 OIDC 浏览器专项**均待修复后 Windows 复验**。浏览器窗口自动关闭本身不是故障，不应修改为保留有效登录会话。
- **证据**：维护者 2026-11-16 真实 OIDC 浏览器失败日志、PR #58、`scripts/test-project-browser-oidc.mjs`、`scripts/test-project-browser-oidc.cases.mjs`、`docs/VALIDATION.md`。

### E-025 · CDP 页面快照再次引用 Node 模块作用域 helper（第三十四批第三小批）

- **现象**：维护者 Windows 完成 `test:projects:oidc:config` **10/10**、`vp check` **328 文件格式正确/183 受检零错误** 和完整 `pnpm run ready` **544/544 单测、49/49 E2E、退出码 0**。在真实 `test:projects:oidc:browser` 中 Keycloak 登录、React 工程列表/分页及其 UI 比对已完成，随后在“React：正在验证临时 IndexedDB 草稿保存与自动保存”阶段报“浏览器页面操作失败：页面脚本引用异常”，专项退出码 **1**；Vue 尚未测试。
- **已确认根因**：`ChromeSession.evaluate(action)` 只把 `action.toString()` 发送到浏览器环境；`stateInPage()` 调用了只在 Node.js 模块中定义的 `readBrowserDraftsInPage()`。浏览器执行该独立函数时查不到模块闭包中的 helper，必然触发 `ReferenceError`。这是 **E-002 跨执行上下文错误的再次发生**，不涉及 OIDC 登录、前端 IndexedDB 模型或实际授权工程数据。浏览器失败后自动关闭属于临时 Profile 安全清理。
- **修复**：将 `stateInPage` 限定为自包含的 DOM/UI 状态函数；新增 `inspectStudioState(session)`，分别通过独立 CDP `evaluate` 执行 `stateInPage` 和 `readBrowserDraftsInPage`，仅在 Node 层合并已用于断言的画布/草稿摘要。四个状态快照断言均复用该入口，不改业务 API、Schema、OAuth、TLS、数据库或页面组件。
- **避免**：使用 `function.toString()` 的 CDP 代码边界必须逐一审核函数引用，不允许引用 Node 模块 helper 或局部闭包；涉及多段页面执行时在 Node 层组合结果，并用模拟 `session.evaluate` 的单元用例检查被序列化的函数名称与独立性。
- **验证**：补充 1 项离线回归，预计离线总数由 **10 增至 11**；修复前日志显示完整质量链通过但独立浏览器专项退出码 1。**修复后的 Windows `test:projects:oidc:config`、`vp check`、完整 `ready`、真实 React/Vue OIDC 浏览器专项尚未执行，不能宣称通过**。
- **证据**：维护者 2026-11-16 浏览器专项原始日志、PR #58、`scripts/test-project-browser-oidc.mjs`、`scripts/test-project-browser-oidc.cases.mjs`、`docs/VALIDATION.md`。

### E-026 · 模拟版本冲突的旧提示被当作后续确认载入失败（第三十四批第三小批）

- **现象**：维护者 2026-11-16 Windows 完整 `ready` 再次通过：544/544 单元测试、49/49 HTTP E2E、离线工程浏览器安全检查 11/11、退出码 0。真实 OIDC 浏览器已通过 React 登录、授权工程摘要、分页、IndexedDB 草稿保存、自动保存、取消载入和模拟远端水位冲突；进入“React：正在验证确认载入与 CAS 基线”后，抛出“浏览器页面操作失败：服务器工程载入阶段返回受控错误”，退出码 1。Vue 尚未开始。
- **根因分析**：`openProjectInPage` 每次点击后立即读取 `[aria-label="服务端工程版本"] [role="alert"]`，若存在错误便直接判失败；上一步模拟冲突故意产生的“服务端工程版本已更新”仍显示在页面中，而 React/Vue 的 `runServerAction` 只会在**下一次操作开始时**异步清空错误。故这一实现存在把前次错误误判成新请求结果的竞态。**这与实际症状吻合；由于原日志没有包含确认载入请求的最终结果，不能据此断言服务端确认载入必然成功。**
- **修复**：在点击确认前记录现有错误文案；新操作开始后，只有观察到本次“正在处理工程版本”或错误内容变化，才允许将非冲突错误作为本次失败；上次残留错误不再立刻终止。成功仍必须经历真实确认提示并匹配“CAS 基线已建立”，遇到本次真实错误仍拒绝。新增 2 项离线测试，覆盖**旧错误残留后新操作成功**与**新请求确实失败时仍失败**；保留双框架和自动保存/草稿哈希原断言。
- **避免**：E2E 连续执行“预期失败 → 成功”时，应区分前一操作 UI 错误与新请求的可观察状态。先等待业务操作开始/完成，不用“页面已有错误节点”直接判定新操作失败；须有反向回归证明真正失败不会被吞没。
- **验证**：修复前维护者实测 `test:projects:oidc:config` **11/11**、`vp check` **328/183 零告警**、`docs:check` **86 Markdown**、完整 `ready` **退出码 0**，但交互式浏览器专项 **退出码 1**。本补丁离线测试预计 **13 项**；**修复后的 Windows 离线/浏览器与质量链尚未执行，不能声称已通过**。
- **证据**：2026-11-16 维护者浏览器专项日志、PR #58、`scripts/test-project-browser-oidc.mjs`、`scripts/test-project-browser-oidc.cases.mjs` 和本仓库 `StudioPage.tsx`、`StudioPage.vue` 的 `runServerAction`。

> **2026-11-17 结案补录（E-023 至 E-026）**：上述各错误段落保留发生时的原始“待复验”描述作为历史证据，并非当前仍未修复。维护者在 PR #58 的最终 Windows 验收中确认离线 OIDC 浏览器测试 **13/13**、`vp check` **328 格式文件/183 受检文件零告警**、完整 `ready` **544/544 单测、49/49 HTTP E2E、退出码 0**；React/Vue 真实 OIDC 浏览器专项分别完成身份、草稿、取消载入、模拟冲突与确认载入，退出码 **0**。PR #58 已按维护者授权 Squash 合并至 `main@d95ee4d15bec64a047c519fde7b5f98b837cca05`。有数据的第二页与真实不同主体 PostgreSQL 并发 CAS 仍待第四小批独立专项，不属于 E-023 至 E-026 的历史问题未关闭。

### E-027 · HTTP 状态码数组排序缺少数值比较器（第三十四批第五小批）

- **现象**：2026-11-17 维护者 Windows 执行 `vp check --fix`，`apps/server/test/projects-cas-cookie-http.db-spec.ts` 新增的双 Cookie HTTP CAS 测试断言触发 `typescript(require-array-sort-compare)`；当次 184 个受检文件 **0 错误 / 1 警告**，格式化虽完成但不能视为零警告通过。
- **根因**：新增断言直接调用 `responses.map((response) => response.status).sort()`，省略了数值比较函数；JavaScript 默认的 `sort()` 基于字符串排序规则，且不符合仓库现有 TypeScript Lint 约束。这里测试预期是两个 HTTP 数值状态码恰好为 201 与 409。
- **修复**：仅在该断言中使用 `.sort((left, right) => left - right)`，不更改两个会话、CSRF、ACL、CAS、数据库和审计的测试语义。保留明确的 `expect(...).toEqual([201, 409])` 与成功/失败请求的独立断言。
- **避免**：数组为数值型状态码、修订号或时间戳时，在新增测试和业务代码中使用显式比较器；提交前先运行无 `--fix` 的 `vp check` 并确认零警告，再执行真实 HTTP/数据库回归，不把“自动格式化完成”当作 Lint 通过。
- **验证**：维护者在修复后提供的 Windows 日志确认 `vp check` **329 个格式文件正确、184 个受检文件零警告/Lint/类型错误**，OIDC 离线安全测试 **18/18**，完整 `pnpm run ready` 中单元测试 **544/544**、服务端 E2E **49/49**、React/Vue/NestJS 构建完成、质量链退出码 **0**；另以本机独立 PostgreSQL 运行 `pnpm run test:db`，**4/4 文件、29/29 用例通过，退出码 0**。本次文档追加提交后的 `docs:check` 需独立复核；上述结论只对应维护者提交日志时的测试候选代码。
- **证据**：PR #60、修复提交 `017aaa22729e987720a09d865726c8edcabff839`、`apps/server/test/projects-cas-cookie-http.db-spec.ts`、维护者 2026-11-17 Windows `vp check --fix` / `vp check` / `ready` / `test:db` 日志，以及 `docs/VALIDATION.md`。

### E-028 · 真实双 Keycloak 验收脚本保留三个未使用模块常量（第三十四批第六小批）

- **现象**：2026-11-17 维护者 Windows 运行 `vp check --fix` 时，`scripts/test-oidc-dual-cas.mjs` 的 `PROJECT_NAME`、`CSRF_NAME`、`CSRF_PATTERN` 触发 **3 条 `eslint(no-unused-vars)` 警告、0 错误**，自动格式化完成但不得算作代码检查通过。
- **根因**：浏览器 CDP 的 `function.toString()` 执行要求函数自包含，页面内已使用相应固定字符串/正则；模块顶部残留的三个常量并未被任何 Node 代码引用。
- **修复**：仅删除三个未使用常量声明，不调整 OIDC、CSRF、同源请求、CAS、ACL、数据写入和既有离线断言，见 PR #61 提交 `0b7b57837b91921eeaae579e6ad440b292de1796`。
- **避免**：新写页面注入函数或测试脚本时，逐一核对模块级常量是否真正被引用；提交前运行不带 `--fix` 的 `vp check`，不能把格式化完成视为零警告。
- **验证**：维护者后续 Windows `vp check` **331 文件格式正确、186 受检文件零警告/Lint/类型错误**；`test:oidc:dual:config` **11/11**、`docs:check` **86 个 Markdown**、`pnpm run ready` **544/544 单元测试、49/49 服务端 E2E，退出码 0**。这些是本次新增身份提示改动**之前**的代码候选验收，不代表最新 HEAD 已复验。
- **证据**：PR #61、维护者 2026-11-17 Windows `vp check --fix` 与完整 `ready` 日志、`docs/VALIDATION.md`。

### E-029 · 双主体预检把同主体与跨租户误用合并为同一诊断（第三十四批第六小批）

- **现象**：2026-11-17 维护者在本机真实 Keycloak Lab 分别执行 `test:oidc:dual:preflight` 与显式 `test:oidc:dual:cas`，均在两次登录之后输出“**两次登录必须属于同一可信租户的不同主体**”，退出码均为 **1**。第一轮输出没有区分两窗口最终是同一本地主体还是分属不同租户；无法根据该日志断言具体是哪一种。
- **根因**：`requireDifferentSubjects` 用一个 `if (first.tenantId !== second.tenantId || first.subjectId === second.subjectId)` 对两个不同的合法性条件抛出相同中文消息。该保护本身按设计拒绝不合格主体，问题在于不够明确的可执行诊断，不是 HTTP CAS 或 PostgreSQL 已验证失败。
- **修复候选**：保持两项身份约束完全不变，分别输出固定的中文失败类别——“**两次登录所属租户不一致，请核对第二位测试用户的本机身份预绑定**”和“**两次登录映射到同一本地主体，第二个浏览器须使用另一位已预绑定的测试用户**”；加入安全错误白名单与离线回归，并在第二个浏览器登录前提示必须使用不同测试账号。**不打印租户、主体 ID、Keycloak UUID、Cookie、Token 或用户凭据**。
- **避免**：真实 OIDC 多主体测试必须区分“同主体”“不同租户”“身份无效”三种拒绝类别；只核对分类，不从脱敏错误推断外部用户具体身份。登录失败不能通过改 ACL、静默合并租户或复用同一账号绕过；第二位测试用户必须经受控本机工具预绑定到第一位所在租户的独立本地主体。
- **验证**：维护者在诊断修复前的 `test:oidc:dual:config` **11/11**、`vp check` 零警告、`ready` 退出码 0，但真实 `preflight` 和 `cas` 退出码均为 1。**修改后的离线、质量链和真实双登录尚未在 Windows 重新执行，不得标为通过；专用工程 CAS 的 201/409 尚无本小批真实验收证据**。
- **证据**：PR #61、`scripts/test-oidc-dual-cas.mjs`、`scripts/test-oidc-dual-cas.cases.mjs`、维护者原始 Windows 两条预检失败日志、`docs/VALIDATION.md`。

> **2026-11-17 结案补录（E-029）**：上文“尚待 Windows 复验”保留为错误发生和修复候选时的历史状态，不再是本专项的最新结论。维护者已用两个不同的 Keycloak 账号在独立隔离浏览器分别执行 `test:oidc:dual:preflight` 与 `test:oidc:dual:cas`，**两条命令退出码均为 0**；真实 BFF 身份为同租户不同主体，CAS 实际返回 **201＋409**，最终修订号 2、成功版本和审计操作者一致。修复后的最新文档 HEAD 的 `vp check` / `docs:check` / 完整 `ready` 以及本地提交 SHA 对照仍待补证；成功的交互式浏览器专项不等于整个新 HEAD 的所有质量检查通过。

### E-030 · ACL 测试 Mock 将 DELETE RETURNING 误归类为 SELECT（第三十四批第十小批）

- **现象**：候选脚本 `test-oidc-real-acl-revocation.cases.mjs` 新增 8 项离线测试后，协作端对真实脚本函数和相应测试以 V8 模拟运行，首次得到 **7/8**；“撤权只删除全新专用工程的第二主体三项固定 ACL”失败并返回安全诊断“专用工程权限撤销失败，必须核对定向 ACL”。**这不是 Windows Node `--test` 日志，也未调用真实 PostgreSQL。**
- **根因**：新数据库 Mock 先检查 `sql.includes("FROM public.scada_project_grants")`，而真实 SQL `DELETE FROM public.scada_project_grants … RETURNING permission` 同时包含这个子串，优先命中 SELECT 分支并错误返回已有授权数据；随后 `RETURNING permission` 校验按设计拒绝。根因属于**测试夹具 SQL 匹配次序**，不是真实数据库撤权代码已通过或已失败。
- **修复**：仅将 Mock 中 `sql.startsWith("DELETE FROM public.scada_project_grants")` 的匹配放到 `includes("FROM public.scada_project_grants")` 之前；真实串行化事务、工程前缀/主体/首版/三项权限保护、回滚与单元断言保持不变。
- **避免**：SQL 模拟测试若采用包含子串匹配，先处理有副作用的准确语句类型（DELETE/INSERT/UPDATE），后处理 SELECT；对 `DELETE … RETURNING` 必须断言返回的字段结构，并检查调用参数只命中随机专用工程和第二主体。不要为使测试通过修改生产 SQL 权限约束。
- **验证**：同一协作 V8 模拟条件复验 **8/8**；当前仅为非 Node/非 PostgreSQL 的候选自检，Windows `pnpm run test:oidc:revoke:config`、`vp check`、`ready` 与真实 Lab 撤权专项**均待维护者执行**，不得声明验收通过。
- **证据**：`scripts/test-oidc-real-acl-revocation.cases.mjs`、`scripts/test-oidc-real-acl-revocation.mjs`、`docs/VALIDATION.md`。

### E-031 · React 标签页恢复监听使用可变闭包标记与重复类型守卫（第三十四批第十一小批）

- **现象**：2026-11-17 维护者在 Windows 执行 `vp check --fix`，`apps/web-react/src/studio/StudioPage.tsx` 报 **1 条 React Compiler 警告** `react(immutability): Cannot reassign variable after render completes`（原第 1111 行）及 **1 条 TypeScript TS2339 错误** `Property 'kind' does not exist on type 'never'`（原第 1097 行）。检查涉及 188 个文件；**仅格式化步骤完成，Lint/类型检查失败**，不能记为已验收。
- **根因**：`useEffect` 内的 `let active = true` 在返回的 cleanup 中被重赋值，违反 React Compiler 的闭包不可变约束。后续同一错误对象已经通过 `error instanceof ScadaApiError` 收窄，却在 `(isScadaAccessRejection(error) || error.kind === "conflict")` 中重复调用返回 `error is ScadaApiError` 的类型谓词；在 `||` 的右分支，TypeScript 将其错误地视为不可能继续访问 `kind` 的 `never`。这两处均源于本小批新增的 React 页面恢复校验，不属于 Vue 或服务端权限失败。
- **最小修复**：将 Effect 生命周期变量改为 `const lifecycle = new AbortController()`，异步错误处理使用 `lifecycle.signal.aborted` 避免卸载后更新；cleanup 执行 `lifecycle.abort()` 并保持原有事件移除。提前以 `accessRejected` 和 `revisionConflict` 两个布尔值单次计算原有拒绝与冲突条件，在后续 UI 分支复用，避免条件表达式再次执行类型谓词。401/403/404、409、网络失败、SVG/IndexedDB 草稿保护以及跨框架契约全部不变。
- **避免**：React Compiler 启用时，Effect cleanup 不重赋值渲染期间捕获的普通 `let`，优先用可取消信号/受控 Ref 表达生命周期。类型谓词返回宽泛 `ScadaApiError` 时，不要在已收窄到同一类型的 `&&`/`||` 右分支再次调用该谓词并直接读取对象属性；先独立计算可复用的拒绝分类或使用真正可判别的子类型。不要通过禁用 Lint 或 `any` 绕过。
- **验证**：GitHub 候选提交 `e5bddb6c98682130fc80841368466fa1aacccb51` 只修改 React Studio 对应逻辑；协作容器 TypeScript **5.8.3** 对等价类型收窄最小片段执行 `tsc --noEmit --strict` **无错误**。**仓库实际 TypeScript 6、`vp check`、`test:unit`、`docs:check`、`ready` 和 React/Vue 真实浏览器恢复专项尚待 Windows 复验**；不得将该片段检查描述为整体零告警通过。
- **证据**：维护者 2026-11-17 的 `vp check --fix` 原始错误日志、PR #66、`apps/web-react/src/studio/StudioPage.tsx`、`docs/VALIDATION.md`。

### E-032 · 浏览器工程载入测试将旧错误跨忙碌阶段误判为新请求失败的风险（第三十四批第十四小批）

- **现象**：2026-11-17 维护者 Windows `test:projects:oidc:config` 28/28、`vp check` 333 个格式文件及 188 个受检文件零告警、完整 `ready` 566/566 单测及 49/49 HTTP E2E 通过。但交互式 `test:projects:oidc:save:browser`：React 409/401/503 三种延迟保存拒绝均通过，Vue 在“取消载入与画布保护”报“服务器工程载入阶段返回受控错误（确认前）”，**专项退出码 1**。
- **确认的代码问题**：`openProjectInPage` 一旦观察过 Busy，便在 Busy 结束后对任意仍可见的错误节点判失败，未确认该错误是否来自本轮操作。若原有错误节点没有及时清空，可能重现 E-026 的历史误报。**目前日志尚不能证明维护者此次 Vue 失败就是旧错误引起**，真实 HTTP/身份/快照错误类别仍待复测。
- **最小修复候选**：要求新错误与点击前不同，或实际观测到旧错误已清除后又出现；否则不将旧节点当成当前失败。保持确认对话框、CAS 状态与超时断言不放松。新增仅固定七类的中文错误类别白名单，可定位身份、授权、冲突、快照、网络、服务和协议问题而不输出敏感正文。
- **避免**：连续“故障模拟 → 恢复操作”或跨 React/Vue Origin 时，既要观察当前操作实际开始，也要区分旧错误残留；测试不能因为上一个动作留下错误就提前宣告当前动作失败。新错误即使与旧错误文本相同，观察到清空后再次出现时仍必须失败；不可通过自动重试、屏蔽真实错误或输出原始页面异常绕过。
- **验证**：新增三项离线回归，目标 `test:projects:oidc:config` **31/31**；协作端对实际修改的页面函数进行 V8 三分支时序模拟，通过旧错误取消、重新出现冲突拒绝及新身份错误分类，**不等于 Node/Chrome/Keycloak 验收**。Windows `vp check`、`ready` 和真实双框架浏览器专项修复后**均待复验**。
- **证据**：维护者 2026-11-17 Windows 原始日志、PR #69、`scripts/test-project-browser-oidc.mjs`、`scripts/test-project-browser-oidc.cases.mjs` 和 `docs/VALIDATION.md`。

### E-033 · 新增脱敏错误单测与已有安全回退文案相冲突（第三十四批第十四小批）

- **现象**：2026-11-17 维护者 Windows `pnpm run test:projects:oidc:config` 31 项中 **30 通过、1 失败**；失败位置为“工程载入诊断只允许固定阶段和类别，不返回真实页面正文”。实际 `describeProjectBrowserFailure(error)` 对不在白名单中的 `pageDiagnostic` 返回“浏览器页面操作失败，请检查当前 Studio 状态”，而新增用例期望“浏览器安全回归断言失败，检查终端测试条件及真实页面状态”。同次 `vp check` 333 文件/188 受检零警告，`ready` 在相同离线用例处提前退出码 **1**。
- **确认的根因**：原有“页面安全诊断不得输出任意未知错误内容”回归明确把未知 `pageDiagnostic` 脱敏为固定页面操作消息；新增用例没有复用该既有契约，错误地把“不认识的顶层异常”与“已识别页面操作异常但诊断类别未知”两种路径混为一谈。两条输出均为固定中文安全消息，故这不是敏感信息实际泄漏。
- **最小修复**：仅将新增断言的期望修为既有回退消息，保留完整白名单、含敏感文本的负向用例、固定分类和未知消息的强制脱敏。另将浏览器 `verifyStudio` 的 React/Vue BFF 身份布尔检查失败改为两条精确固定中文诊断，以便区分该阶段与页面脚本/工程保存；仍必须认证有效才能继续，不自动登录、不伪造身份或绕过 ACL。
- **避免**：新增测试复用已有安全诊断逻辑时，必须先阅读相邻的正向与负向回归，区分“顶层未知错误”和“已知外层错误下的未知诊断”；精确匹配实际契约，不为了让某一新用例通过而放宽全局脱敏策略。身份读取失败只能输出固定阶段和类别，不能打印页面原始错误或 Cookie。
- **验证**：维护者提供的原始 **30/31、`ready` 退出码 1** 为修复前证据；协作端已对最小调整后的真实脱敏函数做 V8 分支验证，安全白名单与固定回退结果相符，**尚未执行 Windows Node 31/31、完整 `ready` 或真实 Vue 浏览器专项**。原始浏览器第二次失败发生在 Vue “真实 BFF 会话与授权工程列表”阶段，尚不能仅凭通用报错推断具体 HTTP 失败根因。
- **证据**：PR #69、维护者 2026-11-17 第二轮 Windows CLI 输出、`scripts/test-project-browser-oidc.mjs`、`scripts/test-project-browser-oidc.cases.mjs` 与 `docs/VALIDATION.md`。

### E-034 · 浏览器专项的阶段超时被统一脱敏为无法定位的通用消息（第三十四批第十四小批）

- **现象**：维护者 2026-11-17 Windows `pnpm run test:projects:oidc:save:browser` 第三轮专项在 React 完成真实 OIDC 登录、授权工程、草稿、取消/冲突与确认载入后，打印 409、401、503 延迟保存场景开始提示；在 React 503 开始消息之后、Vue 开始之前报告“浏览器登录或 Studio 页面未达到预期状态，请检查隔离 Lab、登录与服务端工程”，**退出码 1**。该日志不能证明 React 503 已通过，具体等待阶段和真实错误原因尚未确定。
- **确认的代码问题**：`waitFor` 在超时抛出含测试阶段标签的固定中文错误，但 `describeProjectBrowserFailure` 把所有以“未达到预期状态”结尾的情况归为同一句通用失败，丢失了定位唯一版本 POST、保存 Busy/Disabled、合成响应后 UI 恢复或工程基线重新载入的能力。仅靠场景开始的日志无法证明各场景通过。
- **最小修复候选**：针对 React/Vue 两种固定框架与 401/409/503 三种固定模拟状态加入严格白名单诊断：在两段保存等待超时后只读取浏览器返回的命中计数及 Busy/Disabled/hasError 布尔状态，映射为有限中文类别；针对既有基线等待只允许两个具体固定标签。禁止输出项目 ID、身份、Cookie、Token、URL、异常正文或堆栈，拒绝附加敏感字段的伪造诊断。**不改变** 503 必须保留 CAS、401/409 必须失效 CAS、所有工程写入隔离等质量断言。
- **避免**：CDP E2E 多阶段异步测试中，一切“未达到预期状态”不能不加区别地丢失安全阶段；与其延长超时或掩盖异常，应以固定白名单暴露阶段，并在独立离线单测验证未知信息仍被脱敏。打印“开始测试”不是“通过测试”。
- **验证**：新增 2 项 Node 离线测试，预期 `test:projects:oidc:config` 由 **31/31 目标**增至 **33/33 目标**，协作端使用实际仓库函数在 V8 中验证安全类别与敏感附加内容拒绝、两份脚本均通过 V8 语法解析；**Windows Node、真实 `ready`、Chrome/Keycloak 双框架浏览器均需维护者重新执行**。原始 React 503 具体故障仍待新固定类别证据。
- **证据**：维护者 2026-11-17 第三轮 Windows 专项退出码 1、PR #69、`scripts/test-project-browser-oidc.mjs`、`scripts/test-project-browser-oidc.cases.mjs`、`docs/VALIDATION.md`。

### E-035 · Vue 保存 409 后共享 CAS 基线已清空但响应式展示未同步（第三十四批第十四小批）

- **现象**：维护者 Windows OIDC 浏览器离线安全测试 **32/33**（唯一失败是带 `；secret` 的未知超时诊断期望错误，实际仍安全脱敏）；独立双框架保存专项 **退出码 1**。React 409/401/503 均通过真实 UI 的延迟 POST 挂起与合成错误释放；Vue 通过真实 BFF、工程列表和确认载入，在 409 合成响应已释放后出现通用断言失败，**不能宣称双框架通过**。
- **确认的代码问题**：共享 `saveDocument` 对版本冲突 409 清空内部 CAS 基线；React 在渲染时直接调用 `serverSession.getBaselineRevision`，Vue 显示 `serverBaselineRevision` 响应式副本。Vue `runServerAction` 的 409 保存失败分支原先仅记录 `serverError`，而不更新 `serverBaselineRevision`，因此 UI 可能继续显示旧修订号。这个不同步问题通过代码核对成立，与浏览器日志吻合；但原始错误被通用脱敏，不能独立证明它是唯一失败的断言。
- **最小修复**：只在 Vue“保存服务端工程”操作失败时，从当前工程的共享 Session 读取 CAS 并同步响应式状态；保证 409 显示未建立、503 继续保留、401 依旧清理，不改共享存储或服务端接口。对新增离线测试仅对齐已有未知错误安全回退文案，不能放行 `secret` 附加内容。浏览器已有 CAS 断言原样保留，新增固定“Vue 延迟保存 409：CAS 基线状态不符合预期”安全诊断和相邻正反向单元断言。
- **避免**：跨框架共享会话状态发生变更时，React 直接读取共享对象与 Vue 单独缓存 `ref` 的视图必须同步验证，尤其是在拒绝/冲突的异常路径。不能只测试成功保存与权限撤销；模拟拒绝后需同时核对共享内部基线与 UI 状态。新增脱敏负向断言要核对真实安全回退文案，不按相似描述推断。
- **验证边界**：协作端完成源码静态比较、V8 语法解析与诊断函数固定分支模拟；本次未实际运行 Windows `test:projects:oidc:config`（目标 33/33）、`vp check`、`docs:check`、`ready` 或真实双框架浏览器。旧日志仍是 **32/33、浏览器退出码 1**，不得将修复候选当作已经验收通过。
- **证据**：维护者第四次 Windows 两段原始日志、PR #69、`apps/web-vue/src/studio/StudioPage.vue`、`packages/api-client/src/studio-session.ts`、`scripts/test-project-browser-oidc.mjs`、`scripts/test-project-browser-oidc.cases.mjs`、`docs/VALIDATION.md`。

> **2026-11-17 E-032 至 E-035 结案补录**：保留上述历史失败与候选阶段描述作为证据，不再将其误读为 PR #69 最新状态。维护者 Windows 最新回归 `pnpm run test:projects:oidc:config` **33/33**、`vp check` **333 格式文件/188 受检零告警**、`docs:check` **86 份**、完整 `ready` 已执行至末尾且非零断言未触发（566/566 单测、49/49 HTTP E2E、双框架及服务端构建）。**React/Vue 真实浏览器均完成合成延迟保存 409/401/503**，`test:projects:oidc:save:browser` PowerShell 明确退出码 **0**，测试期间所有工程写请求均在浏览器端阻断。Vue 409 的 `serverBaselineRevision` 与共享 CAS 同步回归得到实际验证；未知错误附带敏感正文仍由严格安全白名单拒绝。日志未给出本地 Git HEAD，新增结案文档提交后也尚未重跑 `ready`；合成 POST 拒绝**不代表**真实 PostgreSQL 写入后回包、跨标签竞态或工业设备安全已验收。

### E-036 · 异步工程快照工厂的 Promise 误传给 Vitest 同步 Mock 值（第三十四批第十五小批）

- **现象**：维护者 2026-11-17 Windows 执行 `vp check --fix`，`packages/api-client/test/studio-session.test.ts:676` 报 **TS2740**：`Promise<ProjectSnapshot>` 缺少 `ProjectSnapshot` 的 `formatVersion`、`projectId`、`revision` 等字段。188 个文件内 1 个类型错误、0 警告，格式化完成但检查未通过。
- **已确认原因**：当前 `packages/core/src/project-snapshot.ts` 将 `createProjectSnapshot` 声明为 `async (...): Promise<ProjectSnapshot>`，内部还计算 SHA-256 摘要；新增客户端用例直接传入 `api.appendVersion.mockResolvedValueOnce(createProjectSnapshot(...))`。Vitest 的 `mockResolvedValueOnce` 期望 Mock 方法解析后的 `ProjectSnapshot`，不能把工厂 Promise 当作快照对象。
- **最小修复**：只在已有 `async it` 中使用 `mockResolvedValueOnce(await createProjectSnapshot(...))`。保留真实快照与 SHA-256 校验，不用 `as ProjectSnapshot`、`any`、禁用类型检查或替代伪造对象，不改变生产代码及隔离数据库测试。
- **防复发**：使用异步 Core 工厂准备 Vitest Mock 返回值前，先核对工厂签名；`mockResolvedValueOnce` 传已解析的值，需要延迟计算或异步拒绝则用符合接口签名的 `mockImplementationOnce`。不能从函数名推断返回同步对象；提交前应对新增测试运行真实 `vp check` 和对应单测。
- **验证边界**：维护者原始 **TS2740 失败** 已确认；PR #70 的修复表达式与 Core 异步签名经静态复核，**修复后 Windows TypeScript 6、`vp check`、共享会话 31/31、`ready` 和隔离 PostgreSQL `test:db` 均未重新实测**，不得标为通过。
- **证据**：维护者原始 Windows `vp check --fix` 日志、PR #70、`packages/core/src/project-snapshot.ts`、`packages/api-client/test/studio-session.test.ts`、`docs/VALIDATION.md`。

### E-037 · SSE 故障代理使用随机禁用 HTTP 端口导致 Node Fetch 拒绝（第三十四批第十五小批）

- **现象**：维护者 2026-11-17 Windows 在隔离 PostgreSQL 专项 **32/32、退出码 0**，单元测试 **567/567**、`vp check` **333 格式文件/188 受检零告警** 后运行完整 `pnpm run ready`；SSE 客户端 **8/8** 通过，随后 `scripts/sse-fault-proxy.test.mjs` **4 项中 2 失败**，两项分别是普通 HTTP 透传和双 SSE 订阅，错误 `TypeError: fetch failed`、内部 `Error: bad port`；Keep-Alive `node:http` 用例通过，`ready` **实际退出码 1**。
- **原因与证据边界**：故障代理用 `server.listen(0, "127.0.0.1")` 从 OS 临时端口池选取任意监听端口；测试用全局 `fetch(new URL("...", proxy.url))` 请求代理。WHATWG Fetch 标准会屏蔽一些端口（如 6000、6667、10080），Node 内置 Fetch 同样可能返回 `bad port`；`node:http` 不受相同 Fetch 端口阻止，因此症状高度吻合。**用户日志没有给出实际绑定端口号，不能确定是哪一个端口**；不将该推断当作已观测的精确端口。
- **最小修复**：保持代理只绑定 `127.0.0.1`、仍严格拒绝非本机或非 HTTP 目标；随机监听只从明确避开所有已知 Fetch 禁用端口的 **20000～49151** 高端口范围选择，遇到 `EADDRINUSE` 或 Windows `EACCES` 最多重新尝试 32 次，资源与连接关闭流程不变。原 SSE 四项测试的 `withOrigin` 夹具增加端口范围断言；保留 Fetch 请求、真实 TCP 静默阻断、Keep-Alive 复用、连接回收测试。
- **防复发**：测试代理或临时浏览器服务不能假设 `listen(0)` 选择的端口一定允许浏览器/Fetch 访问。随机端口应满足协议客户端的安全限制并覆盖端口占用重试；不要用绕过浏览器禁用端口、关闭认证/TLS、改用不安全生产端口或删测试来掩盖。遇到随机端口失败先区分 `fetch` 的 `bad port`、TCP 拒绝和 SSE 协议失败，避免错修业务逻辑。
- **验证**：修复前维护者实测 `test:sse:fault:unit` 在 `ready` 中 **2/4**、`ready` 退出码 **1**；当前 GitHub 代码补丁只经静态核对，**修复后 Windows `test:sse:fault:unit`、`vp check`、`docs:check` 及完整 `ready` 均待复验**。此前同一分支 `test:db` **32/32，退出码 0**，不代表新代理补丁已经验证通过。
- **证据**：维护者 Windows 原始 SSE `bad port` 错误日志、PR #70、`scripts/sse-fault-proxy.mjs`、`scripts/sse-fault-proxy.test.mjs`、`docs/VALIDATION.md`。

> **2026-11-17 · E-036 / E-037 最终 Windows 结案补录**：历史段落中的“尚待复验”仅描述候选阶段。维护者已在 Windows 通过异步快照 Mock 修复后的 `vp check` **333/188 零告警错误**、共享会话 **31/31** 与全量 Vitest **567/567**、SSE 故障代理独立 **4/4** 及完整 `pnpm run ready` **退出码 0**（包含 OIDC 浏览器离线安全 33/33、NestJS HTTP E2E 49/49 和双框架/服务端构建）。此前独立真实 PostgreSQL `test:db` 也已 **32/32、退出码 0**。E-036 的 Promise/Mock 类型错误与 E-037 的故障代理 Fetch `bad port` 均有实测通过证据；未记录随机禁用端口具体数值，不推断 Windows 测试精确 Git HEAD。新结案文档提交本身未重新执行 Windows 质量链，PR #70 仍需维护者明确授权后才可合并。

### E-038 · 未提供执行记录却在 PR 描述中声称协作环境冒烟 20 次（第三十四批第十六小批）

- **现象**：PR #71 初稿描述写有“Node 22 的 `Response.clone().json()` 延迟解析机制在隔离容器重复 20 次基础冒烟通过”，但当前可核对的协作记录**没有该 Node 命令、原始运行输出或退出码**。此类说法不得进入验收统计。
- **原因**：把候选机制的分析或静态核对误写成已经实际运行的多次冒烟结果，没有逐项检查工具调用证据。
- **修正**：从 PR #71 验收复选框撤去这一条未证实的 20/20 成功断言，改为仅记录维护者 Windows 真正执行的 `test:oidc:dual:config` **16/16**、独立真实 `test:oidc:dual:late` **退出码 0**、`vp check` 和完整 `ready` **退出码 0**。明确区分仓库真实测试、静态检查、机制推断。
- **防复发**：每一项“已运行、N/N 通过、退出码 0”均须有对应实际命令、输出和执行位置；仅查看源码、用模型推理或假设测试能够成功时必须注明“尚未执行”，不能伪造试验次数。用户日志没有 `git rev-parse HEAD` 时亦不得将通过证据绑定到具体 SHA。
- **验证与边界**：维护者实际 Windows 日志已提供上述质量链及双浏览器成功记录；本次仅更正文档历史表述，**没有补跑此前所称协作容器 20 次测试**。当前文档新增提交尚未重新执行 `docs:check` / `ready`。
- **证据**：PR #71 初稿及后续验收正文、2026-11-17 维护者 Windows PowerShell 日志、`docs/VALIDATION.md`。

### E-039 · 真实 Studio 浏览器测试初稿未复用严格工程前缀与 CDP 自包含约束（第三十四批第十七小批）

- **现象**：本批初稿新增的真实 Studio 迟到响应脚本使用了 `b34-studio-late-<UUID>` 前缀，而已存在的 `createCasProjectInPage` 和 `grantSecondSubject` 只允许 `b34-oidc-cas-<UUID>`；另一处页面注入函数 `armStudioRealLateInPage` 引用了 Node 模块作用域的 `PROJECT_PATTERN`。这两项在 GitHub 候选静态审查时发现，**没有真实浏览器执行失败日志**，不能记为 Windows 已发生的故障。
- **根因**：在复用既有严格安全辅助函数时未先对齐它们的工程 ID 契约，并在函数被 CDP `function.toString()` 独立序列化执行时误用模块作用域常量，再次触及 E-002 / E-025 的已知边界。
- **修正与防复发**：只改回既有的随机 `b34-oidc-cas-<UUID>` 测试工程前缀，将页面函数正则内联为自包含字面量；原创建/授权 SQL 白名单绝不放宽。新增 CDP 页面函数前逐一核对它实际运行的作用域和已有测试夹具权限约束。
- **验证边界**：候选源码静态语法检查及隔离 V8 Mock 中的单次 201 保留/释放、拒绝额外写入路径已核对，但新脚本的 Node 单元测试、Windows `vp check` / `ready` 与真实 Keycloak/PostgreSQL 浏览器仍待执行，不宣称综合测试通过。
- **证据**：本批分支初稿与修正提交、`scripts/test-oidc-studio-real-late.mjs`、`scripts/test-oidc-dual-cas.mjs`、`docs/VALIDATION.md`。

### E-040 · String.raw 生成 Markdown 时保留代码反引号转义（第三十四批第十七小批）

- **现象**：本批候选文档首次提交后在六份新增章节中出现多余的反斜杠加反引号，导致行内代码与 `powershell` 代码围栏不能按预期展示。由对 GitHub Blob 的静态检查发现，**没有维护者 Windows `docs:check` 失败日志**。
- **根因**：在 JavaScript `String.raw` 模板中为了包裹 Markdown 反引号添加转义字符，`String.raw` 会保留原始反斜杠，而不是将其移除。
- **修正与防复发**：仅在六份文档的第十七小批新增章节中把 `反斜杠＋反引号` 还原为合法 Markdown 反引号；不改历史记录。后续先检查实际生成的文件内容，核对代码围栏成对出现，不能只验证 JS 模板字符串本身能解析。
- **验证边界**：新增 HARNESS 章节含两组成对 PowerShell 代码围栏，新增文档不再含上述转义序列。完整仓库 `docs:check`、`vp check` 与 `ready` 仍需维护者 Windows 实际执行并提供退出码。
- **证据**：本批文档候选及修正提交、`docs/HARNESS.md`、`docs/VALIDATION.md`。

### E-041 · 真实 Studio 迟到 201 浏览器专项多个等待阶段复用同一通用错误（第三十四批第十七小批）

- **现象**：维护者 Windows 首次执行 `pnpm run test:oidc:dual:studio:late`，两位真实 Keycloak 主体登录、两个专用工程创建与授权、React Studio 确认载入及真实 201 到达/挂起均已输出成功阶段；紧接着报告“真实 Studio 迟到保存未达到受控状态”，专项退出码 **1**。该信息无法区分第二主体推进、释放旧 201、Studio 成功状态恢复、页面可见性、CAS 复核或过期保存拒绝中的具体失败点。
- **已确认的代码诊断缺陷**：新专项将 `releaseStudioRealLateInPage` 和多段 `waitFor` 都复用相同中文错误，且等待超时不输出阶段与状态摘要。**真实浏览器专项的确切失败阶段及底层原因仍待复测**；不能推断为 PostgreSQL CAS、React/Vue 生产 UI 或 BFF 已损坏。
- **最小修正**：新增 `waitForStudioState`，每个关键等待使用固定阶段名称；超时只输出经过白名单构造的页面状态枚举、POST/写入计数、Busy/Disabled、CAS 基线/摘要清除、错误提示与可见性布尔值。第二主体读取版本 2、追加 3 和旧 201 释放也增加固定阶段输出。禁止输出工程 ID、主体、Cookie、Token、数据库 URL、响应正文、原始异常或堆栈；所有失败仍然退出码 1，不放宽 CAS/CSRF/ACL/TLS/单次写入约束。
- **避免**：真实浏览器测试中不得让多个异步阶段共用同一“未达到预期状态”错误。每个等待都必须对应明确阶段，并在超时时只读回传足以区分状态的固定安全字段；开始日志不能代替完成日志。若现有证据只能定位到一个阶段，必须将根因标记为“待确认”，不猜测业务缺陷。
- **验证**：维护者已提供修正前 Windows 离线测试 **9/9**、`vp check` **335 文件/190 受检零警告错误**、`docs:check` **86** 份和完整 `ready` **退出码 0**；同次真实 Studio 专项**退出码 1**。新增阶段诊断候选已完成静态语法检查，**修正后的 Node 9/9、Windows `vp check` / `docs:check` / `ready` 与真实双框架 Lab 浏览器均待复验**。维护者日志未提供 `git rev-parse HEAD`，不能将前述成功结果绑定到某个 PR SHA。
- **证据**：维护者 2026-11-17 Windows 首轮真实 Studio 迟到 201 专项及完整质量链日志、PR #72、`scripts/test-oidc-studio-real-late.mjs`、`scripts/test-oidc-studio-real-late.cases.mjs`、`docs/VALIDATION.md`。

### E-042 · 双独立浏览器窗口下 Page.bringToFront 不能保证页面可见（第三十四批第十七小批）

- **现象**：维护者第二轮 Windows 真实 `test:oidc:dual:studio:late` 在 React Studio 完成真实版本 2 保存、第二主体真实读取版本 2、CAS 2→3 返回 HTTP 201、第一主体消费原始 201 并显示基线 2 后，停在“浏览器切换到可见状态”，诊断状态为 `phase=released`、`writeAttempts=1`、`baselineRevision=2`、`savedSecondVersion=true`、**`visible=false`**，专项退出码 **1**。后续水位复核和 Vue 流程没有执行。
- **已确认的测试假设缺陷**：原脚本仅执行 CDP `Page.bringToFront` 然后等待浏览器真正的 `document.visibilityState === "visible"`。CDP 该命令定义为“激活标签页”，不承诺把另一独立 Chrome/Edge 窗口从前台移走；实际 Windows 日志已证明它不足以满足当前可见性前置条件。**仍无法断言具体是遮挡、最小化、系统前台策略还是 Chromium 窗口生命周期造成隐藏**，不能据此判定生产 Studio、CAS 或 PostgreSQL 失败。
- **最小修复候选**：只对真实测试的**第二主体隔离窗口**调用 CDP `Browser.getWindowForTarget` 与 `Browser.setWindowBounds`；在第二主体读/写前恢复为 `normal`，在其追加版本 3 后、第一主体完成旧 201 消费后设为 `minimized`，再激活第一主体标签并严格等待真实 `visible === true`。仅允许 `normal/minimized` 两个窗口状态并校验有效窗口 ID；失败返回固定中文安全消息，不修改 `document.visibilityState`、不模拟可见事件、不移除后续真实 GET/CAS/画布/草稿/审计断言。
- **防复发**：跨两个独立浏览器 Profile 的 CDP 专项必须区分“激活标签页”和“操作系统窗口前台/可见”；可见性是需要真实观察的环境前置条件，绝不能用覆盖浏览器 DOM getter、强制派发隐藏状态下的 `visibilitychange` 或关闭 UI 校验来制造通过。浏览器窗口管理仅限测试临时 Profile，不依赖 Win32 外部提权或人工凭据。
- **验证边界**：第二轮真实浏览器失败日志及恢复前状态已确认；新增窗口切换函数和拒绝用例为**修复候选**。候选的 Windows Node 离线测试、`vp check`、`docs:check`、`ready` 与双框架真实 Lab 专项尚未复验。上轮通过的质量链退出码 0 不能覆盖本次新增代码；本次用户日志也未提供本地 Git HEAD。
- **证据**：PR #72、维护者第二轮 Windows 浏览器日志、`scripts/test-oidc-studio-real-late.mjs`、`scripts/test-oidc-studio-real-late.cases.mjs`、CDP 官方 `Page.bringToFront` 与 `Browser.setWindowBounds` 协议文档、`docs/VALIDATION.md`。

### E-043 · 真实 Studio CAS 恢复后本地数据比较仅返回笼统失败（第三十四批第十七小批）

- **现象**：维护者第三轮 Windows 真实 `test:oidc:dual:studio:late` 已通过 React 真实 HTTP 201 保存、第二主体 CAS 2→3、旧 201 交付和页面恢复可见；日志打印“Studio 页面已可见，触发服务端 CAS 只读复核”后，测试以“真实 Studio 迟到保存的本地数据发生变化”退出码 **1**。依据当前脚本执行顺序，CAS 复核必须已使旧基线与服务端头信息失效，之后再次点击保存必须进入受控错误状态且工程写入计数仍为 1，才会执行到最后一条本地比较；本轮未执行最终 SQL 三版审计和 Vue 流程。
- **已确认的测试诊断缺陷**：`requireUnchangedDocument` 将 SVG、自动保存开关、IndexedDB 草稿数量及整个原始草稿记录 JSON 哈希四项条件合并为一个异常，且未标记对比发生在哪个操作阶段。现有日志**不足以确认具体变化字段及其发生时间**；尤其不能推断是 IndexedDB 自动保存元数据变化、SVG 实际改变或生产 CAS 业务错误。
- **候选最小修复**：新增纯函数 `classifyStudioLocalDrift`，仅返回 `canvasChanged`、`autoSaveChanged`、`draftCountChanged`、`draftHashChanged` 四个布尔值；原任一不一致即失败的断言**完全保留**。为已有保存挂起、第二主体提交 3、旧 201 消费、CAS 只读复核、过期保存拒绝五个检查点逐一添加固定中文阶段，仅在失败时输出布尔分类，不输出 SVG、草稿记录、哈希、Cookie、Token、主体 ID 或 HTTP 正文。新增两个离线用例覆盖无变化与四类独立变化及敏感数据拒绝。
- **防复发**：保护性 E2E 断言应能判断变化的实际类别与首次发生阶段；没有具体证据前不得删除草稿哈希比较、忽略自动保存修订号、延迟无限等待或声称数据一定未改变。若下轮仅出现 `draftHashChanged=true`，需再区分 IndexedDB 记录正文与保存元数据，而不是直接放宽判断。
- **验证边界**：第三轮真实浏览器**退出码 1**为用户已提供证据；新增分类纯函数在隔离 V8 中以五种输入核对全为预期，但这**不是仓库 Node 测试或真实浏览器验证**。候选离线测试目标 **13/13**；最新补丁的 Windows `vp check`、`docs:check`、`ready` 及真实 Keycloak/PostgreSQL/React/Vue 专项都尚待实测。用户日志仍未附本地 Git HEAD。
- **证据**：PR #72、第三轮 Windows 真实 Studio 浏览器日志、`scripts/test-oidc-studio-real-late.mjs`、`scripts/test-oidc-studio-real-late.cases.mjs`、`docs/VALIDATION.md`。

### E-044 · Studio SVG 快照将随视口变化的辅助网格误当成工程内容（第三十四批第十七小批）

- **现象**：维护者第四轮 Windows `pnpm run test:oidc:dual:studio:late` 已完成 React 真正保存版本 2、第二主体真实追加版本 3、旧 201 交付及浏览器可见性恢复；CAS 只读复核后严格本地检查输出 `{"canvasChanged":true,"autoSaveChanged":false,"draftCountChanged":false,"draftHashChanged":false}`，专项**退出码 1**。后续 PostgreSQL 最终审计和 Vue 联合流程没有执行。
- **已确认的测试设计缺陷**：现有 `inspectStudioState` 使用 `.studio-svg.innerHTML` 代表整个画布，但 React/Vue 画布都在 SVG 内直接渲染 `fill="url(#scada-studio-grid)"` 的辅助网格矩形，`x/y/width/height` 与 `visibleRect` 绑定并可随真实窗口可见性/尺寸变化重新计算。原始 `innerHTML` 并非稳定的工程内容快照。**本轮变化是否确实仅由网格坐标引起尚待 Windows 复验**，不能据此认定生产数据已经损坏或完全无异常。
- **最小修复候选**：仅在第十七小批真实浏览器专项引入 `readStudioContentCanvasInPage`，克隆当前 SVG，精确移除**顶层、填充为 `url(#scada-studio-grid)` 的一个视口辅助网格 `rect`**。其他完整 SVG 内容，包括渲染 `image`、背景、边界、图元、命中层及辅助交互节点继续严格比较。缺失画布或重复视口网格安全失败。保留原 `classifyStudioLocalDrift` 的四项布尔输出、五个阶段对比以及 IndexedDB 草稿整记录 SHA-256、数量、自动保存状态、CAS 和 SQL 审计全部断言；不修改 React/Vue 生产业务代码、Core 或数据库。
- **防复发**：涉及画布的端到端快照必须区别“工程内容”和“随窗口/缩放变化的视口辅助元素”；不能随意将整个 DOM `innerHTML` 当作持久化 Schema。只排除经源码明确确认的非持久化动态节点，并用负向用例证明业务 SVG 真改变仍失败。不得把此次候选说成真实根因已实测结案。
- **验证边界**：新增三个 Node 离线测试定义（目标由 **13** 项增加至 **16** 项），覆盖视口网格变化不影响内容、图元或渲染变化仍被识别、重复网格/画布缺失拒绝。页面函数从仓库源码提取后在隔离 V8 Mock 执行以上三类路径符合预期，**但不是 Node 16/16 或 Windows 真实浏览器通过证据**。最新候选 `vp check`、`docs:check`、`ready`、React/Vue 真 Lab 均未复验。
- **证据**：维护者第四轮 Windows 原始日志、PR #72、`apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`、`scripts/test-project-browser-oidc.mjs`、`scripts/test-oidc-studio-real-late.mjs`、`docs/VALIDATION.md`。

> **2026-11-17 · E-041～E-044 Windows 最终验收补录**：以上四项的“候选 / 待复测”仅描述各轮历史状态。维护者现已在 Windows 真实完成 `pnpm run test:oidc:dual:studio:config` **16/16 通过**、`vp check` **335 格式文件 / 190 受检零告警错误**、`docs:check` **86 份 Markdown** 和完整 `pnpm run ready` **退出码 0**（Vitest **567/567**、NestJS HTTP E2E **49/49**，React/Vue/NestJS 构建完成）。另在两个全新隔离测试工程上，由两位真实预绑定 Keycloak 主体分别执行 React/Vue Studio 真实 UI 的迟到 HTTP 201 测试，均完成版本 2→3、真实可见性恢复、远端水位只读复核、过期 CAS 拒绝、SVG 内容和 IndexedDB 草稿保持不变、仅三版历史和审计；交互式 `pnpm run test:oidc:dual:studio:late` **退出码 0**。E-041 的阶段错误已通过明确状态诊断定位；E-042 的双窗口可见性障碍未再复现；E-043 的本地差异已按阶段区分；E-044 的非持久化视口网格已从此专项 SVG 内容快照中精确排除，其余图元仍严格比较。**注意**：没有独立的原始 SVG DOM diff 证明前轮变化完全源自网格；最终通过仅证明新的测试口径及其所有保留断言满足。201 暂缓是浏览器对已到达真实响应的消费时序，**非 TCP 断流**。成功日志没有本地 Git HEAD，新补录文档提交尚未重新运行 Windows 全链；PR #72 仍 Open/Draft 并指派 `@adui-dev`，等待明确合并授权。

### E-045 · 初始空白标签页未安装可见性探针导致真实 OIDC 登录前阻塞（第三十四批第二十小批）

- **现象**：维护者截图显示同一 Chrome 窗口的初始标签页及四个测试标签页仍为 `about:blank`；上传日志中离线安全用例 9/9、`vp check` 零告警、Vitest 581/581、服务端 E2E 49/49，但未包含真实多标签页浏览器专项的终端命令、退出码或完成记录。不能单凭截图断言真实专项的最终退出阶段。
- **确认的代码缺陷**：`installPageProbes` 只调用 `Page.addScriptToEvaluateOnNewDocument`，该注入默认不执行于已经存在的空白文档。`activateTab` 却先于 `waitForLogin` 导航读取当前文档的可见性计数，并要求隐藏变可见时计数递增。协作容器真实 Chromium 对照显示旧逻辑 `probe=null`，在当前空白文档立即执行探针安装后可观察到 `visibleEvents=1`。
- **最小修复**：保持新文档注入与真实 `Page.bringToFront`，额外在新标签页创建时调用一次 `session.evaluate(installMultiTabVisibilityProbeInPage)` 初始化已存在的空白文档。页面探针自身幂等，不修改 `document.visibilityState`、不人工派发 `visibilitychange`，不放宽后续真实 BFF、CAS、草稿与权限约束。新增离线顺序断言。
- **避免**：CDP 新文档注入与已存在执行上下文是两个不同的生命周期；测试如果在首次 `Page.navigate` 之前读取当前 DOM 状态，就必须先在当前文档初始化依赖项，并保留导航后的注入；不能以空白页面作为真实 OIDC 登录失败的证据。
- **验证边界**：协作容器已执行 `node --test /mnt/data/test_multitab_patch.mjs`，独立顺序模拟 **1/1** 通过；`node /mnt/data/verify_blank_visibility.mjs` 在真实 Chromium 观察到旧空白文档未注入、修复后 `visibleEvents=1`。两项验证仅覆盖本次探针初始化机制；当前 GitHub 新提交的 Windows `vp check`、完整 `ready`、真实 Keycloak/HTTPS/PostgreSQL 浏览器专项待执行，不能声称 PR #76 全链通过。
- **证据**：维护者 2026-11-18 上传的五标签页截图及质量链日志、PR #76、`scripts/test-oidc-real-multitab.mjs`、`scripts/test-oidc-real-multitab.cases.mjs`、`docs/VALIDATION.md`。

### E-046 · 将 CAS 状态摘要误当作 SVG/草稿保护快照（第三十四批第二十小批）

- **现象**：维护者 Windows 真实执行 `pnpm run test:projects:oidc:multitab:browser`，单次 Keycloak 登录完成、四个标签页已核对为同一 BFF 主体，随后报“标签页恢复改变了本地画布”，浏览器专项 **退出码 1**；没有进入远端版本推进、注销与 Vue 完整验收。
- **已确认的代码原因**：`openStudioProject` 返回 `readMultiTabSessionStateInPage` 的 CAS/身份 UI 状态摘要，不包含 `canvas` 或 `drafts`；真实脚本在 React/Vue 各自首次 `openStudioProject` 后创建草稿、开启自动保存，却立即用 `requireSameCanvasAndDrafts(initialSummary, draftSnapshot)` 比较二者。摘要 `canvas` 为 `undefined`，与从真实 SVG 读取的字符串必然不相等。这里是测试快照类型混用导致的确定性误报，**不能据此推断现场工程画布有变化**。
- **最小修复**：保留 `openStudioProject` 对正式工程 UI 确认与 CAS 修订号的校验；React/Vue 均只在 `prepareFollowerDraft` 成功完成草稿创建和自动保存启用后，取得 `inspectProtectedState` 全量快照作为后续基准。删除初始化阶段两处无效的摘要与草稿比较，不删除后续版本漂移、CAS 恢复和注销时 SVG 内容、IndexedDB 整记录摘要、草稿数量、自动保存状态、零工程 POST 的严格断言。
- **避免**：不能把只读 CAS 状态摘要当作持久化数据快照。建立本地数据保护基准应在业务初始化完成后、行为复核之前；初始化自身会有意创建草稿并启用自动保存，不应对初始化前后状态使用“完全不变”断言。新增 Node 离线用例验证 `prepareFollowerDraft` 返回完整画布/草稿状态，CAS 摘要仍被严格比较函数拒绝。
- **验证边界**：维护者提供的**修复前** Windows 日志：多标签页离线 **10/10**、`vp check` **337 格式文件/192 受检零告警**、`docs:check` **86 个 Markdown**、Vitest **581/581**、HTTP E2E **49/49**；上传内容显示 `ready` 构建到末尾，**没有最终退出码**。真实浏览器专项明确退出码 **1**。当前修复候选的离线目标 **11/11**，Windows `vp check`、`docs:check`、完整 `ready`、真实 React/Vue/Keycloak/PostgreSQL 专项均须重新执行。
- **证据**：维护者 2026-11-18 浏览器终端输出、PR #76、`scripts/test-oidc-real-multitab.mjs`、`scripts/test-oidc-real-multitab.cases.mjs`、`docs/VALIDATION.md`。

### E-047 · Session Guard 新增 HTTP 响应接口后遗漏旧身份测试夹具（第三十四批第二十七小批）

- **现象**：维护者 Windows 在 PR #83 初版候选执行 `vp check` **337 个格式文件、192 个受检文件零警告错误**；`pnpm run test:unit` **580/583**、3 项失败，均在 `apps/server/src/auth/scada-identity.spec.ts` 的既有 Bearer 拒绝/成功/审计用例中报告 `TypeError: http.getResponse is not a function`。完整 `pnpm run ready` 于单测处退出码 **1**；独立 NestJS HTTP E2E **49/49**、`docs:check` 86 份通过。这些是**修复前的实测结果**。
- **确认根因**：本批生产 `ScadaSessionGuard.canActivate` 为确保被 Guard 提前拒绝的 401/403 同样禁止缓存，在 HTTP 上下文调用 `context.switchToHttp().getResponse()` 并设置 `Cache-Control: no-store` / `Pragma: no-cache`。新增的 `scada-session.guard.spec.ts` Mock 已同步提供 `getResponse`，但另一份长期存在的 `scada-identity.spec.ts` 公共 `context()` 仍只实现 `getRequest()`；测试在执行原身份与审计逻辑前抛出 TypeError。这是旧测试夹具漏更，不是可据此断言真实 BFF 发生认证放行或数据泄漏。
- **最小修复**：仅补全 `scada-identity.spec.ts` 的共用 HTTP Context 夹具，保留既有 `getRequest`、权限 Metadata、身份与审计断言，追加可记录头部的 `getResponse().setHeader()`。在原无效 Bearer 401 和有效会话成功场景分别断言 `no-store` / `no-cache`，无须更改正式 Guard、绕过响应对象读取或弱化测试断言。
- **防复发**：任何 NestJS Guard/Interceptor 新增 `ExecutionContext` 访问方法时，必须全文检索**所有**共用与独立测试夹具，并为该方法补上最小 Mock；单个新测试通过与真实装配 E2E 通过，不能替代全量单元测试。检查失败的真实异常类别，不因三项用例同时失败就修改已正确执行的生产身份逻辑。
- **验证边界**：原 Windows `vp check`、HTTP E2E、文档检查通过与 `ready` 失败均已实测。当前 PR #83 修复候选只已通过 GitHub 源码和补丁静态核对，**修复后 Windows `pnpm run test:unit`（目标 583/583）、`vp check`、`docs:check`、完整 `pnpm run ready` 均待执行**；不可将原 `580/583` 宣称已修复通过。
- **证据**：维护者 2026-11-18 Windows 日志、PR #83、`apps/server/src/auth/scada-identity.spec.ts`、`apps/server/src/auth/scada-session.guard.ts`、`docs/VALIDATION.md`。

> **2026-11-18 · E-047 Windows 结案补录**：上述“修复后待测”是候选阶段的历史边界。维护者 Windows 在修复公共 `ExecutionContext` Mock 后实际运行 `pnpm run test:unit`，**49/49 文件、583/583 用例通过，退出码 0**；完整 `pnpm run ready` **退出码 0**，包括 `vp check` 337/192 零告警、HTTP E2E 49/49、文档 86 份以及双框架和服务端构建。旧 3 项 TypeError 未再发生。PR #83 已经维护者明确授权 Squash 合并至 `main@650b084f770bb92241b3b93a02689160b7b8bc41`。原日志没有本机 `git rev-parse HEAD`，合并后新提交没有额外执行 Windows 复测；不可将此结论延伸为工业现场安全认证。

### E-048 · 旧同源双标签页专项在 CDP 中引用 Node 模块常量（第三十四批遗留 PR #75）

- **现象**：2026-11-18 排查长期保持 Draft 的 PR #75 时，在旧 `scripts/test-oidc-studio-multitab.mjs` 中发现 `createMultitabProjectInPage` 和 `armStudioMultiTabWriteInPage` 的项目 ID 检查依赖模块级 `PROJECT_PATTERN`。二者被 `session.evaluate` 使用 `function.toString()` 独立发往真实浏览器，页面内没有 Node 模块词法环境，因而存在确定的 `ReferenceError` 风险。**没有 Windows 运行失败证据，不能记作真实浏览器事故。**
- **根因**：原离线单测直接调用导出函数，与 Node 模块一起运行，可以访问该常量，未模拟 CDP 序列化边界；重复违反 E-002、E-025 与 E-039 的已知规则。
- **修正**：只在两段浏览器页面函数内联已审核的 `b34-oidc-multitab-<UUID>` 精确正则，仍拒绝其他工程；Node 侧数据库审计和随机工程生成继续使用模块级常量。新增 Node 内置测试，要求两段页面函数的序列化源码均不包含 `PROJECT_PATTERN`；原 18 项测试保持不变，目标增加到 19 项。未修改现有 BFF、CSRF、真实工程访问保护或数据库。
- **合流说明**：PR #75 的旧文档曾暂用 E-045/E-046/E-047 记录三处静态候选问题；这三个编号后来被 `main` 的真实四标签页与身份 Guard 错误正式占用，**绝不以旧分支编号覆盖主线历史**。保留 PR #75 的改动历史，通过带双父提交的合流和主线文档重建保留当前正式编号。
- **防复发**：页面运行函数必须自包含；CDP `evaluate` 与 Node 直接调用是两个不同环境。对新脚本先检查序列化源码，不允许引用 import/模块常量，再运行 Node 离线、`vp check`、完整 `ready` 和真实 Chrome/Keycloak 专项；单测静态断言不等于浏览器实测。
- **验证边界**：截至此次远程候选，**未执行** Windows Node 19/19、`vp check`、`docs:check`、`ready` 或真实 React/Vue 本机 Lab 浏览器。原 PR #75 声称的隔离 V8 18/18 仅属于旧代码、并非当前提交的真实 Node 测试。
- **证据**：PR #75、`scripts/test-oidc-studio-multitab.mjs`、`scripts/test-oidc-studio-multitab.cases.mjs`、`docs/VALIDATION.md`。

### E-049 · HTTPS 开发服务被旧 Studio 浏览器脚本误判为未启动（第三十五批第三小批）

- **现象**：2026-11-18 维护者在 Windows 同时启动 React/Vue，本机 Vite+ 实际分别监听 `https://127.0.0.1:15173/` 与 `https://127.0.0.1:15174/`；独立 `test:browser` 和 `test:release:preflight:browser` 都在 React 连接探测时报告“开发服务未启动：http://127.0.0.1:15173/”，**两项退出码均为 1**。同批 `test:unit` **596/596**、`vp check` **341/196 零告警**、`docs:check` **86 份**、完整 `ready` **退出码 0**，证明离线质量链通过，但不能替代浏览器专项。
- **确认根因**：`scripts/test-studio-browser.mjs` 在缺少 `SCADA_REACT_URL` / `SCADA_VUE_URL` 覆盖时无条件拼接 `http://`，未读取本仓库已有的 `SCADA_OIDC_DEV_HTTPS_ENABLED=true`。原预检 `fetch` 因协议不一致在启动浏览器之前失败；“服务未启动”属于误导性的网络诊断，**并不是 React/Vue 应用实际未启动或正式发布预检功能失败的证据**。
- **最小修复候选**：新增 `scripts/studio-browser-targets.mjs`，根据现有 HTTPS 开关和回环端口生成双框架 URL，显式覆写仅允许回环 Web 首页，HTTPS 模式禁止降级为 HTTP；原脚本用共用解析和只读连接探测。HTTPS 探测使用 Node `https.request` 严格 `rejectUnauthorized: true`，根证书可从 `NODE_EXTRA_CA_CERTS` 显式读取，以兼容脚本启动后才加载根 `.env` 的场景；对 TLS/文件错误仅返回固定中文类别。**不允许**关闭 Node TLS 校验、为 Chrome/Edge 增加忽略证书参数、修改 OIDC/数据库/设备。
- **防复发**：浏览器专项应从当前实际 Vite 服务协议推导目标，且 HTTP/HTTPS 模式、用户覆写、非法远程地址和证书验证都必须有离线反向测试；`ready` 里的离线质量链不等于真实 Chrome/Edge 已连接双 Origin。新命令 `test:studio:browser:config` 纳入 `ready`，而实际浏览器专项仍须独立执行。
- **验证边界**：协作容器对 GitHub 当前两个新文件的 Blob SHA 完整比对一致，Node.js 22 的 `node --test` **6/6 通过**；使用临时本机自签 HTTPS 服务实际确认“未知证书拒绝”与“显式信任本机 CA 后接受”两条路径，未关闭证书校验。**Windows 新 HEAD 的 `vp check`、完整 `ready` 和两个浏览器专项尚未执行**；自签服务模拟不是 Windows Chrome/Edge 验收。
- **证据**：维护者 2026-11-18 Vite+ 截图、PowerShell 两项专项退出码 1、质量日志、PR #87、`scripts/studio-browser-targets.mjs` 与 `scripts/studio-browser-targets.cases.mjs`、`docs/VALIDATION.md`。

### E-050 · 数据库专项新用例多余解构触发 Vite+ 未使用参数错误（第三十五批第五小批）

- **现象**：维护者 2026-11-18 在 PR #89 Windows 分支运行 `vp check --fix`，`apps/server/test/projects-cas-cookie-http.db-spec.ts:539` 同时报告 `eslint(no-unused-vars)` 和 `typescript(TS6133)`，均指向新增测试的 `sessionA` 解构。格式化完成，但代码检查仍是 **1 个错误、1 个警告**，不可声称通过。
- **根因**：新增“版本推进后旧预检 409”用例从 `withFixture` 解构了 `sessionA`，但实际通过 `{ tenantId, subjectId: subjectA }` 构造可信仓储主体，只在 HTTP GET 中使用 `sessionB`；会话 `sessionA` 从未读取。这是测试参数多取，不是服务端认证或事务逻辑失效的证据。
- **最小修复**：只把该用例的 `async ({ tenantId, sessionA, sessionB })` 改为 `async ({ tenantId, sessionB })`。不修改 `subjectA`、任何测试断言、随机租户清理、数据库白名单或生产代码。
- **防复发**：对新增回调中的参数解构逐项检查使用位置；区分真实会话变量与既有主体标识常量；PR 创建前运行 `vp check` 并确保错误和警告均为零，不以“格式化成功”替代 Lint/类型检查。
- **验证边界**：已从 GitHub 最新分支重新读取修复后的目标文件，静态确认该测试块不再出现 `sessionA`，原 409/不兼容报告断言仍在；**修复后 Windows `vp check`、`pnpm run ready` 与独立 `pnpm run test:db` 尚未执行**。不能将静态核对冒充完整复验。
- **证据**：维护者本轮原始 `vp check --fix` 输出、PR #89、`apps/server/test/projects-cas-cookie-http.db-spec.ts`、`docs/VALIDATION.md`。

### E-051 · OIDC 发布预检测试将联合类型的数组当对象展开（第三十五批第六小批）

- **现象**：维护者 2026-11-18 在 PR #90 Windows 分支执行 `vp check --fix`，`scripts/test-oidc-release-preflight.cases.mjs:190` 的 `body: { ...old.body, ...change.patch }` 触发 `typescript(no-misused-spread)` **1 条警告、0 错误**；格式化完成不等于 Lint 零告警。
- **确认根因**：测试夹具的 `Map` 同时存放工程列表数组、历史版本数组及发布预检报告对象；`map.get(path)?.body` 因此可能是数组。原代码未证明其为非数组对象就展开，正好重复违反 E-003 的类型安全规则。这是 Mock 类型收窄缺失，不是发布预检服务端写入或身份接口故障证据。
- **最小修复候选**：仅在“篡改水位、摘要、正文额外字段及缺少 no-store 必须拒绝”用例的 `map.set` 前增加 `assert.ok(old?.body && !Array.isArray(old.body), "发布预检测试夹具正文必须为对象")`；保证非数组对象之后才执行原来的浅层合并。保留四个负向报告场景及其断言，不更改正式 API、浏览器脚本、安全配置或 Core。
- **防复发**：对由 `Map`、联合类型或 JSON Mock 取出的值，在对象展开前必须明确排除数组与空值；不得以类型断言、禁用规则或 `Object.assign` 模糊数组与对象的差异。提交前执行不带 `--fix` 的 `vp check` 并确认零警告。
- **验证边界**：本轮已从 GitHub 回读新分支文件，确认单处保护断言存在且原四种错误报告和全部 11 条测试仍保留；**修复后的 Windows `vp check`、`test:release:preflight:oidc:config` 与完整 `ready` 尚未执行**，不能声称告警已实测关闭。
- **证据**：维护者 Windows `vp check --fix` 原始输出、PR #90、`scripts/test-oidc-release-preflight.cases.mjs`、`docs/VALIDATION.md`。

### E-052 · OIDC Studio 浏览器只读专项的测试方法绑定与 Fetch 对象隐式字符串化警告（第三十五批第九小批）

- **现象**：2026-11-18 维护者 Windows 在 PR #93 分支运行 `vp check --fix`，测试脚本共 **0 错误、3 条警告**：`scripts/test-oidc-studio-release-preflight.cases.mjs` 的两处 `runtime.fetch` 取值与比较触发 `typescript(unbound-method)`；`scripts/test-oidc-studio-release-preflight.mjs` 的 `String(input)` 触发 `typescript(no-base-to-string)`。自动格式化完成不能代表 Lint/类型检查通过。
- **已确认根因**：测试夹具使用对象方法简写 `async fetch(...) {}`，其签名可能依赖 `this`；将 `runtime.fetch` 当作裸函数值用于比较虽未调用，仍触发无绑定方法检查，重复 E-016 的风险。新浏览器 Fetch 守卫允许 `input` 是未知对象时通过默认 `Object.prototype.toString` 被转换成 `[object Object]`，没有先显式读取 URL/Request 的安全字符串属性。
- **最小修复候选**：仅将测试夹具方法改为箭头属性 `fetch: async (...) => { ... }`，保留原有“可信 Origin 不安装守卫且 Fetch 引用不变”的两项断言；守卫明确只从字符串、Request 的 `url` 或 URL 的 `href` 读取地址，对不符合条件的输入抛出固定中文“真实 Studio 发布预检请求地址无效”，不再调用 `String(input)`。在现有离线用例中增加 URL 对象合法读取和异常对象阻断两条反向校验，**12 项既有测试均保留**；不关闭 Lint、不修改真实 React/Vue/NestJS、OIDC、CAS、草稿或设备逻辑。
- **防复发**：Node 测试中的伪 Fetch 如需比较引用，应优先使用不依赖 `this` 的箭头函数；真实 Fetch 入参属于明确的 `string/Request/URL`，对未知对象应 fail-closed，不依赖隐式字符串化。新增测试/浏览器脚本需要执行未附带 `--fix` 的 `vp check`，确认零警告后再执行离线和真实浏览器专项。
- **验证边界**：三条警告来自用户提供的**修复前** Windows 输出；当前修复已在 GitHub 分支修改了两个文件并保留原有断言。**修复后 Windows 的 `vp check`、`test:release:preflight:oidc:studio:config`、完整 `ready` 与真实 Keycloak 双框架按钮专项尚未执行**，不可将前一轮格式化成功或协作端模拟结果当作修复已实际验收。
- **证据**：维护者 2026-11-18 PowerShell 警告日志、PR #93、`scripts/test-oidc-studio-release-preflight.mjs`、`scripts/test-oidc-studio-release-preflight.cases.mjs`、`docs/VALIDATION.md`。

### E-053 · 发布预检请求中途编辑画布时迟到的授权拒绝被旧文档门禁吞掉（第三十五批第十小批）

- **现象**：静态核对 `apps/web-react/src/studio/ServerReleasePreflight.tsx` 与 `apps/web-vue/src/studio/ServerReleasePreflight.vue`，两端捕获服务端预检请求异常时，把 `isScadaAccessRejection(cause)` 及父级 `invalidateServerAccess` 通知包在“当前文档仍与请求发起时引用相同”的条件内。**尚无 Windows 实际触发该迟到路径的失败日志**；这是源码可确定的潜在安全状态失效缺陷，不能误记为用户现场事故。
- **根因**：本地文档引用检查本来只用于抑制过时的 UI 报告和错误文案，却一并抑制了身份过期、授权撤销的独立状态信号。当用户在只读 GET 挂起时继续编辑，同一工程的新文档对象使延迟返回的 401/403/404 不会通知父级清理受保护工程摘要及 CAS 基线。
- **最小修复候选**：React/Vue 均改为：组件仍挂载时，任何 `isScadaAccessRejection` 先独立通知父级 `invalidateServerAccess`；仅当当前文档与请求时文档仍相同时才显示属于该文档的局部错误。保持原成功结果文档门禁、卸载后忽略、只读四段 GET、画布/草稿不变。原真实 OIDC Studio 浏览器脚本扩展**仅当前隔离页面的一次模拟 401**：在第三条预检 GET 等待时点击真实“+ 文本”，再释放 401，确认 CAS 失效且本地完整 SVG/导出摘要/草稿及自动保存不变。不得向真实 Lab 提交工程或修改 ACL。
- **防复发**：将“过期页面结果不显示”和“身份/权限拒绝必须传播”分为两条独立保护条件；异步请求期间用户切换编辑内容不应复用过时报告，也不得抑制对全会话有效的 401/403/404。原浏览器专项需测试迟到拒绝，不能仅测试用户不编辑时的立即拒绝。
- **验证边界**：本批只在 GitHub 功能分支修改双框架 UI 与原只读浏览器脚本，离线安全门禁从 12 项增为 **13 项**；从最新 GitHub 源码在隔离 V8 模拟运行 **13/13**（非正式 Node 运行结果）。**Windows `vp check`、`test:release:preflight:oidc:studio:config`、完整 `ready`、真实 Keycloak 双框架延迟 401 仍待实测**。
- **证据**：PR #94 候选代码、第三十五批第九小批已合并组件、`scripts/test-oidc-studio-release-preflight.mjs` / `.cases.mjs`、`docs/VALIDATION.md`。

### E-054 · 新 Prisma 模型未生成客户端且数据库测试结果解构遗漏（第三十五批 B 阶段）

- 现象：维护者在 PR #99 Windows 分支运行 vp check --fix，报告 12 项 TypeScript 错误：PrismaClient 类型没有 scadaProjectReleaseState / scadaProjectReleaseEvent delegate；测试中的 grants.map 参数退化为隐式 any；releaseState 未声明。该次格式化完成，但检查失败。
- 已确认根因：
  1. 当前工作区的 Prisma Client 仍是旧 Schema 生成物。仓库的 vp check 不负责生成 Prisma Client，PR 新增模型后必须先执行 pnpm run db:generate，再运行 TypeScript 检查。
  2. apps/server/test/project-api.db-spec.ts 的 Promise.all 新增第五个发布状态查询，却仍只声明四个解构变量，随后直接引用未声明的 releaseState。
  3. Prisma 新增 ScadaProjectReleaseEvent.toVersion 关系时，必须在 ScadaProjectVersion 模型提供匹配的反向关系字段。
- 最小修复：补充 ScadaProjectVersion.releaseTargetEvents 反向关系；将数据库测试解构改为五个变量。不使用 any、类型断言或关闭规则绕过错误。
- 防复发：新增/修改 Prisma model 后，严格按 db:validate、db:generate、vp check 顺序执行；新增 Promise.all 查询时逐项核对数组项与解构变量数量；每条 Prisma relation 必须核对两端模型的正反向关系。
- 验证边界：上述 12 项错误来自维护者提供的修复前 Windows 日志。修复后维护者 Windows 已实测 `db:validate`、`db:generate`、`vp check`（354 格式文件、207 受检文件零警告错误）及 `test:unit`（51/51 文件、618/618 项）退出码均为 0；`docs:check` 88 份通过。`test:db`、隔离 PostgreSQL 首次/二次迁移与完整 `ready` 仍待执行。日志未提供 `git rev-parse HEAD`，不绑定 GitHub 当前 SHA。
- 证据：维护者 2026-11-18 Windows vp check --fix 原始日志、PR #99、apps/server/prisma/schema.prisma、apps/server/test/project-api.db-spec.ts。

### E-055 · 正式发布迁移 SQL 被多轮字符串拼接截断并重复追加（第三十五批 B 阶段）

- 现象：维护者 Windows 对 PR #99 执行 pnpm run db:migrate:deploy，PostgreSQL 在 20261118000000_release_state_and_events 的 CREATE TABLE 中返回 SQLSTATE 42601 / P3018。回读 GitHub 原迁移发现 request_semantic_hash 与 released_content_hash 的正则字符串均缺少结尾，文件后半段重复追加状态/事件约束和 COMMENT 语句。
- 根因：迁移 SQL 在远程文件编辑时被多次字符串替换/追加，未在每次修改后读取完整文件并核对结构；把提交成功误当作文件完整性验证，导致 SQL 语句截断、约束落在 CREATE TABLE 外部且重复出现。
- 修复：完整重建迁移；四条 SHA-256 CHECK 均使用完整的 64 位小写十六进制正则；状态生命周期、事件主体及回滚来源约束放回对应 CREATE TABLE；移除所有重复尾部；迁移增加显式 BEGIN/COMMIT。最初的“约束不存在才创建”恢复保护后来被 E-059 纠正为事务内 DROP CONSTRAINT IF EXISTS 后重新 ADD 五项权限 CHECK。新增静态回归检查四条哈希约束、两张表、事务边界及旧权限约束替换。
- 防复发：生成 SQL 文件后必须回读完整文件，核对 CREATE TABLE/INDEX/COMMENT 数量、每条 CHECK 的完整闭合、约束归属、无孤立逗号/括号和重复尾段；迁移应在 PostgreSQL 单一事务内完成。静态字符串检查不能替代真实 PostgreSQL 首次/二次迁移。
- 验证边界：维护者 Windows 已实测修复后的隔离库首次迁移应用成功、二次部署无待执行项、部署后 `migrate status` up to date；`test:db` 5/5 文件、41/41 项通过；`pnpm run ready` 最终退出码 0（包括 618/618 单测、55/55 HTTP E2E、88 份文档检查及 React/Vue/Server 构建）。原 `adui_scada` 的历史 P3018/P3009 失败迁移仍未恢复；不能把它描述为已回滚，也不能假定失败前的首条 ALTER TABLE 未生效。维护者日志未提供本机 HEAD SHA，故不将结果绑定到具体提交。
- 证据：维护者 2026-11-18 上传的迁移日志、PR #99、apps/server/prisma/migrations/20261118000000_release_state_and_events/migration.sql、apps/server/src/database/prisma-schema-comments.spec.ts。

### E-056 · 工程创建事务新增发布状态后遗漏单元测试事务 Mock（第三十五批 B 阶段）

- 现象：维护者 Windows pnpm run test:unit 和完整 pnpm run ready 均为 615/616，唯一失败位于 apps/server/src/projects/project-api.store.spec.ts 的工程创建用例：tx.scadaProjectReleaseState 为 undefined，读取 create 时抛出 TypeError。
- 根因：生产 PrismaProjectVersionStore.create 已在创建工程后、创建权限前新增 scadaProjectReleaseState.create，但对应 createHarness 的事务客户端 Mock 未新增相同 delegate，也没有更新事务步骤断言。
- 修复：为 createHarness 增加带真实参数类型的 releaseStates.create Mock，记录“创建未发布状态”；将该步骤加入原子写入顺序断言，并核对租户、工程和 releaseGeneration=0。不修改生产事务顺序、不使用 any 或可选链掩盖缺失依赖。
- 防复发：生产 Prisma 事务新增或调整 delegate 时，必须同步检索所有 PrismaClient/事务 tx Mock、$extends Mock 和测试步骤序列；Mock 应反映实际调用契约，不能仅依赖 vp check 通过。
- 验证边界：失败来自维护者上传的真实 Windows 日志。新 Mock 和断言已更新到 PR #99；维护者 Windows 已实测 `test:unit` 51/51 文件、618/618 项通过，工程创建事务用例 13/13 通过；随后完整 `pnpm run ready` 最终退出码 0，服务端构建成功。另一次隔离 PostgreSQL `test:db` 41/41 通过。维护者日志未提供本机 HEAD SHA，不能绑定到具体提交。
- 证据：维护者 2026-11-18 Windows Vitest 日志、PR #99、apps/server/src/projects/prisma-project-version-store.ts、apps/server/src/projects/project-api.store.spec.ts。

### E-057 · 数据库迁移验收指令遗漏隔离 URL 覆盖，误连开发库（第三十五批 B 阶段）

- 现象：维护者按助手先前给出的直接 pnpm run db:migrate:deploy 指令执行；Prisma 日志明确显示目标为本机 127.0.0.1:15432/adui_scada，而非隔离测试库 adui_scada_test。随后 pnpm run test:db 因未显式设置 SCADA_TEST_DATABASE_URL，5 个数据库测试文件均在加载阶段按安全规则拒绝启动、没有执行任何测试。
- 根因：助手虽然文字提醒“必须使用 adui_scada_test”，却没有在可复制命令中沿用 docs/HARNESS.md 的 PowerShell 临时覆盖 SCADA_DATABASE_URL / SCADA_TEST_DATABASE_URL 与 try/finally 恢复流程，导致实际 Prisma CLI 继续读取根 .env 的开发库 URL。这是助手提供验收命令不完整，不归咎于维护者。
- 修复：在 PR #99 的验收说明与 docs/HARNESS.md 增加明确的本机 adui_scada_test URL 覆盖、主机/数据库名核验、首次/二次迁移、状态检查、数据库测试及环境恢复步骤；保留测试入口缺少 SCADA_TEST_DATABASE_URL 时 fail-closed 的行为。
- 防复发：任何 Prisma 写迁移或真实数据库测试命令都必须与显式隔离 URL 设置放在同一可复制步骤中；不能只在正文提醒目标库。不得直接在 .env 默认指向 adui_scada 时执行 db:migrate:deploy；不得为通过测试删除 SCADA_TEST_DATABASE_URL 白名单或把测试 URL 改成开发/生产库。
- 当前安全处置：原 `adui_scada` 中该迁移已登记为失败；维护者只读确认旧三项权限 CHECK 仍存在、两张发布表不存在。修复迁移已在独立 `adui_scada_test` 首次/二次部署及 41/41 数据库测试中通过，但这不代表原开发库已恢复。未经可恢复备份和维护者明确授权，仍禁止对 `adui_scada` 执行 `migrate resolve`、再次部署、删除约束/表或手工清理 `_prisma_migrations`。
- 验证边界：维护者日志已证明最初的错误目标库、P3018/P3009 及测试环境变量缺失。随后维护者使用修订后的 PowerShell `try/finally` 流程在隔离 `adui_scada_test` 完成首次迁移、二次迁移、部署后 status，均退出码 0；`test:db` 5/5 文件、41/41 项通过，完整 `ready` 退出码 0。原 `adui_scada` 仍保持历史失败状态，未执行恢复写入。
- 证据：维护者 2026-11-18 上传的完整 PowerShell 日志、PR #99、docs/HARNESS.md PostgreSQL 隔离测试库章节、apps/server/prisma.config.ts、五个数据库测试文件的 URL 前置校验。

### E-058 · PostgreSQL 只读诊断命令引用已移除 Compose 文件且错误转义系统表标识符（第三十五批 B 阶段）

- **现象**：维护者 Windows 执行数据库只读检查时，Docker Compose 在启动 psql 前报 `compose.postgres.dev.yaml` 不存在；命令未进入容器、未连接 PostgreSQL、未执行任何 SQL。该命令中的 `public.\\_prisma_migrations` 还多写了反斜杠；即使 Compose 路径正确，PostgreSQL 也无法将其解析为预期的系统表标识符。
- **根因**：助手沿用已删除的旧双 Compose 文件路径，没有先读取当前 `deploy/docker/compose.yaml` 与 `scripts/docker-stack.mjs` 的唯一 Compose 参数；同时把 Markdown 转义误带入 PowerShell 双引号中的 SQL。PowerShell 不使用反斜杠转义 SQL 标识符。
- **修复**：只读诊断改用当前唯一文件 `deploy/docker/compose.yaml`、项目 `adui-scada`、服务 `postgres`，并同时加载根 `.env` 与 `.local/docker/compose.env`；系统表写为 `public._prisma_migrations`，不加反斜杠。`docs/HARNESS.md` 已同步修正。
- **防复发**：提供 Docker 命令前先核对 `scripts/docker-stack.mjs` 的 `COMPOSE_ARGS` 和 `deploy/docker/compose.yaml` 服务名；不得从历史文档推断当前文件存在。PowerShell 双引号内 SQL 使用原生 SQL 标识符，不附加 Markdown 转义反斜杠。先运行只读命令，确认输出后再讨论任何数据库恢复动作。
- **验证边界**：首次错误命令仅在 Compose 路径解析阶段失败，没有执行 SQL 或修改数据库。维护者随后使用修正后的当前 Compose 命令在 Windows 实际执行成功，退出码 0；该查询结果进一步记录于 E-059。不得把首次路径错误描述为 PostgreSQL 查询失败。
- **证据**：维护者 2026-11-18 PowerShell 输出、PR #99、`scripts/docker-stack.mjs`、`deploy/docker/compose.yaml`、`docs/HARNESS.md`。

### E-059 · 失败迁移的约束存在性保护误跳过旧版权限定义（第三十五批 B 阶段）

- **现象**：维护者对 `adui_scada` 执行只读检查，确认失败迁移 `20261118000000_release_state_and_events` 的记录存在，`started_at` 有值、`finished_at` 与 `rolled_back_at` 均为空；`scada_project_grants_permission_check` 仍存在，但定义只允许 `project:read`、`version:read`、`version:append`；发布状态表和事件表均不存在。由此确认原迁移首条 ALTER 已持久化，后续 CREATE TABLE 未成功。
- **根因**：重建迁移时为兼容部分失败状态加入“同名约束不存在才创建”的保护。该判断只验证约束名称存在，不验证其定义；在本次真实数据库中旧三项权限约束已存在，因此重试会跳过创建，继续保留不包含 `release:publish` / `release:rollback` 的旧定义，导致数据库与 Prisma 权限动作不一致。
- **最小修复**：新迁移事务内明确执行 `ALTER TABLE ... DROP CONSTRAINT IF EXISTS scada_project_grants_permission_check`，随后按五项权限重新 `ADD CONSTRAINT`。无论首次空库部署还是从本次失败状态恢复，都会得到同一完整约束；DDL 与后续建表、回填和 COMMENT 位于同一个 `BEGIN/COMMIT`。静态测试新增断言，确保先 DROP 再 ADD 且五项权限全部存在。
- **防复发**：迁移恢复不能只按约束名称判断对象存在；必须核对实际定义或采用事务内显式替换。失败迁移恢复前先只读检查 `_prisma_migrations`、约束定义和目标表；修订后的迁移先在独立 `adui_scada_test` 首次/二次部署验证，再考虑开发库恢复。未经维护者明确授权，不执行 `migrate resolve` 或任何现有数据库写入。
- **验证边界**：维护者只读查询退出码 0，已确认 `adui_scada` 的失败记录、旧 CHECK 定义和两张表缺失。修复后 Windows 已在隔离 `adui_scada_test` 实测首次迁移、二次迁移和部署后 status 全部退出码 0；`test:db` 5/5 文件、41/41 项通过；完整 `ready` 最终退出码 0。对原 `adui_scada` 的 `migrate resolve` 与迁移重试仍未授权、尚未执行；Windows 日志未提供本地 HEAD SHA。
- **证据**：维护者 2026-11-18 PostgreSQL 只读查询原始输出、PR #99、`apps/server/prisma/migrations/20261118000000_release_state_and_events/migration.sql`、`apps/server/src/database/prisma-schema-comments.spec.ts`。

### E-060 · 将 Prisma 待执行迁移状态的退出码 1 误判为数据库故障（第三十五批 B 阶段）

- **现象**：维护者在本机隔离数据库 `adui_scada_test` 执行 `pnpm run db:migrate:status`，Prisma 成功连接 `127.0.0.1:15432`，报告 5 条迁移已发现，唯一待执行迁移为 `20261118000000_release_state_and_events`，没有报告失败迁移；该命令返回退出码 1。助手先前提供的 PowerShell 包装仅以退出码是否为 0 判断状态，并抛出“隔离数据库迁移状态异常”，导致流程在迁移部署前停止。
- **根因**：把 Prisma CLI 的状态输出与退出码割裂判断，并错误假设“存在 pending migration 时 status 必须退出码 0”。本项目当前 Prisma 7.10.1 的实际 Windows 日志证明：仅有待执行迁移时也会返回 1；不能用通用经验覆盖仓库实际版本输出。
- **最小修复**：本次不修改 Prisma 或数据库。将状态结果解释为“5 条已应用、1 条待执行、未见 failed migration”，直接进入隔离库首次 `migrate deploy`；部署后再运行 `migrate status`，此时应输出 up to date 且退出码 0。
- **防复发**：执行 `migrate status` 时同时检查完整文本和退出码。输出仅列出待执行迁移且未出现失败迁移/P3009 时，属于正常部署前状态；出现 failed migration、P3009、连接错误或其他数据库错误时才停止。不要把所有非零退出码一概忽略，也不要只凭退出码判断迁移是否失败。
- **验证边界**：维护者先实测隔离库状态为 5 条迁移已发现、1 条待执行，status 退出码 1；随后使用 `try/finally` 在同一 `adui_scada_test` 完成首次部署、二次部署和部署后 status，均退出码 0，`test:db` 5/5 文件、41/41 项通过，完整 `ready` 最终退出码 0。PowerShell 环境变量已按 finally 恢复。
- **证据**：维护者 2026-11-19 Windows `pnpm run db:migrate:status` 原始输出、PR #99、`apps/server/package.json` 的 `db:migrate:status` 脚本、`docs/HARNESS.md`。

### E-061 · 新增发布状态外键后数据库测试夹具未按依赖顺序清理（第三十五批 B 阶段）

- **现象**：维护者 Windows 在隔离库 `adui_scada_test` 完成正式发布迁移首次部署、二次部署和 `migrate status`，均退出码 0；随后 `pnpm run test:db` 为 4 个文件通过、1 个文件失败，30 项通过、11 项失败。11 项全部集中在 `projects-cas-cookie-http.db-spec.ts` 的 `withFixture` finally 清理阶段，删除 `scada_projects` 时触发 `scada_project_release_state_project_fkey`。
- **根因**：`PrismaProjectVersionStore.create` 已为每个新工程创建 `ScadaProjectReleaseState`，该状态通过 `ON DELETE RESTRICT` 外键引用工程。旧双 Cookie HTTP 测试夹具仍按旧顺序删除审计、版本、授权后直接删除工程，没有先清理发布状态。类似清理逻辑也存在于工程版本 DB 测试；工程 API DB 测试虽已删除发布表记录，但原顺序先删事件再删状态，与状态对最后事件的外键方向不一致。
- **最小修复**：在 `projects-cas-cookie-http.db-spec.ts` 和 `prisma-project-version.db-spec.ts` 的租户清理中，先删除 `ScadaProjectReleaseState`，再删除 `ScadaProjectReleaseEvent`，然后按审计、版本、授权、工程顺序清理；在 `project-api.db-spec.ts` 将状态/事件删除顺序调整为状态在前、事件在后。只修改测试夹具，不删除或放宽任何生产外键，不修改迁移和业务数据。
- **错误日志辨析**：日志中 `数据库工程版本元数据与快照不一致` 来自最后一个用例主动篡改随机租户版本摘要；该用例明确期待 HTTP 500 且检查响应不泄漏内部错误。它不是这 11 项失败的共同根因；实际失败栈均指向 finally 中删除工程时的 RESTRICT 外键。
- **防复发**：新增带 RESTRICT 外键的业务表后，必须检索全部真实 PostgreSQL 测试夹具的 teardown/afterAll；按引用方向先删引用方，再删被引用方。发布状态引用最后事件，因此先删状态；发布事件引用历史版本，因此再删事件，之后才能删版本和工程。不得通过 CASCADE、删除外键或放宽 RESTRICT 规避测试清理问题。
- **验证边界**：首次修复前，维护者实测 `test:db` 为 4/5 文件、30/41 项通过；三处清理代码按外键依赖顺序修复后，维护者再次实测 `test:db` 5/5 文件、41/41 项通过，双 Cookie HTTP CAS 用例 11/11 通过；完整 `pnpm run ready` 最终退出码 0。修复仅修改测试清理逻辑与文档，没有修改数据库、迁移 SQL 或生产外键。
- **证据**：维护者 2026-11-19 Windows `test:db` 日志、PR #99、`apps/server/test/projects-cas-cookie-http.db-spec.ts`、`apps/server/test/prisma-project-version.db-spec.ts`、`apps/server/test/project-api.db-spec.ts`、`apps/server/prisma/schema.prisma`。

### E-062 · 正式发布状态的末次事件与不可变版本缺少租户工程代次及摘要复合闭包（第三十五批 B 阶段）

- **发现方式**：对 PR #99 的 Prisma Schema、已应用迁移和 ADR-0069 I-01/I-02 做静态代码评审时发现。原 lastReleaseEventId 仅以全局 UUID 引用发布事件；发布状态与发布事件、不可变版本的修订号和 SHA-256 摘要也没有全部绑定。**没有证据表明该缺口已被正式发布 API 使用或造成真实跨工程数据写入**；当时发布 API 尚未实现。
- **风险**：数据库原约束允许发布状态引用另一工程的事件；也允许状态/事件中的修订号存在但其内容摘要与实际不可变版本不一致，或状态代次与最后事件代次不一致。这违反 I-01/I-02 对指针、代次、事件、租户和工程闭包的要求。
- **最小修复**：不修改已在隔离 PostgreSQL 应用的 20261118000000_release_state_and_events。新增 20261119000000_release_state_event_integrity 增量迁移：为不可变版本建立 tenant/project/revision/contentHash 复合唯一键；发布事件来源/目标版本和发布状态目标版本均使用包含 SHA-256 的复合外键；发布状态末次事件使用包含租户、工程、代次、目标修订、目标摘要和事件 UUID 的复合外键。Prisma Schema 同步建模这些关系，并为复合外键提供必要索引及中文索引注释。
- **防复发**：多租户数据模型中的跨表引用不能只使用全局 ID；应将 tenantId、projectId 与业务修订号、内容摘要、代次一起纳入复合键/外键。涉及不可变快照时必须将摘要绑定到版本主键；涉及状态指针时必须让指针、最后事件和代次保持数据库级一致，不能只依赖未来应用层校验。
- **验证边界**：维护者 2026-11-19 Windows 已在本机隔离 `127.0.0.1:15432/adui_scada_test` 实测第二条迁移 `20261119000000_release_state_event_integrity` 首次部署成功（退出码 0）、二次部署无待执行迁移（退出码 0）、`migrate status` 为 up to date（退出码 0）；`pnpm run test:db` 为 **5/5 文件、42/42 项通过**（退出码 0）。其中发布 Schema 测试 6/6，包含跨工程事件引用、错误代次、错误状态摘要、错误事件目标摘要拒绝及合法关联成功。`TypeError: 数据库工程版本元数据与快照不一致` 是另一个随机测试租户主动篡改摘要的预期 HTTP 500 负向用例日志，该用例通过，不是数据库测试失败。此次结果证明 E-062 复合引用闭包已由真实 PostgreSQL 验证；原开发库 `adui_scada` 未执行恢复写入。
- **证据**：PR #99、apps/server/prisma/schema.prisma、apps/server/prisma/migrations/20261119000000_release_state_event_integrity/migration.sql、apps/server/test/release-schema.db-spec.ts、apps/server/src/database/prisma-schema-comments.spec.ts、ADR-0069 I-01/I-02。

### E-063 · Prisma Schema 字段级 @relation 属性被错误拆分为多行（第三十五批 B 阶段）

- **现象**：维护者 2026-11-19 Windows 在 PR #99 最新候选执行 `pnpm run db:validate`，Prisma 7.10.1 报 P1012、28 条 Schema 解析错误，集中在 `schema.prisma` 的 `releasedVersion`、`lastReleaseEvent`、`fromVersion`、`toVersion` 四个字段。`pnpm run db:generate` 同样因 P1012 失败；`pnpm run test:unit` 在 Vitest 启动前调用 `db:generate`，因此也未进入单元测试。同期 `vp check` 355 个文件格式正确、207 个受检文件零警告/错误；`docs:check` 89 个 Markdown 通过。
- **根因**：Prisma Schema 的字段级 `@relation(...)` 属性被按多行函数调用方式编写。Prisma Schema Language 将字段定义按单行解析，换行后的关系参数被当作独立字段/属性，导致 `This line is not a valid field or attribute definition`。这不是 SQL 迁移语法或 PostgreSQL 连接问题。
- **最小修复**：将四个字段的完整 `@relation(...)` 属性恢复为单行声明，保留原关系名称、fields、references、onDelete 和 onUpdate 参数；新增静态回归，要求每个包含 `@relation(` 的字段行同一行存在闭合 `)`。不修改已应用迁移、数据库、权限逻辑或复合外键设计。
- **防复发**：Prisma Schema 关系属性必须按仓库 Prisma 7.10.1 的实际语法保持单行；不能把 TypeScript/JavaScript 的多行函数调用格式套用到 `.prisma` 字段定义。新增或修改关系后必须先执行 `pnpm run db:validate`，再 `pnpm run db:generate`，之后才执行 `vp check`、单元测试和数据库专项。
- **验证边界**：E-063 的 28 条字段解析错误已在维护者后续 Windows `db:validate` 中消失，随后暴露的独立一对一唯一性问题另记为 E-064。E-064 修复后，Prisma Client 7.10.1 已在 Windows 单元测试与完整 `ready` 中成功生成；单测 **620/620**、隔离 PostgreSQL **42/42**、完整 `ready` 退出码 0。故 E-063 的字段级语法问题已关闭；这些后续结果不改变本案例最初的错误事实。
- **证据**：维护者 2026-11-19 Windows 原始 P1012 日志、PR #99、`apps/server/prisma/schema.prisma`、`apps/server/src/database/prisma-schema-comments.spec.ts`、`docs/VALIDATION.md`。

### E-064 · Prisma 一对一关联复合唯一键包含可空字段（第三十五批 B 阶段）

- **现象**：维护者 2026-11-19 Windows 在 HEAD `e02e48e4ae46fb0e02ab6ee3ab3b21872d58134f` 重新执行 `db:validate`，此前 E-063 的 28 条 Schema 解析错误已消失，但 Prisma 7.10.1 又报告 1 条 P1012：`lastReleaseEvent` 一对一关系的 defining side 六个关联字段不具备匹配的唯一约束。`db:generate` 同样失败；`test:unit` 在生成 Client 阶段中止，Vitest 未启动。同期 `vp check` 355 个文件格式正确、207 个受检文件零警告/错误；`docs:check` 89 个 Markdown 通过。
- **根因**：该关系原先同时把 `tenantId`、`projectId`、`releaseGeneration`、可空 `releasedRevision`、可空 `releasedContentHash`、可空 `lastReleaseEventId` 作为 Prisma 关系标量。Prisma 提示添加六字段 `@@unique`，但 Prisma Schema 规则要求 `@@unique` 中的字段全部必填；当前三个发布指针字段必须可空以表达“尚未发布”，不能为了通过校验将其改为必填或伪造复合唯一键。`lastReleaseEventId` 本身已有单字段 `@unique`，对应数据库唯一索引。
- **最小修复**：Prisma ORM 的一对一导航关系仅使用已有唯一字段 `lastReleaseEventId -> ScadaProjectReleaseEvent.eventId`；保持 `lastReleaseEventId` 可空且 `@unique`。数据库层不降级：已存在的 `20261119000000_release_state_event_integrity` 仍通过六字段复合外键校验租户、工程、代次、目标修订、目标摘要和事件 UUID。无需新增或修改迁移，也不需要增加重复唯一索引。
- **防复发**：Prisma ORM 关系映射与 PostgreSQL 额外约束可以分层：当复合关系包含可空字段、无法声明 Prisma `@@unique` 时，可用稳定且全局唯一的业务键表达 ORM 导航关系，同时必须保留并测试数据库更强的复合外键。不要把可空业务状态字段改成必填，不要把一对一关系改成一对多来规避校验，也不要因 ORM 无法表达全部列而删除数据库级租户/工程闭包。
- **验证边界**：E-064 修复后，Prisma Client 7.10.1 在 Windows `test:unit` 和完整 `ready` 中均成功生成；单测 **620/620**、Vite+ 355 个文件格式正确/207 个受检文件零警告错误、`docs:check` 89 份通过、完整 `ready` 退出码 0。随后隔离 PostgreSQL 第二条迁移首次/二次部署、`migrate status` 和 `test:db` **42/42** 均通过。Prisma ORM 使用唯一事件 ID 的一对一导航关系与 PostgreSQL 六字段复合外键同时得到验证；本案例已关闭。维护者日志未附 `git rev-parse HEAD`，不能把测试结果严格绑定到当前远端 SHA。
- **证据**：维护者 2026-11-19 Windows P1012 日志、PR #99、`apps/server/prisma/schema.prisma`、`apps/server/prisma/migrations/20261119000000_release_state_event_integrity/migration.sql`、`apps/server/src/database/prisma-schema-comments.spec.ts`、Prisma 7 Schema API 对 `@@unique` 必填字段的规则。

### E-065 · 发布末次事件复合外键静态断言误将 SQL 排版当成约束错误（第三十五批 B 阶段）

- **现象**：维护者 2026-11-19 Windows 复验中 `pnpm run db:validate` 与 `db:generate` 均退出码 0，Prisma Client 7.10.1 成功生成；`vp check` 355 个文件格式正确、207 个受检文件零警告/Lint/类型错误，`docs:check` 89 份通过。单元测试进入 Vitest 后为 **619/620**，仅 `apps/server/src/database/prisma-schema-comments.spec.ts` 的“发布状态、事件与不可变版本通过复合外键保持租户工程代次和摘要闭包”失败；`test:unit` 退出码 1。
- **确认根因**：静态测试对 `20261119000000_release_state_event_integrity/migration.sql` 使用单行 `toContain('FOREIGN KEY (...)')` 和 `toContain('REFERENCES ... (...)')`，但真实迁移将六个字段逐行排版，严格字符串匹配因此失败；同一六字段 `FOREIGN KEY` 断言还被意外重复写入。现有日志**没有执行数据库迁移或真实 PostgreSQL 外键负向测试**，不能把这一次静态断言失败解释成已发现数据库外键缺失，也不能称真实外键已通过。
- **最小修复**：只修正 `prisma-schema-comments.spec.ts` 中的六字段末次事件检查，先对迁移 SQL 与预期完整约束片段分别消除排版空白，再匹配同一个 `ADD CONSTRAINT`、六个外键字段、六个目标字段和 `ON DELETE RESTRICT ON UPDATE CASCADE` 的连续组合；移除重复断言。其他摘要/版本外键、事务、索引及中文注释检查原样保留。**不修改任何 Prisma Schema、迁移 SQL、数据库或正式发布业务逻辑**。
- **防复发**：静态 DDL 校验对多行 `FOREIGN KEY/REFERENCES` 不能默认单行排版；只归一化空白、不归一化字段名称或顺序，并让外键与其目标表、引用字段、约束名保持同一组合校验。对 SQL 校验脚本先用真实迁移文本做正向匹配，再用错误列名/列序或错误删除规则做负向自检；不可通过删除安全断言或回改已应用迁移使测试变绿。
- **验证边界**：修复后维护者 Windows 实测 `pnpm run test:unit` **51/51 文件、620/620 项通过**，`vp check` 355 个文件格式正确、207 个受检文件零警告/Lint/类型错误，`docs:check` 89 份通过，完整 `pnpm run ready` 退出码 **0**；随后隔离 PostgreSQL 新迁移首次/二次部署、status 均退出码 0，`test:db` **5/5 文件、42/42 项通过**。因此该静态断言误报已修复并通过 Windows 与真实 PostgreSQL 验收。数据库测试日志中的元数据/快照不一致 TypeError 属于主动篡改摘要的预期负向用例，最终 42 项全部通过。用户提供的最新日志未附本地 `git rev-parse HEAD`；当前 GitHub 分支在本轮记录时为 `d217dde085a5654d8dfe4cc01ef3756ab338466e`，测试结果不作超出日志的 SHA 绑定声明。
- **证据**：维护者 2026-11-19 Windows 复验日志、PR #99、`apps/server/src/database/prisma-schema-comments.spec.ts`、`apps/server/prisma/migrations/20261119000000_release_state_event_integrity/migration.sql`、`docs/VALIDATION.md`。

### E-066 · 正式发布事务单测 Mock 缺少显式类型并触发 unbound-method（第三十五批 C1，已关闭）

- **现象**：维护者 2026-11-19 Windows 首次执行 `vp check --fix`，`apps/server/src/projects/prisma-project-release-store.spec.ts` 报告 8 条警告、0 个错误：7 处 `vitest(require-mock-type-parameters)`，另有 1 处 `typescript(unbound-method)`。
- **根因**：新增测试夹具没有沿用仓库 E-005 的显式 `vi.fn<真实函数签名>()` 约束；安全门禁夹具把生产类方法与测试 Mock 作为联合对象暴露，随后将类方法直接传入 `expect`。
- **最小修复**：为 7 个 Mock 补充明确函数签名及返回类型；将测试安全门禁 Mock 独立暴露为 `gateAssertReady`，断言不再解引用类实例方法。未修改生产服务、事务顺序或测试场景。
- **防复发**：新增 Prisma/Vitest 事务测试时，Mock 输入和返回值按真实调用契约显式类型化；断言调用次数时保留独立箭头 Mock 引用。提交前执行不带 `--fix` 的 `vp check`，要求零警告、零错误。
- **验证结论**：维护者随后 Windows 实测 `vp check` **359 个文件格式正确、211 个受检文件零警告/Lint/类型错误，退出码 0**；发布事务定向测试 13/13、全量 `pnpm run test:unit` 52/52 文件且 633/633 项通过，退出码 0。E-066 已关闭。完整 `ready` 和真实 PostgreSQL 专项仍分别待执行，不能由本次单测代替。
- **提交绑定说明**：维护者本轮终端日志未提供本地 `git rev-parse HEAD`。GitHub 候选分支当前 HEAD 为 `7c619941f486b639298e4015d6538b995919d8c5`，但不将未提供的本地 SHA 伪写为实测绑定。
- **证据**：维护者 2026-11-19 Windows `vp check --fix` 与后续 `vp check`、`test:unit` 日志；候选分支 `apps/server/src/projects/prisma-project-release-store.spec.ts`。

### E-067 · 发布请求单测用统一错误正则掩盖了目标修订不匹配的专属校验（第三十五批 C1，已关闭）

- **现象**：维护者 2026-11-19 Windows 首次复验中 `vp check` 已零警告；`pnpm run test:unit` 为 51/52 文件、632/633 项通过，唯一失败是发布仓储无效输入测试收到“首次正式发布目标必须等于预期工程 head 修订号”，而统一断言只接受“正式发布请求”或“Idempotency-Key”。
- **根因**：请求白名单、目标修订与预期 head 不一致、幂等键格式错误被放进同一循环，却共用一个宽泛错误正则；生产校验按设计触发了目标修订专属错误，测试错误地将其判为失败。
- **最小修复**：为七类非法输入分别声明 `expectedMessage`，精确匹配请求白名单、目标修订不一致和 Idempotency-Key 错误；保留“非法输入不得开启数据库事务”的断言。没有修改生产校验逻辑或错误文案。
- **防复发**：参数化测试混合不同校验层级时，每个用例必须携带自己的错误类别；同时断言拒绝原因和副作用边界，避免使用宽泛正则掩盖实际分支。
- **验证结论**：维护者 Windows 定向测试 `vp test run apps/server/src/projects/prisma-project-release-store.spec.ts` **13/13 通过**，退出码 0；全量 `pnpm run test:unit` **52/52 文件、633/633 项通过**，退出码 0；`vp check` **359 个文件格式正确、211 个受检文件零警告/Lint/类型错误**，退出码 0；`docs:check` **89 个 Markdown 通过**，退出码 0。E-067 已关闭。HTTP E2E、真实 PostgreSQL `test:db` 和完整 `ready` 尚未执行，不能将其写为通过。
- **提交绑定说明**：维护者本轮终端日志未提供本地 `git rev-parse HEAD`。GitHub 候选分支当前 HEAD 为 `7c619941f486b639298e4015d6538b995919d8c5`，但不将未提供的本地 SHA 伪写为实测绑定。
- **证据**：维护者 2026-11-19 Windows 定向测试、全量单测、`vp check`、`docs:check` 日志；候选分支 `apps/server/src/projects/prisma-project-release-store.spec.ts`。

### E-068 · C1 PostgreSQL 验收指令再次遗漏显式隔离 URL 环境设置（第三十五批 C1，待复验）

- **现象**：维护者 2026-11-19 Windows 执行 `pnpm run test:db`，此前 `docs:check` 89 份 Markdown 通过、`vp check` 359 个文件格式正确且 211 个受检文件零警告/错误，均退出码 0；数据库专项的 6 个测试文件全部在模块加载时因 `SCADA_TEST_DATABASE_URL` 未设置而退出，Vitest 显示 6 个失败 Suite、0 个测试，命令退出码 1。失败位置分别是 OIDC Schema、工程版本、工程 API、双会话 HTTP、发布 Schema 和正式发布事务 DB spec 的 URL 前置保护。
- **根因**：此前助手只要求“按 `docs/HARNESS.md` 的 PowerShell `try/finally` 流程执行”，却没有在回复中给出本轮可直接复制的环境设置命令。维护者随后直接运行裸 `pnpm run test:db`，当前 PowerShell 进程没有 `SCADA_TEST_DATABASE_URL`。这是对历史 E-057 同类问题的再次复发，属于助手验收指引不完整，不归咎于维护者。
- **影响边界**：测试文件在导入阶段即 fail-closed，Vitest 没有执行任何 DB 测试用例；日志没有显示连接 PostgreSQL、执行 SQL、创建/删除随机租户或修改数据库。该失败不能解释为发布事务、数据库约束或并发测试失败。`pnpm run test:db` 前置的 Core 构建和 Prisma Client 7.10.1 生成已成功。
- **最小修复**：在 `docs/HARNESS.md` 增加 C1 专用“仅运行 test:db、不执行迁移”的完整 PowerShell `try/finally` 代码块：从根 `.env` 读取开发 URL，只在当前进程将数据库名替换为 `adui_scada_test`，验证 URL scheme/host/path，设置 `SCADA_DATABASE_URL` 与 `SCADA_TEST_DATABASE_URL`，运行测试并在 `finally` 恢复两个原值。不修改测试 URL 白名单、不修改生产代码、不执行迁移。
- **防复发**：凡要求真实 PostgreSQL 测试，回复必须把环境设置、隔离目标验证、测试命令和 `finally` 恢复写在同一个可复制 PowerShell 代码块中；只写“参考 HARNESS”或“临时指向隔离库”不算完整指引。C1 不新增 Prisma 迁移，不要把 B 阶段 `migrate deploy/status` 模板原样带入本轮。
- **验证结论（已关闭）**：维护者随后按 `docs/HARNESS.md` 的 C1 专用 PowerShell `try/finally` 包装，在本机隔离 `adui_scada_test` 执行 `pnpm run test:db`，**6/6 文件、52/52 用例通过，退出码 0**。同一轮最终验收中 `vp check` 为 359 个文件格式正确、211 个受检文件零警告/Lint/TypeScript 错误；`docs:check` 89 个 Markdown 通过；完整 `pnpm run ready` 退出码 0。首次裸命令因缺少测试 URL 在导入阶段 fail-closed、没有执行用例的历史事实仍保留；后续隔离包装已验证可正常运行。C1 不新增迁移；原开发库 `adui_scada` 的历史失败迁移继续冻结。
- **证据**：维护者 2026-11-19 上传的 `pnpm run test:db` 原始 Vitest 输出；`apps/server/test/release-transaction.db-spec.ts` 及其他五个 DB spec 的 `SCADA_TEST_DATABASE_URL` 导入前置校验；`docs/HARNESS.md` 的隔离 PostgreSQL 既有模板。

### E-069 · 双 Cookie PostgreSQL 测试模块遗漏正式发布仓储依赖

- **现象**：维护者 2026-11-19 Windows 在正确设置隔离数据库环境变量后运行服务端真实 PostgreSQL 专项。Core Node 构建与 Prisma Client 7.10.1 生成成功；六个数据库 Suite 中五个通过，分别为 OIDC Schema 6/6、工程版本 12/12、工程 API 7/7、发布 Schema 6/6、正式发布事务 10/10。唯一失败的 `projects-cas-cookie-http.db-spec.ts` 在 NestJS 测试模块初始化时抛出 `Nest can't resolve dependencies of the ProjectApiController (PrismaProjectVersionStore, ?)`，缺少 `PrismaProjectReleaseStore`。Vitest 汇总为 5/6 文件通过、41 项通过、11 项跳过、1 个 Suite 失败，退出码 1；该文件 11 项测试没有执行。
- **根因**：正式 `ProjectApiController` 构造函数已从仅注入 `PrismaProjectVersionStore` 扩展为同时注入 `PrismaProjectReleaseStore`；生产 `ProjectPersistenceModule` 已注册两个仓储及 `ProjectReleaseSafetyGate`，但双 Cookie 真实 HTTP 数据库测试使用手工 `Test.createTestingModule`，只注册旧版本仓储，遗漏新发布仓储及其安全门禁依赖。这是测试模块装配未随 Controller 构造依赖同步更新，不是 PostgreSQL 约束或发布事务断言失败。
- **最小修复**：仅在 `apps/server/test/projects-cas-cookie-http.db-spec.ts` 中导入并将真实 `PrismaProjectReleaseStore`、默认 fail-closed 的 `ProjectReleaseSafetyGate` 注册到测试模块 providers；沿用该测试模块已有的真实隔离 `PrismaService`。不修改生产 Controller、生产模块、发布事务、权限、Schema、迁移或数据库。
- **防复发**：任何 NestJS Controller 构造函数依赖变化，都必须检索所有手工 `Test.createTestingModule` / `controllers: [该 Controller]` 测试模块并核对完整 provider 图。真实 PostgreSQL HTTP 测试应注册真实仓储及生产默认安全门禁；不能用空对象或放行型 Mock 掩盖依赖缺失，也不能因当前用例暂不访问新路由就忽略 Controller 必须完成实例化的依赖。
- **验证结论（已关闭）**：修复提交 `055e2115174fba27cc745f2277e251b94ab4eb74` 补齐真实 `PrismaProjectReleaseStore` 与默认 fail-closed 的 `ProjectReleaseSafetyGate` Provider。维护者随后 Windows 实测 PostgreSQL 专项 **6/6 文件、52/52 用例通过，退出码 0**，其中双 Cookie HTTP CAS 11/11、正式发布事务 10/10；`vp check` 359 个文件格式正确、211 个受检文件零警告/Lint/TypeScript 错误；`docs:check` 89 个 Markdown 通过；完整 `pnpm run ready` 退出码 0。PR #100 已 Squash 合并，合并提交 `8db55e4b1bb97d69c08dc9238eb61f76071b7e72`；上述测试对应合并前验收 HEAD `f576cacaadd2376f8e75d5270482ac9a356f81ed`。原始 5/6、41 passed 是修复前的模块装配失败，保留为历史证据；E-069 已关闭。生产安全门禁仍默认拒绝。
- **证据**：维护者 2026-11-19 Windows PostgreSQL 测试日志；`apps/server/src/projects/project-api.controller.ts`；`apps/server/src/projects/project-persistence.module.ts`；`apps/server/src/projects/prisma-project-release-store.ts`；`apps/server/src/projects/project-release-safety-gate.ts`；PR #100 修复提交 `055e2115174fba27cc745f2277e251b94ab4eb74`。

### E-070 · D5a 浏览器输入原生 setter 解引用触发 unbound-method（第三十五批 D5a，已关闭）

- **现象**：维护者 2026-11-20 Windows 执行 `vp check --fix`，`scripts/test-oidc-published-runtime-readonly.mjs:104` 报 `typescript(unbound-method)`，224 个检查文件中 0 错误、1 警告；格式化完成不代表质量门禁通过。
- **根因**：为模拟真实 React/Vue 受控输入，浏览器专项从 `HTMLInputElement.prototype` 的 `value` 属性描述符抽取 `set` 函数再调用 `.call(input, projectId)`。虽然显式绑定了接收者，但对原生方法的独立函数引用被 Vite+ 的 `unbound-method` 规则拒绝。
- **最小修复**：保留原生 `value` setter 存在性检查，改用 `Reflect.set(inputPrototype, "value", projectId, input)`，由属性设置机制以 `input` 为 receiver 调用原生 setter；仍派发冒泡 `input` 事件。原页面导航、工程 ID 白名单、同源只读请求及安全断言不变；在原 10 项门禁测试中扩充受控输入自有 setter 旁路、原生 setter 的 `this`、事件派发及无 setter 拒绝断言，并通过独立 VM 执行页面函数验证没有 Node 词法依赖。
- **防复发**：受控输入的浏览器脚本应保留原生 setter 与事件语义，不以 `input.value = ...` 替代；避免把可能依赖 `this` 的原生方法解引用为独立变量，也不要全局忽略 `unbound-method`。相关回归应覆盖原生 receiver、事件与无 setter 的 fail-closed。
- **验证结论**：维护者 2026-11-20 Windows 实测 D5a `test:published:oidc:config` 10/10 通过、`vp check` 372 个格式文件 / 224 个受检文件零警告错误、`docs:check` 89 份通过、完整 `ready` 包含 680/680 单测与 62/62 HTTP E2E 且退出码 0。E-070 的 setter Lint 问题已关闭；本地日志未附 Git HEAD，不将这些结果严格绑定到远程 SHA。真实浏览器专项另有独立等待逻辑错误，记录为 E-071。
- **证据**：维护者 Windows `vp check --fix` 原始日志、PR #106、`scripts/test-oidc-published-runtime-readonly.mjs`、`scripts/test-oidc-published-runtime-readonly.cases.mjs` 与 `docs/VALIDATION.md`。

### E-071 · D5a 登录后等待函数误引用不存在的 browser 并吞没异常（第三十五批 D5a，已关闭）

- **现象**：维护者 2026-11-20 Windows 的 D5a 离线 10/10、`vp check` 372/224 零告警、`docs:check` 89 份与完整 `ready` 退出码 0，随后真实 `test:published:oidc:browser` 在人工 Keycloak 登录成功后报“正式发布运行只读专项真实登录失败”，退出码 1。该诊断并不能证明登录失败。
- **根因**：脚本先通过共享 `waitForLogin` 成功取得可信 BFF 主体，才进入双 Origin 循环。该循环调用外部 `waitForState(fn)`：它错误地访问仅定义于 `run()` 局部作用域的 `browser`，又对已经包含 `browser.evaluate(...)` 的回调重复调用 `browser.evaluate(fn)`。未定义标识符产生的 `ReferenceError` 被通用 `catch` 静默吞掉，最终所有重试均失败并误报“真实登录失败”。现有代码与唯一报错路径共同支持本次定位；后续页面行为仍待复测。
- **最小修复**：`waitForState` 直接 `await fn()`，不引用外层 `browser`；只重试已知的 CDP 导航执行异常“隔离浏览器页面执行失败”，其他错误立即向上抛出并在顶层安全脱敏。首次登录与 React/Vue 重新导航后的 BFF 会话失败使用不同的固定中文标签。新增两项 Node 用例，验证回调确实调用、导航切换重试、非导航错误立即失败和合法超时拒绝；保留真实同主体、404、零快照和零工程写入断言。
- **防复发**：浏览器异步等待器的参数必须明确是“操作函数”还是“浏览器页面函数”，不允许在 helper 中重复序列化；作用域中的 CDP Session 要作为参数或由调用者闭包封装。重试仅针对已知暂时性错误，不能用无差别 `catch` 把 `ReferenceError` 等编码错误伪装成登录与业务失败。Node 回归测试必须在没有全局 `browser` 的独立环境执行。
- **验证边界**：本批修复后需在 Windows 最新 HEAD 执行 `pnpm run test:published:oidc:config`、`vp check`、`pnpm run docs:check`、完整 `pnpm run ready`，并在可信 Keycloak/HTTPS Lab 中独立执行 `pnpm run test:published:oidc:browser`。原有 10 项测试通过不能证明本次新增 2 项通过，且修复源码不等于真实 D5a 专项已验收。未修改任何生产权限、API、数据库迁移或工业设备读写逻辑。
- **证据**：维护者 2026-11-20 Windows 真实浏览器原始错误及完整质量日志、PR #106、`scripts/test-oidc-published-runtime-readonly.mjs`、`scripts/test-oidc-published-runtime-readonly.cases.mjs` 与 `docs/VALIDATION.md`。

### E-072 · D5a 真实浏览器阶段异常被统一脱敏为无从定位（第三十五批 D5a，已关闭）

- **现象**：维护者 2026-11-20 Windows 在本机 HEAD `e12599a94c0c11f97e95a26ff978281812ee39ac` 实测 D5a 门禁 12/12、`vp check` 372/224 零告警、`docs:check` 89 份、680/680 单测、62/62 服务端 E2E 和完整 `ready` 退出码 0。交互式 `pnpm run test:published:oidc:browser` 在人工 Keycloak 登录成功后迅速退出，仅显示“正式发布运行只读专项未通过，内部诊断已脱敏”，退出码 1。脚本 `finally` 关闭隔离浏览器及会话是安全设计，不能据此推断浏览器崩溃。
- **当前可确认的问题**：D5a 脚本多个 CDP 页面操作及断言失败后经过 `describePublishedReadonlyFailure` 统一脱敏，除少量固定异常外仅返回通用错误，导致无法区分 React/Vue BFF 会话、SPA 导航按钮、只读门禁、页面入口、表单输入、发布读取及安全断言中的哪一步失败。实际内部异常类别和失败步骤尚未获得诊断证据，不能猜为 Keycloak、React/Vue 业务页面或 404 契约错误。
- **最小修复候选**：在每一步读取前报告固定中文阶段；登录后先等待真实 React/Vue 页面 `document.readyState === "complete"` 和导航中的“已发布运行”按钮存在、可用，再安装安全门禁并点击；对后续异常只返回严格白名单的阶段名、CDP 已脱敏错误类别或“安全断言不符”，绝不展示原始错误、堆栈、Cookie、Token、工程 ID、数据库地址和工程正文。保留失败后关闭临时浏览器、原有 404/同主体/零写入断言以及生产 fail-closed。
- **防复发**：真实登录后的多阶段 CDP 脚本必须区分阶段并等待业务 DOM 准备就绪；纯粹“登录成功”不能证明 SPA 路由已经渲染。对诊断字符串使用固定阶段和安全类别白名单，并在 Node 隔离 VM 回归中验证非法阶段及敏感诊断无法回显。
- **验证边界**：新增两项 Node 门禁测试后需在最新 PR HEAD 复验 `test:published:oidc:config`、`vp check`、`docs:check`、完整 `ready`，再执行可信 Keycloak/HTTPS 双框架真实浏览器专项。之前的 12/12、680/680、62/62 只证明旧 HEAD 的离线检查通过，不是新候选通过。D5b 未开始。
- **证据**：维护者 2026-11-20 Windows 原始 D5a 日志、PR #106、`scripts/test-oidc-published-runtime-readonly.mjs`、`scripts/test-oidc-published-runtime-readonly.cases.mjs`、`docs/VALIDATION.md`。

**E-071/E-072 最终 Windows 验收（2026-11-20）**：本机 `git rev-parse HEAD` 为 `1b7eaab6e4637361e4c84d316902a62cd6f09d9a`；D5a Node 14/14，`vp check` 372/224 零错误警告，`docs:check` 89 份，`pnpm run ready` 包含单测 680/680、HTTP E2E 62/62 且退出码 0。随后真实 Keycloak/HTTPS 双 Origin 浏览器专项逐阶段确认 React/Vue 可信会话、零默认请求、单一 GET 404、零 SVG/零写入，退出码 0。PR #106 已 Squash 合并至 `main`（`fede2b649c4c6d6ca0ffcc79ee3b56ccef9d932a`）。只代表未授权/不存在工程拒绝成功，**不代表真实已授权 UNRELEASED/RELEASED、撤权、断网或工业现场验证通过**。

### E-073 · D5b1 真实授权测试复用示例工程 ID，404 被等待器误报为未知异常（第三十五批 D5b1，待 Windows 复验）

- **现象**：维护者 2026-11-20 Windows D5b1 `test:published:oidc:authorized:config` 7/7、`vp check` 374/226 零警告错误、`docs:check` 89 份、完整 `ready` 包含 680/680 单测及 62/62 E2E 且退出码 0。随后复制 `docs/HARNESS.md` 中 `d5b-unreleased-12345678-1234-4234-8234-123456789abc` 格式示例运行真实授权浏览器；真实登录及 React 页面导航、工程输入完成后，在“React：发布读取”阶段返回“异常已脱敏”、退出码 1。没有抓取受控 HTTP 状态，**不能认定实际返回了 404**。
- **确认的设计与诊断问题**：示例 ID 仅满足参数正则，并未由脚本创建，也没有任何证据证明该 ID 属于隔离库中真实存在且已授予当前主体独立 `release:read` 的工程；文档提供可直接复制执行的假 ID，容易误导验收。脚本提交后只等待 `unreleased/verified`，实际 `denied/offline/error` 不能终止等待，超时又被阶段异常包装掩盖，无法判断是缺少测试数据、会话拒绝、网络问题还是客户端验证错误。
- **最小修复候选**：浏览器状态等待接受全部五种明确终态，之后严格核对单次同源 GET 路径、阻断计数及唯一 HTTP 状态。对 404 使用不可区分的固定诊断“预置工程不存在或未授予 release:read”；401、403、非 200、200 但页面拒绝均单独安全分类。顶层异常只回显白名单原因，不输出工程 ID、HTTP 正文、Token、Cookie、SQL 或堆栈；增加 3 项 Node 回归。HARNESS 改为人工输入**真实已预置**的工程 ID，删除可直接运行的伪数据示例。
- **防复发**：真实 E2E 验收不能将正则合规的示例 ID 冒充已存在工程；必须区分参数校验与外部数据存在性。轮询应识别成功与受控失败终态，拒绝状态应 fail-closed 并在安全诊断中明确区分 HTTP 类别；测试不能为成功而绕过发布写入安全门禁。
- **验证边界**：本批源码修复后的 Node 门禁预计由 7 项升至 10 项；需在 Windows 最新 PR HEAD 重新执行 `test:published:oidc:authorized:config`、`vp check`、`docs:check` 和完整 `ready`。真实 Keycloak/HTTPS 的 `UNRELEASED` 仍必须先有**实际存在且已授权**的隔离工程，`RELEASED` 仍需已合法预置发布快照；两种真实浏览器均未通过。无数据库、API、ACL、发布记录、Schema 或工业设备读写更改。
- **证据**：维护者 2026-11-20 本轮 Windows 真实浏览器日志、先前 D5b1 离线质量日志、PR #107、`scripts/test-oidc-published-runtime-authorized.mjs`、`scripts/test-oidc-published-runtime-authorized.cases.mjs`、`docs/HARNESS.md` 与 `docs/VALIDATION.md`。

### E-074 · 接近 2 MiB 的测试请求在构造期间重复序列化导致 5 秒超时（第三十五批 D5b4c）

- **现象**：维护者 2026-11-22 在 PR #112 Windows 执行 `test:published:oidc:revoke:target:config` **10/10**、`vp check` **386 格式文件 / 238 受检文件零警告错误**、`docs:check` **89** 份均通过；完整 `pnpm run ready` 在全量 Vitest **57 个文件、680 项单测**中，`apps/server/src/projects/project-api.store.spec.ts` 的“接近 2 MiB 的合法请求若最终快照超限则受控拒绝且不写入”触发 `Test timed out in 5000ms`，当轮记录该项耗时约 **14.1 秒**、总数 **679/680**、`ready` 退出码 **1**。后续 E2E、文档和构建步骤因命令链中断未执行。
- **已确认的测试代码性能风险**：该用例原来每添加一个 `paddingN` 属性，就重新对整份日益接近 2 MiB 的 `{ expectedRevision, document }` 调用 `JSON.stringify` 与 `TextEncoder.encode`，最多执行 256 次完整编码，累计拷贝的数据量远大于最终请求；高负载 Windows 并行测试时容易超过统一 5000 ms 超时。日志无法独立证明所有耗时只由重复编码造成，不应将本次失败归因于 Prisma、真实 PostgreSQL 或生产发布大小校验。
- **最小修复**：只优化该测试的填充夹具：初始编码一次空 `props` 请求，随后按每个固定 ASCII 字段名的 JSON 引号、冒号、逗号和不超过 8192 的填充值累计字节；结束时再完整编码一次进行独立比对。仍严格断言请求 **`PROJECT_SNAPSHOT_MAX_BYTES - 24` 字节**、创建快照时受控抛出“工程版本快照超过 2 MiB 限制”、Prisma 事务和工程 INSERT **从未发生**。不增大测试超时，不改业务限制、Schema、生产快照构造或权限。
- **防复发**：临近容量上限的性能/安全边界测试，应先计算固定序列化开销并增量构造，最后只做一次独立全量序列化核验；不在逐项填充循环内重复序列化整个大型对象。必须检查 UTF-8 与 ASCII 长度假设、Schema 单属性 **8192** 和对象 **256** 项限制，不弱化负向拒绝断言。
- **验证边界**：已对与原测试等价的纯 ASCII 模拟数据比对新旧构造字节数、字段数量和最后字段长度一致；该模拟**不是** Windows TypeScript / 仓库 Vitest 验收。修复后的定向 `vp test`、`vp check`、`docs:check` 与完整 `ready` 仍待维护者复验。PR #112 必须继续保持 Draft，不能依据修复前的 679/680 结果合并。
- **证据**：维护者 2026-11-22 上传的 `ready` 原始 Vitest 失败日志、`apps/server/src/projects/project-api.store.spec.ts` 及 `packages/core/src/document.ts`、`docs/VALIDATION.md`、PR #112。

> **2026-11-22 · E-074 Windows 修复结案补录**：维护者上传修复后实际执行记录：`pnpm run build:core` 完成；`vp test run apps/server/src/projects/project-api.store.spec.ts` **13/13**（整个文件 122 ms，原超时用例 103 ms）；D5b4c 独立只读安全门禁 **10/10**；`vp check` **386 个文件格式正确、238 个受检文件零警告/错误**；`docs:check` **89 份通过**；完整 `pnpm run ready` **57/57 文件、680/680 单测、6/6 文件、62/62 HTTP E2E、React/Vue 与 NestJS 构建成功**，最终**退出码 0**。该近 2 MiB 用例在全量并行测试中为 **254 ms**，原 5000 ms 超时未再发生，E-074 的已知质量阻塞据此关闭。GitHub 当次核对 PR #112 HEAD 为 `061c42ba756ccbf8d91788a57f615c1faac9b406`；上传日志未包含本机 `git rev-parse HEAD`，不将 Windows 实测严格绑定到该 SHA。本次补录属于后续文档变更，不冒充文档更新后已重跑 `ready`。**未创建 D5b4 专用工程；真实 PostgreSQL 目标只读核验、ACL 撤销和真实服务端拒绝均未执行。**

### E-075 · Node VM 跨 Realm 嵌套请求对象导致 deepStrictEqual 误报（第三十五批 D5b5）

- **现象**：维护者 2026-11-22 Windows 原生执行 `pnpm run test:published:oidc:revoke:studio:config`，新增 **11 项中 10 通过、1 失败**；唯一失败为“独立 CDP 页面函数只发一次同源 GET，不读取工程响应正文”，位置在 `scripts/test-oidc-studio-revoked-draft.cases.mjs:90`，`assert.deepStrictEqual` 报 `Values have same structure but are not reference-equal`。同轮 `vp check` **396 个格式文件、248 个受检文件零警告错误**，`docs:check` **89 份**，Vitest **680/680**；完整 `ready` 在同一个 Node 安全用例处退出码 **1**，未继续完成后续 HTTP E2E 与构建。本轮没有提供本机 `git rev-parse HEAD`，不将结果严格绑定到 GitHub SHA。
- **已确认根因**：测试通过 `runInNewContext` 创建独立 CDP 函数，函数内部构造的 `fetch` 请求 `options` 对象具有 VM Realm 的 `Object.prototype`。外层 Node Mock 将其存入本地 `requests` 数组；即使键和值完全相同，`assert.deepStrictEqual(requests, expected)` 仍因嵌套对象的原型归属不同而失败。此前协作端隔离 V8/Mock 使用 `JSON.stringify` 模拟 `deepEqual`，**没有真实复现 Node 原生跨 Realm 严格比较语义**，因此 11/11 模拟通过并不代表正式 Node 测试通过。
- **最小修复**：只在失败用例比较时把 `assert.deepEqual(requests, [...])` 改为 `assert.deepEqual(structuredClone(requests), [...])`，把可序列化的嵌套请求记录完整复制到当前 Node Realm 后，继续对**请求条数、路径、全部选项键值与无额外属性**进行原有严格断言。保持 `runInNewContext`、真实 `fetch` 观察、404/no-store/禁止写入及全部其他安全用例不变；不改生产代码、不关闭 Lint、不替换为只比较字符串或放宽断言。
- **防复发**：使用 `node:vm` / CDP 独立上下文测试时，不能只对顶层对象展开或使用自行编造的简化断言器替代 Node `assert`。需要区分“跨 Realm 原型不同”与“真正请求参数错误”：保留严格比较，必要时使用受控 `structuredClone` 跨 Realm 归一化，并以字段、额外字段及数量的负向用例证明断言仍有判别力。最终仍须以原生 Node/Windows 全链实测为准。
- **验证边界**：在协作容器 **Node v22.16.0** 使用真实 `node:vm` 与 `node:assert/strict` 最小复现：原断言抛出 `ERR_ASSERTION`，`structuredClone` 后严格断言通过；另用 6 种请求字段、条数及额外属性篡改复核，均被严格断言拒绝。**这不是仓库完整 `node --test`、Windows `vp check` 或 `ready` 在最新修复 HEAD 的通过证据**，正式复测仍待维护者执行。本次未运行真实 Keycloak/HTTPS 浏览器、数据库写入或 ACL 恢复。
- **证据**：维护者 2026-11-22 D5b5 Windows 失败日志、`scripts/test-oidc-studio-revoked-draft.cases.mjs`、PR #118、`docs/VALIDATION.md`。

### E-076 · D5b5b 双标签页测试遗留未使用导入（第三十五批 D5b5b，待 Windows 复验）

- **现象**：维护者 2026-11-22 在 PR #120 分支执行 `vp check --fix`，报告 `scripts/test-oidc-studio-revoked-multitab.mjs:30` 存在 1 条 `eslint(no-unused-vars)` 警告：`describeD5b5StudioFailure` 已导入但未使用；同轮为 0 个错误、1 个警告，并完成格式化。**不能据此判定零警告验收通过**。
- **根因**：新增同源双标签页脚本复用 D5b5 单标签页的状态读取与安全断言时，同时复制了单标签页的异常描述函数导入；实际双标签页脚本已经定义并调用 `describeD5b5MultiTabFailure`，无需旧异常描述函数。
- **最小修复**：只移除双标签页脚本中未使用的 `describeD5b5StudioFailure` 导入；保留原有异常脱敏、离线负向断言、浏览器只读守卫及 React/Vue 双标签执行流程。不修改单标签页脚本、生产应用或权限逻辑。
- **防复发**：新增脚本复制已有 import 列表后，应逐项核对是否使用；提交前运行仓库正式 `vp check`，要求零警告、零错误，不以 `--fix` 格式化完成代替验收。
- **验证边界**：此条记录基于维护者提供的真实 Windows 警告日志及 GitHub 远端源码；修复后 `pnpm run test:published:oidc:revoke:multitab:config`、`vp check`、`docs:check`、完整 `ready` 和真实 Keycloak/Chrome 双标签页均**待 Windows 复验**，不得记为已通过。本次不执行数据库写入、ACL 恢复或服务端工程写入。
- **证据**：维护者 2026-11-22 `vp check --fix` 日志、PR #120、`scripts/test-oidc-studio-revoked-multitab.mjs`、`docs/VALIDATION.md`。

> **2026-11-22 · E-076 Windows 结案补录**：维护者提供 PR #120 修复后的本机实际日志：`test:published:oidc:revoke:multitab:config` **11/11**、`vp check` **398 个格式文件/250 个受检文件零警告错误**、`docs:check` **89 份**、完整 `pnpm run ready` **退出码 0**（Vitest **680/680**、HTTP E2E **62/62**、React/Vue/NestJS 构建成功）。原始日志未打印本地 Git HEAD，不能将本机结果严格绑定到远端提交。维护者已明确授权合并；PR #120 已 Squash 合并到 `main@eb3fdc5105d3cb5d88593db7fffd7702e91625c8`，**E-076 的零警告质量门禁阻塞已关闭**。本轮没有新增 D5b5b 真实 Chrome/Keycloak 双标签页执行证据；该浏览器专项仍待独立验收。此结案补录本身未在 Windows 重新执行完整 `ready`。

### E-077 · D5b5b/D5b5c 真实浏览器保护断言被二次通用脱敏（第三十五批 D5b5c）

- **现象**：维护者 2026-11-22 Windows 已运行 D5b5c 离线 **13/13**、`vp check` **401 个格式文件/253 受检零告警错误**、`docs:check` **89 份**、完整 `ready`（Vitest **680/680**、HTTP E2E **62/62**、双框架及服务端构建）**退出码 0**。随后同一现存 D5b4 工程的撤权后 PostgreSQL **READ ONLY** 审计通过；真实 D5b5b 浏览器停在“React：第一标签页真实发布读取”，报“工程 API 只读约束或发布 GET 404 不符合预期”；D5b5c 在两个真实 404 Promise 同时挂起后，停在“React：先交付第二标签页真实 404”，报“内部异常已脱敏”。**两项真实浏览器退出码均为 1**；Vue 真实浏览器阶段没有执行完。
- **可确认代码缺陷**：`test-oidc-studio-revoked-multitab.mjs` 的 `verifySingleRevokedGet` 使用无参数 `catch` 把 `requireD5b5Preserved` 的三类已审核失败（工程请求序列、HTTP 404/no-store/重定向、本地 SVG/草稿/CAS 变化）统合成一个错误；`test-oidc-studio-revoked-late-multitab.mjs` 直接复用该严格断言，但它的 `SAFE_ERRORS` 未包含被复用的三类错误，导致已知异常又被映射为“内部异常已脱敏”。**最终导致浏览器失败的具体字段/请求是否真的漂移还没有证据，不应推断为后台请求竞态或生产数据损坏**。
- **最小修复**：保留 `requireD5b5Preserved` 的全部原始严格条件，不删除任何 GET/HTTP/草稿/CAS 断言；新增只返回固定中文枚举的 `classifyD5b5PreservationFailure`，区分守卫缺失、被阻断写入、额外工程 GET、异步响应计数、原有请求记录变化、目标路径/404、HTTP 缓存/重定向以及 SVG、工程 JSON、IndexedDB、自动保存、CAS 和工程关联变化。D5b5b/D5b5c 分别在原断言抛错后调用分类器，其顶层安全白名单只允许这些固定字符串。未知异常保持脱敏，不输出真实工程 ID、工程正文、摘要、Token、Cookie、数据库连接或异常堆栈。
- **防复发**：真实 CDP 安全专项不得把**已知保护性断言**无条件折叠成通用异常；复用另一脚本的固定异常时同步核对当前脚本的白名单。分类器仅在断言确实失败后观察安全字段，不得代替/放宽断言或通过忽略背景 GET 使红灯变绿。请求并发顺序需要从下一轮真实阶段分类确认，不从一行错误消息推测。
- **验证边界**：维护者的 Windows **13/13** 与完整 `ready` 是修补前代码的真实证据。候选已为 D5b5b 增加 **5 项**真实断言负向回归，为 D5b5c 增加 **1 项**白名单透传回归；**修补后的 Windows Node、`vp check`、`docs:check`、`ready`、双框架真实浏览器都待复测**。没有执行数据库写入、恢复 ACL、服务端 POST 或工业设备控制。
- **证据**：维护者 2026-11-22 D5b5b/D5b5c 真实浏览器失败日志和完整 Windows 质量日志、PR #121、`scripts/test-oidc-studio-revoked-multitab.mjs`、`scripts/test-oidc-studio-revoked-late-multitab.mjs`、`docs/VALIDATION.md`。

### E-078 · 双标签页只读 GET 先记路径后记响应导致过早断言（第三十五批 D5b5c，待真实复验）

- **现象**：维护者 2026-11-22 Windows 已对 E-077 修补版完成 D5b5b **16/16**、D5b5c **14/14** 离线回归、`vp check` **401/253 零告警错误**、`docs:check` **89**、完整 `ready`（680/680 Vitest、62/62 E2E、React/Vue/NestJS 构建）**退出码 0**。同一已撤权 D5b4 工程再次通过 PostgreSQL **READ ONLY** 审计。真实 D5b5b 的 React 第一、第二标签页发布读取均已通过，却在“切回第一标签页并复核”报“工程 API 只读约束或发布 GET 404 不符合预期”，退出码 1；真实 D5b5c 两页已经持有真实 404 并通过同时 pending 检查，却在第二页优先交付后明确报“工程响应数量不符”，退出码 1。**Vue 阶段未覆盖，不得记为通过**。
- **已确认的时序机制**：既有页面只读守卫 `installPublishedReadGuardInPage` 在发出原生 `fetch` 前先向 `paths` 追加请求路径，而在 `Promise.resolve(original(...)).then(...)` 中、真实响应完成后才向 `statuses` 追加 HTTP 状态。Studio 的可见性恢复和 UI idle 不保证所有后台只读 GET 已结束。D5b5b 在最后检查时直接要求 `paths.length === statuses.length`；D5b5c 在新 GET 之前没有等待旧记录结算，却立即要求新请求导致两个数组**同时恰好新增 1**。**尚未获得网络级请求时间线和原始计数，不能断言两次真实失败只因已有 GET 未完成；未排除异常请求或生产状态变化。**
- **最小修复候选**：仅在测试脚本增加 `requireD5b5ReadGuardProgress` 与 `waitForD5b5ReadGuardSettled`，要求守卫存在、`blocked === 0`、两个数组合法且响应数量不反超请求数量；若尚有 `paths` 未对应到 `statuses` 则通过现有 `waitForState` **最多 80 次、每次 150ms** 有界等待真实完成，超时或真实 Fetch 永远未返回仍失败。D5b5b 在每次主动 GET 前后及切回最终对照前结算，D5b5c 在两页分别挂起前、各次释放后和最终检查前结算。保留 `requireD5b5Preserved` 的“每次目标请求与响应严格各增加 1”及原始历史一致检查；保留最终完整 SVG、JSON、IndexedDB 草稿、自动保存、CAS 和零写入断言。**不清理/忽略额外请求，不伪造 404，不允许继续挂起无限等待，不改生产 API/ACL。**
- **防复发**：异步请求计数型安全测试必须在记录基线前确保先前请求结算；等待只解决时间上的未完成，不允许以宽松的总数比较或清空记录绕过额外目标 GET。通过原生 Node 测试覆盖异步一前一后、阻断写入、破损数组、状态数反超与额外 GET 严格拒绝，最终仍需在真实 Keycloak/Chrome 双框架证明。
- **验证边界**：本候选新增 D5b5b **4 项**离线门禁定义（总数由 16 增至 **20**），D5b5c 原 **14 项**不变；最新 HEAD 的 Windows Node、Vite+、文档、完整 `ready`、D5b5b 和 D5b5c 真实浏览器**均待维护者重新验收**。上次 Windows 通过记录适用于**修补前**代码。没有修改或恢复数据库授权、创建工程、写入发布版本、设备控制或生产数据。
- **证据**：本次维护者 D5b4e READ ONLY 与两项真实浏览器失败日志、`scripts/test-oidc-published-runtime-readonly.mjs`、`scripts/test-oidc-studio-revoked-multitab.mjs`、`scripts/test-oidc-studio-revoked-late-multitab.mjs`、PR #121、`docs/VALIDATION.md`。

### E-079 · D5b5c 在第一响应严格核验前切回可见页，混入标签恢复期工程读取（第三十五批 D5b5c，待真实复验）

- **真实验收结果**：维护者 2026-11-22 Windows 显式打印并验证本地 HEAD 为 `baa612ca029ff3f8a3bd6fe75b03ba24c7d85f9b`；同一已撤权 D5b4 工程的 PostgreSQL `READ ONLY` 审计通过，仅缺少 `release:read`，其他三项 ACL 和 D5b1 基线完整。**D5b5b 真实 Chrome/Keycloak 的 React 与 Vue 各自同源双标签页、顺序真实 404、可见性恢复、SVG/草稿/CAS 与零工程写入全部通过**。D5b5c React 已通过两个真实 404 同时挂起与**第二标签先交付**，随后在“后交付第一标签页真实 404”报 `D5b5 双标签读取期间工程请求数量不符`，进程退出码 1；Vue 未执行。末尾 PowerShell 单独运行的 `Write-Host "D5b5b / D5b5c 真实浏览器验收通过"` 不依赖退出码，**不能用作 D5b5c 成功证据**。
- **已确认的测试顺序缺陷**：`scripts/test-oidc-studio-revoked-late-multitab.mjs` 先向第二标签释放原始 404 并完成校验，随后**在第一标签的响应交付和“目标 GET 恰好增加一次”严格断言之前**调用 `switchToTab(browser, second)`，使第一标签恢复可见。该调用可能触发 Studio 正常的可见性恢复只读 GET，并混入本次单一发布读取严格记录比较。现有日志没有曝光安全请求数量或生命周期，**不应断言新增 GET 一定由该切换触发**，亦不能认定生产逻辑存在错误。
- **最小修复候选**：仅将这一处 `switchToTab(browser, second)` **从第一标签的响应交付前移动到两次响应均交付、`requireD5b5Preserved` 均成功之后的最终可见性恢复复核阶段**。第一标签通过真实 CDP 的 `evaluate` 在隐藏状态消费已收到的原始 HTTP 404；浏览器此前已对隐藏第一标签读取 pending 状态，因此无新增执行通道。最终仍切回第一标签检查 SVG、工程 JSON、IndexedDB 草稿摘要、自动保存、CAS 和两个标签零工程写入。保持原有顺序 **先第二页、后第一页**，原始 HTTP 404/no-store/无重定向以及每次**恰好一个**目标 GET/404、守卫日志完整性、所有失败拒绝条件不变。无忽略、清空或篡改背景 GET。
- **防复发**：当安全断言要求恰好一次主动请求时，避免在取基线与核验该请求的窗口内执行会主动改变页面可见性的附加动作；如果要验证最终可见性恢复，应将其作为两个请求严格核验之后的独立阶段。离线测试增加隐藏页消费真实 Response 的独立模拟，验证两页均精确一次 GET、零被阻断写入；模拟无法证明 Chrome 实际会触发哪些后台 GET。
- **验证边界**：新增 D5b5c **1 项**离线测试定义，预计由 **14 增至 15 项**；D5b5b 保持 20 项，E-078 已由维护者 Windows 实测 20/20、14/14、`vp check` 401/253 零告警、`docs:check` 89、完整 `ready` 退出码 0，但它们属于**修补前的 HEAD**。本次候选的 Windows Node、`vp check`、`docs:check`、`ready`、D5b5c React/Vue 真实浏览器均**待重新验收**；不创建或改变数据库、工程 ACL、发布状态和工业设备。
- **证据**：维护者 2026-11-22 最新真实 Windows 日志、PR #121、`scripts/test-oidc-studio-revoked-late-multitab.mjs`、`scripts/test-oidc-studio-revoked-late-gate.cases.mjs` 与 `docs/VALIDATION.md`。

> **2026-11-22 · E-079 Windows 结案补录**：维护者提供后续真实 Windows 完整日志，D5b5c Node **15/15**、`vp check` **401/253 零告警错误**、`docs:check` **89 份**、Vitest **680/680**、NestJS HTTP E2E **62/62**、React/Vue/NestJS 构建及完整 `ready` **退出码 0**；相同已撤权 D5b4 工程通过 PostgreSQL **READ ONLY** 审计。D5b5c **React 与 Vue 两端真实 Keycloak/Chrome** 均完成两个真实 404 同时挂起、第二页先交付、第一页面保持隐藏完成后交付、最终可见性恢复以及 SVG/工程 JSON/草稿/CAS 保持不变，真实浏览器无失败退出。D5b5b React/Vue 顺序双标签专项已在此前真实通过。维护者明确同意合并，GitHub 已核实 PR #121 Squash 合并到 `main@87f50a56fdf4372afdf9d65e2ddef9e476b0bcfc`，**E-079 的 D5b5c 真实浏览器阻塞关闭**。附带日志未打印此次本地 Git HEAD，故不将 Windows 日志严格等同于具体 SHA 的直接证明；这仍不涉及工业设备控制与生产发布授权。

### E-080 · D5b7c 元数据只读审查遗漏原 D5b1 基线保护（第三十五批 D5b7d，待 Windows 复验）

- **现象**：Issue #126 要求核对合法发布目标时同时保护原 D5b1 的未发布基线、审计及 ACL。已合并的 PR #128 只在 `READ ONLY` 事务中校验目标工程自身的迁移、身份、授权、版本摘要和末次发布事件，没有查询或核对原 D5b1 基线。因此在目标元数据一致但原工程发生不应有的编辑/发布/授权漂移时，工具仍可能返回 `RELEASED_METADATA_ONLY`。这是审查工具的覆盖缺口，不是已发现原数据库发生真实漂移，也不代表生产 API 存在相同缺陷。
- **根因**：将 D5b4c 的前置审查复用范围缩减到连接目标和事务保护，却遗漏了 Issue #126 明确要求的“原工程基线”复核；原测试 Mock 只模拟单一工程，不区分原基线和目标工程，因此无法发现遗漏。
- **最小修复**：从 PR #128 合并后的最新主线建立 D5b7d 独立分支，新增纯函数基线校验与 5 项 Node 负向测试；在现有 D5b7c 同一 `REPEATABLE READ READ ONLY` + `ROLLBACK` 事务内，先验证固定原 D5b1 的首版、保存审计、代次 0 / 空发布指针 / 零事件与四项固定 ACL，再查询 D5b7b 目标；原基线不符立即拒绝。扩展原 Mock 区分两工程、验证任意漂移时零目标查询，不改生产服务、数据库、ACL 或发布安全门禁。
- **防复发**：工业安全预检涉及“新目标 + 不得影响原资产”时，测试必须覆盖目标本身与原资产基线，且使用同一个只读快照和明确的租户/工程参数；不能因为已有事务或权限测试就声称原资产未变。审查报告须区分合成 Mock、真实数据库与真实 HTTP 快照三层证据。
- **验证边界**：独立 Node.js 22.16.0 已对新纯函数运行 `node --check` 和 5/5 本地负向测试；**D5b7d 最新 GitHub HEAD 的原生 Node 集成回归、Windows `vp check`、`docs:check`、`ready` 与真实 PostgreSQL READ ONLY 均待实测**，不得提前关闭。真实已发布夹具尚未确证存在，生产 `ProjectReleaseSafetyGate` 继续 fail-closed；未执行任何数据库写入、ACL 恢复或正式发布。

> **2026-11-22 · E-080 Windows 结案补录**：维护者提供 D5b7d PR #129 的真实 Windows 质量日志：原 D5b1 基线 **5/5**、原只读事务回归 **14/14**、Vite+ **409 文件格式正确 / 261 文件零警告错误**、`docs:check` **89 份**、Vitest **682/682**、HTTP E2E **62/62**、React/Vue/NestJS 构建及完整 `ready` 通过。经最新 HEAD `a3168d553cf030f6bcd5130c4fb7ac6ef9acf549` 与初始审查 HEAD 比较，仅有排版调整；按明确授权 Squash 合并到 `main@fb320f4731cd59535c0bd00222be93ce3fe486b7`，**E-080 离线基线缺口已关闭**。这仍未包含原 D5b1 的本次真实数据库 READ ONLY 审计或任何真实已发布工程的 `verified → denied` 实验，Issue #126 继续开放。

### E-081 · D5b7c 目标 ACL 在 SQL 层预过滤导致异常授权不可见（第三十五批 D5b7e，待 Windows 复验）

- **现象**：Issue #126 规定真实只读审查必须覆盖授权状态，已合并 D5b7c 的目标 ACL 查询却限定 `subject_id = $3 AND permission = 'release:read'`。当目标工程同时存在其他主体授权、多余正式发布权限或不完整基础 ACL 时，这些行在查询阶段就被剔除，下游 D5b7b 元数据分类器仅看到一行正常读取授权，可能仍给出 `RELEASED_METADATA_ONLY`。原 D5b7d 只保护 D5b1 基线，没有覆盖目标全量 ACL。此次发现是审查脚本缺口，**并无数据库遭到真实越权或发布状态漂移的证据**。
- **根因**：用“是否存在单项读取权限”的查询结果代替“整个工程授权集合是否符合预期”，模拟行集也仅包含该读取权限，致使额外 ACL 被过滤的路径无测试覆盖。
- **最小修复**：从 PR #129 合并后的最新主线创建 D5b7e 独立分支，在同一 `REPEATABLE READ READ ONLY` + `ROLLBACK` 中按可信租户和工程读取全量 `subject_id, permission`；严格核对原主体三项基础 ACL、第四项唯一 `release:read`，或只读拒绝态，异常主体、重复、多余发布权限及缺少基础 ACL 均在目标发布指针查询前拒绝。通过全量校验后仅将规范化的零行或单行交给原分类器。新集成 Mock 增加 3 项测试定义、完善真实查询参数断言。
- **防复发**：涉及 ACL 集合完整性的测试必须使用**不按具体权限预过滤的真实查询形状**，主动注入跨主体与多余权限行并证明读取门禁拒绝。不能只根据过滤后的“命中目标授权”就声称整个 ACL 正常。只读工具与业务权限服务的语义应分别报告，不以离线 Mock 冒充正式运行验收。
- **验证边界**：已完成 GitHub 源码/Schema/既有 D5b4 ACL 契约核对；新 D5b7e HEAD 的 17 项 Node、Windows Vite+、文档及 `ready` 尚未实测。未执行 PostgreSQL 写入、ACL 恢复、真实发布或撤权，独立已发布夹具仍无存在性证据。

### E-082 · ADR-0070 状态附加审批说明导致 docs:check 再次失败（第三十五批 D5b8，修复待复验）

- **实际现象**：2026-11-22 维护者在 Windows 验收 PR #132 时，`pnpm run docs:check` 报 `ADR 状态无效：0070-isolated-published-fixture-safety-review.md`，退出码 1；`pnpm run ready` 虽通过 Vite+ 格式/Lint、682/682 单测、各项离线专项和 62/62 HTTP E2E，仍在末尾文档检查失败并退出码 1。终端随后独立执行的绿色 `Write-Host` 不能证明 `ready` 通过。没有任何证据显示此次错误涉及数据库或运行时业务。
- **根因**：ADR-0070 将状态写为 `- 状态：Proposed（待维护者与工业安全专项评审，**未授权实施**）`。仓库现行 `scripts/validate-docs.mjs` 严格要求整行等于 `- 状态：Proposed` 等枚举值。此问题与已经记录的 **E-019** 完全同类；编码前虽重读复盘，却没有将该 ADR 状态的形式校验真正应用到新增文件，导致同类错误复发。
- **最小修复**：仅把 ADR-0070 状态改为独立的 `- 状态：Proposed` 与下一行 `- 审批：待维护者与工业安全专项评审，**未授权实施**`。不放宽文档校验器、不把 Proposed 改为 Accepted、不修改工业安全门禁、代码、数据库或 ACL。
- **防复发**：新增 ADR 时在提交前对最终文件应用与 `validate-docs.mjs` 完全相同的枚举行正则，并优先运行真实 `pnpm run docs:check`；任何附加说明必须单独成行。最终质量链的成功信息必须绑定实际 `$LASTEXITCODE -eq 0`，不能把中途单测通过和后续手动打印的绿色提示当成整个 `ready` 成功。
- **验证边界**：已在 GitHub 修复分支上用**仓库原有严格 ADR 状态正则**检查修正文本符合要求；原 Windows 日志仍是修复前 `docs:check` / `ready` **失败**。**修复后的实际 Windows `docs:check`、`vp check` 与完整 `ready` 尚未执行**，不可声称本批最终质量链通过。
- **证据**：维护者 2026-11-22 D5b8 Windows 日志、PR #132、ADR-0070、`scripts/validate-docs.mjs`、E-019、`docs/VALIDATION.md`。

## 三、从已发生问题提炼的预防性门禁

以下是**防复发规则**，并不表示每项都曾发生真实事故：

- **依赖与锁文件**：根 `pnpm-workspace.yaml` Catalog、消费端 `package.json` 与 `pnpm-lock.yaml` 必须保持一致；新增依赖应使用仓库 pnpm Skill 推荐的原生命令生成锁文件。不要手工编造完整 lockfile 或只改 manifest 就声称完成安装。执行 `pnpm install --frozen-lockfile`、`pnpm run deps:check`。
- **Prisma 迁移**：`prisma generate`、Schema 静态注释检查和 `ready` **不能代替真实 PostgreSQL 迁移测试**。任何有写入行为的测试必须连接明确确认的隔离测试库；未经用户明确授权不能修改现有开发或生产数据库。
- **OIDC 与工程权限**：身份、Issuer、Tenant、ACL 及用户数据不能从不可信客户端推断；认证/CSRF/工程 ACL 未完成时保持 `SCADA_OIDC_ENABLED=false` 和服务端 fail-closed，不开放半成品工程接口，也不开放工业设备写入。
- **Vue/React 对等**：共用 Core、工程 Schema、Tag 规则和 API 契约；涉及浏览器存储与 UI 的改动必须安排真实浏览器双框架互通验证。
- **GitHub 审批**：AI 创建或维护 Draft PR 时，必须立即将 Assignee 设为实际 GitHub 账号 `@adui-dev` 并读取 GitHub 返回结果核对；未经维护者本次明确授权不得合并。
- **日志与文档**：修复后的测试结果要记录所用分支/提交、实际命令与退出码；历史失败日志可以保留，但要追加明确的最终结果，不能留下容易误读的“当前仍失败”表述。

# E-083 · D5b8a 发布门禁测试重复遗漏 Vitest Mock 泛型（第三十五批，已关闭）

- **现象**：维护者在 Windows 执行 `vp check --fix` 时，对 `apps/server/src/projects/project-release-safety-gate.spec.ts:77` 的 `const query = vi.fn();` 报 `vitest(require-mock-type-parameters)` 警告 1 条、错误 0 条；终端仅显示格式化完成，不能认定 `vp check` 通过。此次无证据表明发布事务或工业设备发生变更。
- **根因**：新增安全门禁负向测试时未落实已存在的 **E-005**（Vitest Mock 必须显式声明函数签名），在仅检查 SQL 零调用的 Mock 上使用了无泛型 `vi.fn()`。
- **最小修复**：在原 PR #133 的同一测试文件，仅将其修改为 `vi.fn<() => Promise<unknown[]>>()`；Mock 仍不实际执行，原 `expect(query).not.toHaveBeenCalled()` 保持不变，不改 `ProjectReleaseSafetyGate`、NestJS 接口或任何发布权限。
- **防复发**：新增 `vi.fn` 时先查看仓库类似测试的签名写法，始终显式传入类型参数；审查提交前搜索新增测试中的裸 `vi.fn()`，执行 `vp check` **无警告**，不要把 `vp check --fix` 的“格式化完成”视为质量链成功。
- **验证结果**：维护者 2026-11-22 Windows 实测：`vp check` **412 个文件格式正确、264 个受检文件零警告/错误**；`pnpm run test:unit` **58/58 文件、688/688 项**（门禁 6/6），`docs:check` **89**，完整 `pnpm run ready` 包括 NestJS HTTP E2E **62/62**、React/Vue/NestJS 构建均执行成功。该日志未输出本地 HEAD SHA，不能无证据地将测试绑定到远端最终 HEAD；本条原始 Mock 泛型警告已有零告警复验，**E-083 已关闭**。之后对 PR #133 E2E 非空阻塞诊断的新增测试改动，仍需单独重新验收，不能沿用该日志。
- **证据**：维护者 2026-11-22 Windows Vite+ 警告原文、PR #133、E-005、`docs/VALIDATION.md`。

##

# E-084 · HTTP 失败日志默认 err 序列化保留堆栈与本机路径（D5b8g，已关闭）

- **现象**：维护者 2026-11-22 Windows `ready` / HTTP E2E 日志包含预期的 HTTP 503 拒绝，但 Pino HTTP 失败记录仍自动带有 `err.message` 和 `err.stack`，堆栈中出现本机工程绝对路径。已有日志未证明真实密钥泄漏；风险在于将来某些错误可能携带其他内部细节。该 HTTP 503 属于测试成功覆盖的拒绝行为，不能混淆为 E2E 失败。
- **根因**：`createHttpLoggingOptions` 已设置 `req` / `res` 白名单序列化和常用键名 `redact`，但缺少 `err` 序列化器；Pino 对失败请求的默认错误序列化会包括原始消息和调用堆栈，常见敏感字段名称的 `redact` 不会自动消除自由文本里的本机路径。
- **最小修复**：仅在既有 `apps/server/src/observability/http-logging.config.ts` 的 `serializers` 下新增 `err(_error: unknown)`，返回唯一固定 `{ type: "HTTP_ERROR" }`；不读取传入错误、不依赖异常属性、不修改原有请求 ID、方法、响应状态、日志等级、HTTP 状态码或安全拒绝逻辑。新增三项 Vitest 用例覆盖异常消息/堆栈/原因/任意附加字段、恶意 getter，以及实际 Pino JSON 输出对原始异常和 URL 的脱敏。此修复仅保护该 Pino HTTP 序列化入口，不承诺应用其他自定义日志调用的所有自由文本均已审计。
- **防复发**：修改 Pino / `pino-http` 相关配置时，必须分别检查 `req`、`res`、`err` 三个默认日志对象的输出；不因 `redact` 存在就认定异常消息、堆栈已安全。测试不允许以真实凭据、生产设备地址或生产数据库连接串作为样例。
- **验证结果**：维护者 2026-11-22 Windows 在精确 PR #139 HEAD `dd0c72ec3ddfebde701c4d8bd4fc811454a193bd` 执行单测 **702/702**（HTTP 日志 7/7）、HTTP E2E **63/63**、`vp check` **413 文件格式正确/264 受检零警告错误**、`docs:check` **90 份**、完整 `pnpm run ready` 与 React/Vue/NestJS 构建，均实际通过。HTTP 503 E2E 日志中的 `err` 仅含固定 `type: HTTP_ERROR`，不再含 `err.stack` 或本机路径。该结果属于 HTTP 日志脱敏专项，不代表其他自定义日志均通过全域审计。经维护者明确授权，PR #139 Squash 合并至 `main@ba1fa7f896ea57d6dfa9516f645bd460ac7955c0`，**E-084 已关闭**。
- **证据**：维护者 D5b8f Windows 验收日志、`http-logging.config.ts`、`http-logging.config.spec.ts`、`docs/VALIDATION.md`。

## 四、如何持续更新

遇到 AI 造成的新错误时，修复后在「已经发生过的错误」中新增连续编号，至少记录：

| 字段       | 必填内容                                   |
| ---------- | ------------------------------------------ |
| 编号与场景 | `E-010` 起递增，注明模块/批次              |
| 现象       | 真实错误、警告、失败用例或截图结论         |
| 根因       | 已查证的代码或流程原因；未确定时写“待确认” |
| 避免       | 下一次编码前可执行的约束                   |
| 验证       | 能够复验的真实命令、用例或人工步骤         |
| 证据       | 对应代码、PR、ADR、VALIDATION 或 HARNESS   |

新案例不应包含密码、令牌、内部网络/生产设备地址、个人身份信息和完整带凭据日志。只记录可复用的技术结论，不以“记住了”代替入库。

**每次下一项代码改动开始之前，重新从本文件第一节读起。**

> **2026-11-17 E-031 结案补录**：维护者在 Windows 最新复验中确认 React/Vue 类型检查均通过，`vp check` 333 个文件格式正确、188 个受检文件零告警，`ready` 包含 558/558 单测及 49/49 HTTP E2E、双框架及服务端构建成功，双框架 `test:projects:oidc:resume` 的 401/404/远端版本变化模拟全部通过（专项退出码 0）。Vue 同类 TS2339 已在原分支按相同的独立布尔分类修复。此前独立浏览器曾在新一轮基线载入时报受控错误，具体根因未获独立诊断证据，故只记录复验通过，不推断其根因。完整日志未包含本机 HEAD SHA，不能冒充 GitHub 最新文档提交的复验记录。

### E-085 · D5b9n 报警订阅外部取消函数重入会干扰新会话（D5b9o，已关闭）

- **现象与证据**：静态审查 PR #153 合并后的 `AlarmSubscriptionAdapter.stop()`，发现先调用可由宿主实现的 `cancelCheck/unsubscribe`，最后才撤销 `controller` 中的当前基线与令牌。取消函数若同步重入 `start()`，可能让新会话沿用旧令牌和代次；旧 `stop()` 随后仍有机会清空新会话。已定位为源码可重入缺口，**尚无 Windows 故障日志或工业现场事故证据**。
- **原因**：将外部可重入的资源清理置于本地会话失效之前；原 `start()` 仅通过 `running` 判断资源安装是否仍有效，没有再次核对原令牌；旧 `start` 发生异常时可能误停止重入建立的新会话。
- **最小修复候选**：先清空当前运行标记、资源引用，再通过 `controller.disconnect` 撤销旧基线和令牌，最后用 `try/finally` 依次尝试两项取消。订阅和调度返回后同时核对运行标记及原令牌；旧会话的异常处理只有在令牌仍匹配时才停止。新增 4 项测试，包含重入、安装异常和两次取消均抛错。外部取消函数抛错时不声称其实际完成释放。
- **防复发**：任何第三方 `unsubscribe/cancel/close`、回调或定时器清理都应按**先使内部会话失效、再调用外部回调**检查，并增加同步重入和旧初始化返回的回归测试；不可仅通过代次数字识别回调身份。
- **验证结论**：维护者 2026-11-23 Windows 复验 PR #154：订阅适配器定向测试 **17/17**、`vp check` **435 格式文件/286 受检零警告错误**、文档 **90**、中文文案 **310**；按明确授权 Squash 合并至 `main@255c5a2ec3b88f0dd4dc54894cb6c03dda0aca6d`。此验证不代表真实取消函数可保证成功释放网络资源，也不代表 FR-011 工业安全验收完成。

### E-086 · D5b9o 重入测试在条件分支内使用 expect（PR #154，已关闭）

- **现象与证据**：维护者 Windows 执行 `vp check --fix` 时，`packages/core/test/alarm-subscription-adapter.test.ts:280` 报 `vitest(no-conditional-expect)` **1 条警告、0 错误**。格式化完成不等于零警告通过；没有本批定向测试或再次 `vp check` 成功证据。
- **根因**：为检查周期取消回调重入时“旧基线已清空”，将 `expect(adapter.snapshot().baseline).toBeNull()` 直接写进 `if (cancellations === 1)` 内，重复违反既有 E-003 的 Vitest 规则。
- **最小修复候选**：保持原有重入测试逻辑，在第一次取消的分支内只记录布尔值 `baselineClearedBeforeCancellation`，在 `adapter.stop()` 返回后的测试主流程以 `expect(...).toBe(true)` 断言；若首次取消未发生，默认 `false` 亦使测试失败，不能把未发生重入误判通过。不改业务函数、令牌顺序及公共接口。
- **防复发**：在嵌套回调、条件或循环中先收集结果，`expect` 放在测试主体；编码前必须复查 E-003，`vp check --fix` 出警告时单独修复并运行不带 `--fix` 的 `vp check`。
- **验证结论**：维护者 2026-11-23 Windows 已重新运行 17/17 定向测试及 `vp check`（435 格式文件、286 受检零警告错误）、`docs:check`（90）、`messages:check`（310），此前条件式断言警告已实测消除。PR #154 经授权 Squash 合并，E-086 关闭。

### E-087 · D5b9o 外部取消异常会覆盖订阅原始故障（D5b9p，已关闭）

- **现象与证据**：静态审查 `main@255c5a2ec3b88f0dd4dc54894cb6c03dda0aca6d` 的 `AlarmSubscriptionAdapter`：`stop()` 中 `try/finally` 的订阅取消异常会覆盖周期取消异常；`start/forward` 先遇到订阅、调度或时钟错误再执行 `stop()` 时，取消异常可能覆盖原始故障。该问题由实际源码控制流支持，**并无已复现的工业现场事故或本批 Windows 失败日志**。
- **根因**：资源清理虽保持尝试顺序与内部令牌失效，但没有统一记录多个外部故障对象；清理过程中二次抛错会覆盖上一个异常。
- **最小修复候选**：分别捕获两项取消异常并保留其顺序；单项失败原样抛出，双项失败使用中文固定消息 `AggregateError`。原始业务故障伴随清理失败时，外层 `AggregateError` 保留 `[原始故障, 清理故障]`；仅对仍有效的旧令牌执行清理，避免影响已经重入的新会话。修改原有断言、增加 3 项异常路径单测定义，不改公开 API。
- **防复发**：受控回调中调用外部 `cancel/unsubscribe/close` 应测试单项失败、全部失败、主故障叠加清理失败及最终会话失效。聚合的异常对象**不得直接写入未脱敏日志或返回浏览器**，参考 E-084。
- **验证结论**：维护者 2026-11-23 Windows 已运行 PR #155 报警订阅适配器单测 **20/20**、`vp check` **435 格式文件/286 受检零警告错误**、文档 **90** 与中文文案 **310**；按明确授权 Squash 合并至 `main@bec400c3cb8ad8cef22416712eaaf481e1e9105d`。异常保留验证不等于外部取消函数成功释放网络资源，也不代表工业报警已获生产验收。

### E-088 · 报警订阅调度未执行时读取仍可能暴露超龄基线（D5b9q，已关闭）

- **现象与证据**：静态审查 PR #155 合并后的 `AlarmSubscriptionAdapter.snapshot()` 发现它仅返回 `controller.snapshot()`，依靠外部 `every()` 调用 `checkFreshness` 才会失效。若注入调度器暂停或执行延迟，外部读取者可能获得超过 `maxAgeMs` 的旧 GOOD 基线。该结论来自代码控制流，**没有维护者 Windows 失败日志或工业现场故障证据**。
- **根因**：把后台时效检查当作读取数据的唯一时效保护，缺少读取边界再次核验；外部调度的实际间隔并非 Core 可以保证。
- **最小修复候选**：不新增时钟或网络依赖，仅在 `AlarmSubscriptionAdapter.snapshot()` 对正在运行且持有的基线，通过现有注入 `nowMs()` 同步调用 `controller.checkFreshness`；复用原有 `forward/stop` 完成过期后撤销和清理。无基线等待期、已停止订阅时不读取时钟。新增 4 项测试定义，覆盖调度未触发而基线过期、正常读取稳定、读取时钟故障清理及等待初始快照不读取时钟。
- **防复发**：工业候选数值的读取边界不能把外部调度准确性视为已证明；任何能对外返回旧数据的入口都必须有明确的新鲜度、质量与会话归属前提。读取发生的状态失效与异常传播要写清楚，不要把原始快照引用当作可永久复用的合法候选。
- **验证结论**：维护者 2026-11-23 Windows 已执行 PR #156 订阅适配测试 **24/24**、`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90 份**与 `messages:check` **310 个自有文件**。经明确授权 Squash 合并至 `main@fe02273d38d3291c2483061dbe8990b6024deff0`。此防护不能清理调用方此前缓存的旧状态，也不证明真实工业数据源或调度时钟可信。

### E-089 · 新鲜 delta 可续接已超龄的旧报警序列基线（D5b9r，已关闭）

- **现象与证据**：静态审查 `main@fe02273d38d3291c2483061dbe8990b6024deff0` 的 `transitionAlarmBaselineSession`：在 `delta` 路径直接调用 `advanceAlarmTagDeltaBaseline`，后者只检查**本次输入**的时间窗口、质量和递增序列。若外部定时检查与适配器 `snapshot()` 均未执行，旧基线已超龄，新的同代次有效 delta 仍可能被接受。尚无真实设备采集故障或本批 Windows 测试失败的证据。
- **根因**：将“旧基线合法”的建立时事实视为持续有效，缺少在续接序列前针对**先前基线本身**的时效复核；D5b9q 只防护适配器读取，不能覆盖直接归约和新 delta 输入路径。
- **最小修复候选**：在共享会话归约器的已核验 `delta` 分支，调用既有 `classifyTimelyNumericAlarmSample` 对旧基线重新检查时间窗口。旧基线超龄或位于未来时清空基线并拒绝当前 delta，包括未更新目标 Tag 的增量；只有同代次合格 snapshot 可重建。未核验来源保持已有 `UNVERIFIED_SOURCE` 优先级，精确最大年龄端点不误拒绝。
- **防复发**：时间敏感的状态推进必须同时验证当前输入与其依赖的历史基线，不应只在读操作或周期调度中校验时效。跨阶段消息处理应测试漏调度、无读操作、超时、未来时钟、边界和后续重建路径。
- **验证结论**：维护者 2026-11-23 Windows 已执行 PR #157 会话归约器 16/16、订阅适配器 25/25（合计 **41/41**），`vp check` **435 个格式文件/286 受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。PR 经明确授权 Squash 合并至 `main@54cec31bd1e7a6c1ae0d1e1a0b3d2a128515e845`，E-089 关闭。该验证仍不证明独立底层增量 API 已完整阻断超龄基线，也不证明可信数据源或工业报警可用。

### E-090 · 直接调用底层增量 API 仍可绕过旧基线时效保护（D5b9s，已关闭）

- **现象与证据**：静态审查 `main@54cec31bd1e7a6c1ae0d1e1a0b3d2a128515e845` 中的公开函数 `advanceAlarmTagDeltaBaseline`：其检查旧基线 Tag 和序列后只验证新读数的质量与时效，未复查旧基线的 GOOD、数值或服务器时间。D5b9r 的保护位于会话归约器内，直接调用该公开函数仍能接受超龄或异常旧基线。未有生产现场事件或本批 Windows 失败日志。
- **根因**：把调用方会使用高层归约器当作低层公共 API 的前置条件，但并无签名或类型强制保证；历史测试夹具也让原本超龄的基线被当作合法输入。
- **最小修复候选**：在低层函数验证来源、消息种类、会话代次及目标 Tag 后，复用 `classifyTimelyNumericAlarmSample(previous, nowMs, maxAgeMs)` 阻断旧基线超龄、未来、坏质量或非数值。拒绝不返回数值或新基线，空增量也不得掩盖过期。修正原「合法」测试夹具为年龄 1000ms，并增加 6 项直接调用测试（包含最大年龄边界和来源拒绝优先级）。原高层归约器防护保持不变以避免破坏其拒绝语义。
- **防复发**：对公开提供的分层 API，应分别在低层入口验证所有关键前置条件，不得仅依赖上一层调用者；测试夹具必须满足它声称的全部输入约束，不能依赖实现缺口作为成功条件。
- **验证结论**：维护者 2026-11-23 Windows 已执行 PR #158 三份关联测试 **56/56**、`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90**、`messages:check` **310**；在明确授权下 Squash 合并至 `main@ac39b5876fa2f255d993b0e8665cad51fe675bff`。这不能证明源认证、可信时钟、生产报警规则或工业现场安全。

### E-091 · 同会话第二次快照能够重置已接受的报警序列基线（D5b9t，待 Windows 验收）

- **现象与证据**：审查 `main@ac39b5876fa2f255d993b0e8665cad51fe675bff` 的 `transitionAlarmBaselineSession`：每次本代次 `change.kind === "snapshot"` 都重新调用 `establishAlarmSnapshotBaseline`，没有先判断 `state.baseline` 是否已建立。有效的第二份 snapshot 可能把严格递增的序列从 5 重设为 1，再接收在旧基线下本应视为倒退的 delta。该风险来自可达的源码控制流，尚无现场生产事故证据。
- **根因**：将初始快照当成可在任意时刻重复应用的读数，忽视“每个订阅会话只能先建立一次初始基线、后续依靠严格递增 delta 推进”的约束；单独验证快照的质量、时间或会话代次不能防止同代次序列重置。
- **最小修复候选**：在共享归约器已有基线的 snapshot 分支直接返回 `BASELINE_INVALIDATED/SNAPSHOT_ALREADY_ESTABLISHED`，不接受完全相同、更低或更高序列的二次快照。复用现有托管器撤销令牌、订阅适配器清理资源的路径。允许受控上游在显式重启并递增代次后重新接受新的首次快照。新增 5 项测试定义，覆盖纯归约、托管器、活动订阅及同步初始化回调。
- **防复发**：所有以 snapshot 初始化严格递增数据流的状态机都必须区分“首次初始化”和“已建立后重复初始化”；同代次重同步应作为异常信号 fail-closed，真实重新订阅必须明确分配新代次。
- **验证边界**：D5b9t 仅提交代码与测试定义，尚无维护者 Windows 定向测试或 `vp check`、文档和中文文案检查结果。此处令牌身份仅用于本进程回调隔离，不是来源身份认证；FR-011 生产报警仍未实现。

### E-092 · D5b9t 旧测试未同步重复快照拒绝优先级（PR #159，待 Windows 复验）

- **现象**：维护者 2026-11-23 Windows 定向回归，会话归约器 17/18、托管器 10/10、订阅适配器 27/27，合计 **54/55**，命令失败。原测试在已有基线时再次输入坏质量 snapshot，期望 QUALITY_NOT_GOOD，实际 SNAPSHOT_ALREADY_ESTABLISHED；基线已清空。没有本轮后续检查结果。
- **根因**：D5b9t 已将同代次第二份 snapshot 视为非法重初始化，安全拒绝优先于其数值质量检查；旧测试断言仍依赖先前优先级，测试未与新契约同步。此失败不能证明生产快照防护失效。
- **最小修复**：仅调整 packages/core/test/alarm-baseline-session.test.ts 原用例，保留未核验 delta 的拒绝断言；为已有基线重复坏质量快照断言 SNAPSHOT_ALREADY_ESTABLISHED；为无基线首次坏质量快照独立断言 QUALITY_NOT_GOOD。两种路径都必须保持 baseline 为 null。生产代码、公共 API、其余用例均不改。
- **防复发**：修改状态机拒绝优先级时，应检查旧测试是否错误复用已有基线夹具，将首次初始化和重复初始化的负向场景分开断言；不能为通过而削弱 fail-closed 保护。
- **验证边界**：54/55 是修复前 Windows 结果，修复后的 55 项 Vitest、vp check、docs:check 和 messages:check 均待 Windows 复测。FR-011 来源认证、报警触发、确认授权和不可变审计仍未实现。
- **证据**：维护者 Windows 日志、PR #159、packages/core/test/alarm-baseline-session.test.ts、docs/VALIDATION.md。

> **2026-11-23 · E-091 / E-092 结案补录**：维护者 Windows 在修复旧断言后实测三份 Core 定向测试 **55/55**、`vp check` **435/286 零警告错误**、`docs:check` **90**、`messages:check` **310**。GitHub 按明确授权 Squash 合并 PR #159 至 `main@8cbd1d721f8e2a2c7b83733ff64bdb88b28d0dd6`。此前 E-091/E-092 中的“待 Windows 复验”是历史阶段陈述，已由上述单批质量验证关闭；不代表真实数据源认证与工业报警实现。

### E-093 · 失效后的纯归约器仍能在同一代次接受新快照（D5b9u，待 Windows 复验）

- **发现方式**：审查 PR #159 合并后的 `transitionAlarmBaselineSession`：失效时只把 `baseline` 清空。原 `alarm-baseline-session.test.ts` 中的序列倒退和超龄测试甚至明确断言在同一代次通过 snapshot 恢复为 `BASELINE_ESTABLISHED`。这是可达的公开纯函数路径，而不是现场事故或受控托管器已失效的证据。
- **根因**：归约器使用 `baseline: null` 同时表示「新会话尚未初始化」与「本会话已被拒绝并终止」，导致同代次后续 snapshot 重走初始化逻辑；Controller 和订阅适配器虽有令牌撤销但无法覆盖直接使用纯归约 API 的调用者。
- **最小修复**：在 `AlarmBaselineSessionState` 增加只读可选终止标记 `invalidated?: true`，所有 `BASELINE_INVALIDATED` 都清空数值并写入该标记；同代次所有后续操作固定 `SESSION_INVALIDATED` 且保留原冻结状态，旧代次保持忽略；只有显式 `restartAlarmBaselineSession` 严格递增代次才可接受新的首次 snapshot。原有直接同代次恢复断言改为拒绝，新增三项纯归约器回归，托管器一处对象断言同步；不修改 Controller/Adapter 生产逻辑。
- **防复发**：状态机不能单用数据值 `null` 同时表达「尚未初始化」和「明确终止」，否则新的初始化消息可能复活已经失效的会话。对可独立调用的公共层接口同时覆盖首次失败、后续重入、超时、旧代次、显式重启和冻结状态；纯函数终止标记不等于来源身份认证，外部仍需持有受控令牌。
- **验证边界**：本批仅有源码及测试定义，目标会话归约器 **21 项**、托管器 **10 项**、适配器 **27 项**，合计 **58 项**。D5b9u 最新候选尚无维护者 Windows 定向 Vitest、`vp check`、`docs:check`、`messages:check` 实测；不得提前关闭 E-093。未修改真实工业网关、报警规则、确认、审计或正式发布 Gate。
- **证据**：PR #159 已合并代码、D5b9u 功能分支、`packages/core/src/alarm-baseline-session.ts`、两份相关测试、`docs/VALIDATION.md`。

> **2026-11-23 · E-093 结案补录**：维护者 Windows 已实测 PR #160 Core 定向测试 **58/58**、`vp check` **435/286 零警告错误**、文档 **90** 份及中文文案 **310** 个文件通过。经维护者明确授权，GitHub 核对最后一次仅排版提交并将 PR #160 Squash 合并至 `main@8f09f296fc5c3fc5df1c6633939ce80414e137f8`。E-093 的同代次复活问题已在本批门禁验证关闭；不代表工业生产系统已认证。

### E-094 · 直接调用低层序列比较仍可能续接超龄报警基线（D5b9v，待 Windows 复验）

- **发现方式**：在 D5b9u 合并后静态审查公开 `classifyOrderedNumericAlarmSample`，该函数只验证新读数的 GOOD、数值、时间窗口，以及旧读数格式、Tag ID、序列号；不复核旧基线是否仍有 GOOD 质量、有限数值和当前时效。因此直接调用它、或通过 `classifySessionBoundNumericAlarmSample` 的同代次包装，可能接受与旧失效基线关联的新候选。尚无工业现场事故证据。
- **根因**：D5b9s 只为更高层的公开 `advanceAlarmTagDeltaBaseline` 增加旧基线复查；更底层公共序列函数沿用「旧基线初次接受后永久合法」的假设。既有两个旧测试夹具甚至将年龄 2000ms 的前一读数用于 1000ms 最大年龄的所谓合法场景，没有暴露缺口。
- **最小修复**：仅在底层序列函数检查新读数 READY、旧读数存在并与 Tag ID 一致之后，复用 `classifyTimelyNumericAlarmSample(previous, nowMs, maxAgeMs)` 拒绝坏质量、非数值、超龄和未来旧基线。保留原有拒绝枚举、当前输入优先级、序列严格递增与端点规则。两份测试夹具修正为合法年龄 1000ms，新增 3 项直接序列和 1 项代次包装回归，原有负向断言不删除。上层复查保持不变。
- **防复发**：层级公开 API 的每层都要重新审查其依赖的历史状态合法性，不能把某上层调用者的安全检查当成所有直接调用都成立的前提。测试正常输入必须实际满足时间边界；新增反向回归应同时覆盖坏质量、数值、过去、未来及精确上限端点。
- **验证边界**：本轮候选只有 GitHub 源码和测试定义，关联六份文件的 Windows 回归目标为 **89** 项，`vp check`、`docs:check`、`messages:check` 均待维护者复测；未执行真实工业采集、授权确认、审计、数据库或全量 ready。不能将静态核对写成测试通过。
- **证据**：合并后主线的 `packages/core/src/alarm-tag-sequence.ts`、`alarm-tag-delta.ts`、两份相关测试文件、PR #160 与 `docs/VALIDATION.md`。

> **2026-11-23 · E-094 结案补录**：维护者 Windows 在 PR #161 实测六份 Core 关联测试 **89/89**、`vp check` **435/286 零警告错误**、文档检查 **90**、中文文案 **310**；GitHub 确认无冲突和未解决审查意见，按明确授权 Squash 合并至 `main@0db4b4f48511a5d6d6e7606586a16f12c6500088`。E-094 的底层旧基线复查缺口已获得本批定向验收，原“待 Windows”仅为修复前历史阶段。未进行真实工业采集、来源认证或完整 ready。

### E-095 · 递增序列可携带倒退服务器时间推进报警候选（D5b9w，待 Windows 复验）

- **发现方式**：审查 D5b9v 合并后的 `classifyOrderedNumericAlarmSample`，发现它先确认新旧 Tag 样本分别有效，再只比较 `sequence` 严格递增。两条 `serverTimestamp` 即使出现先后倒退，只要都在有效窗口内，下一条仍可返回 `READY`。这是源码构造可达的候选输入路径，并没有现场采集事故证据。
- **根因**：序列顺序与服务端时间窗口校验独立，缺少针对同一会话**新旧服务端时间相对顺序**的判定。D5b9v 的旧基线有效性检查不能自动阻止尚未过期的旧时间。
- **最小修复**：仅在 `alarm-tag-sequence.ts` 对旧基线合法且新序列递增的分支增加 `Date.parse(input.serverTimestamp) < Date.parse(previous.serverTimestamp)`，拒绝原因 `SERVER_TIMESTAMP_REGRESSED`；仍允许相同毫秒时间，且从不使用未经证实的 `sourceTimestamp` 决定顺序。新增 5 项用例定义覆盖低层序列、代次包装、增量接口、纯归约终止以及适配器回收。上层沿用既有安全传播，不增加新依赖或设备操作。
- **防复发**：时效检查只能验证样本对本机时钟仍不过期；不能自动证明有序流中的服务端时间没有回拨。报警候选需分别校验时间窗、序列单调和服务端时间非倒退。并保留来源认证、时钟可信性、会话令牌的独立限制；不能仅凭本地时间比较宣称真实数据源可信。
- **验证边界**：本批只在远程分支创建代码和测试，目标六份关联测试 **94 项**，`vp check`、`docs:check`、`messages:check` 与 Windows 原生 Vite+ 均待运行。未变更 SCADA 正式报警触发、确认、审计、NestJS/Prisma、工业网关、UI 或生产发布 Gate；不能提前关闭 E-095。
- **证据**：PR #161 合并代码、D5b9w 候选分支、`alarm-tag-sequence.ts`、五份关联回归及 `docs/VALIDATION.md`。

> **2026-11-23 · E-095 结案补录**：维护者 Windows 实测 PR #162 六份 Core 定向测试 **94/94**、`vp check` **435/286 零警告错误**、文档 **90** 份、中文文案 **310** 个文件通过。GitHub 核验合并前 SHA `37a3e5a12521ad52105d0136b7a72edd27cfa29e`，无未解决审查意见；经明确授权 Squash 合并至 `main@fd783df24b3748870c4a4b3825886cfb560f7152`。E-095 时间倒退保护的定向门禁已完成，但不等于现场采集可信、完整 ready 或生产报警认证。

### E-096 · 等待首份快照时的显式时效检查绕过无效时钟参数（D5b9x，待 Windows 复验）

- **发现方式**：静态审查 PR #162 合并后的 `transitionAlarmBaselineSession`：已建立基线时会通过 `classifyTimelyNumericAlarmSample` 验证 `nowMs/maxAgeMs`，但等待首份快照的 `CHECK_FRESHNESS` 先返回 `WAITING_SNAPSHOT`。可直接构造本代次传入 `NaN`、负数、非安全整数或非法最大年龄而不撤销令牌，再接收首份有效快照的路径。没有现场事故证据。
- **根因**：把 `baseline === null` 视为时效检查可直接成功等待的条件，忽视显式执行检查时受控时钟和窗口配置本身也必须合法；这不同于无基线读取接口根本不访问时钟的设计。
- **最小修复**：只在 Core 归约器的 `CHECK_FRESHNESS` 分支增加与原时效分类器一致的 `Number.isSafeInteger`、非负当前时间、正最大年龄校验，失败返回既有 `BASELINE_INVALIDATED/INVALID_INPUT` 及冻结终止态，不新增枚举；托管器按原逻辑撤销旧令牌，适配器按原逻辑清理订阅。新增 3 项测试定义覆盖无效时间/配置、严格代次及显式重启、定时回调和同步调度安装。其他代次先忽略，断连不依赖时钟，`snapshot()` 无基线不读时钟。
- **防复发**：状态机的等待阶段不能把外部时钟/配置损坏当成正常无数据；对于明确收到的安全检查命令，必须先核验命令自身参数，再决定是否因没有基线而等待。跨托管器与适配器验证失效令牌、旧闭包、取消资源；不要通过无效时钟下主动读取空基线来伪造检查发生。
- **验证边界**：该分支只提交 GitHub 源码与测试定义，关联六份定向测试预期 **97 项**，实际 Windows Vitest、`vp check`、`docs:check`、`messages:check` 尚未执行。未涉及可信源认证、PLC/DCS、报警触发、确认授权、不可变审计、数据库或完整 ready，禁止提前关闭 E-096。
- **证据**：最新主线 `alarm-baseline-session.ts`、D5b9x 分支三份测试、PR #162 与 `docs/VALIDATION.md`。

> **2026-11-23 · E-096 结案补录**：维护者 Windows 实测 PR #163 六份关联测试 **97/97**、`vp check` **435/286 零警告错误**、文档 **90** 份及中文文案 **310** 个文件通过。GitHub 确认最终 HEAD `9364ae11753ba22d642221f27249bf411fc623ec` 仅增加格式化测试排版提交，无未解决审查意见；经明确授权 Squash 合并至 `main@2a0834c454e332ae2d9182748503f95039822091`。E-096 的定向门禁已完成，但不代表现场时钟可信、完整 ready 或生产报警认证。

### E-097 · 显式时效检查会将错代次或错目标基线视为未变化（D5b9y，待 Windows 复验）

- **发现方式**：静态审查 PR #163 合并后的 `transitionAlarmBaselineSession`。公开纯函数在 `CHECK_FRESHNESS` 有基线时只调用质量与时效筛选；可直接构造新鲜且 GOOD 的 `baseline.generation !== state.generation` 或 `baseline.value.tagId !== expectedTagId`，获得 `BASELINE_UNCHANGED`。正常托管器不会主动产生这种错配，尚无工业现场复现证据。
- **根因**：增量路径已经依赖 `advanceAlarmTagDeltaBaseline` 检查基线的代次与 Tag 归属，但独立的显式时效检查路径未实施同样的一致性前提。
- **最小修复**：在归约器 `CHECK_FRESHNESS` 的有效时间参数和非空基线分支先复核 `baseline.generation === state.generation` 和 `baseline.value.tagId === expectedTagId`。不一致分别返回已有 `BASELINE_INVALIDATED/SESSION_MISMATCH` 或 `BASELINE_INVALIDATED/TAG_MISMATCH`，冻结清空基线，禁止同代次复活。不增加枚举或改变外部订阅接口。
- **防复发**：每个公开归约事件的成功结果都应核对其依赖状态的身份归属，不可仅假设已有上游增量入口验证过。分别覆盖错代次、错 Tag、过期、错误质量、旧代次忽略、冻结和显式重启；不将公共纯函数的输入一致性误称作来源认证。
- **验证边界**：当前仅在 GitHub 候选分支定义两项回归；六份关联测试目标 **99 项**，`vp check`、`docs:check`、`messages:check` 均待 Windows 实测；未执行全量 ready、设备协议采集、报警触发、确认、权限或审计。本批不改变生产发布门禁。
- **证据**：`packages/core/src/alarm-baseline-session.ts`、`packages/core/test/alarm-baseline-session.test.ts`、D5b9y 分支、PR #163、`docs/VALIDATION.md`。

> **2026-11-23 · E-097 结案补录**：维护者 Windows 在 PR #164 实测六份 Core 定向回归 **99/99**、`vp check` **435/286 零警告错误**、文档检查 **90** 份及中文文案检查 **310** 个文件通过。GitHub 复核最后 HEAD `b87985092b60e45623ebcecf1c411526591b29fc` 较上轮仅含测试格式调整；经明确授权 Squash 合并至 `main@e8d36863b4887ad151f9e41affed4042556a02a0`。E-097 定向门禁已关闭，不表示完整 ready 或现场工业报警生产验收。

### E-098 · 矛盾失效态可能通过归约返回值继续暴露旧报警基线（D5b9z，待 Windows 复验）

- **发现方式**：静态审查 PR #164 合并后的 `transitionAlarmBaselineSession`。公开状态允许 `invalidated: true` 同时存在非空 `baseline`。本代次事件命中原终止判断后返回原状态，其他代次事件则优先忽略并返回原状态，因此都能在返回的 `state` 内留下过期工艺候选。受控 Controller 正常不会生成此矛盾对象；没有真实工业现场复现。
- **根因**：终止态分支假设 `invalidated` 与 `baseline === null` 总是一致，未在公共纯函数边界阻断可能由直接调用者传入的矛盾组合；旧代次优先忽略可能不经清理回传旧数据。
- **最小修复**：只在归约器完成事件代次合法性校验后、其他代次判断前，检测 `invalidated === true && baseline !== null`，固定返回 `BASELINE_INVALIDATED/SESSION_INVALIDATED` 与新的冻结空基线状态。原有已正确失效状态的对象引用、旧代次忽略、首次快照与递增代次重启语义不变。新增两项纯归约测试定义，未修改其他生产 API。
- **防复发**：公共状态契约若通过多个可独立设置的字段表达安全不变量，要覆盖字段互相矛盾时的返回值内容，不能只测试正常内部工厂产生的对象；任何拒绝结果都不应携带旧的报警候选值。此本地修复不等于可信数据源认证，也不能防止完全伪造新会话状态。
- **验证边界**：D5b9z GitHub 分支只含生产守卫、两项测试定义与文档；六份关联测试目标 **101**，`vp check`、`docs:check`、`messages:check` 待 Windows 验收；未执行完整 ready、工业采集、报警触发、确认权限或不可变审计。
- **证据**：`alarm-baseline-session.ts`、`alarm-baseline-session.test.ts`、D5b9z 分支、PR #164、`docs/VALIDATION.md`。

> **2026-11-23 · E-098 结案补录**：维护者 Windows 在 PR #165 实测六份关联单测 **101/101**，`vp check` **435/286 零警告错误**，文档检查 **90** 和中文文案检查 **310** 均通过。GitHub 确认无未解决审查意见和冲突，按明确授权锁定 HEAD `c5b1a78c4879cbafbda7761a5e1c75640aa6dc1a` Squash 合并至 `main@25a468aa7fc45e0a09712c9295bebb04f6618459`。该定向验收不等于完整 ready、可信工业源认证或正式报警验收。

### E-099 · 报警候选服务器时间允许无时区格式导致跨宿主解释歧义（D5c0a，待 Windows 复验）

- **发现方式**：静态审查最新主线 `validateTagValue` 和 `classifyTimelyNumericAlarmSample`。通用校验允许任意 `Date.parse` 可解析的字符串，报警候选直接比较解析得到的时间。无 `Z` / `±HH:mm` 的日期时间通常按宿主本地时区解释，不同环境可能对同一输入得出不同新鲜度判定。尚无生产设备或真实事故证据。
- **根因**：通用实时 Tag 可解析的宽松格式被直接当作报警候选的严格时间协议；质量、数值、绝对时间窗和服务端时间非倒退校验，均不能弥补输入时间**没有明确时区**时的跨主机解释差异。
- **最小修复**：只在 `alarm-tag-freshness.ts` 的 GOOD 数值候选分支要求服务器时间具有完整日期时间与明确 `Z` 或偏移量，允许等价时区表示；缺少时区抛中文 TypeError，上层依既有异常映射 fail-closed。不改 TagStore、源时间字段、公共枚举或函数签名。新增 5 项测试定义覆盖筛选、初始快照、直接增量、归约终止和订阅资源清理。
- **防复发**：时间是否可被 `Date.parse` 接受，不等于跨语言/跨时区传输语义明确；报警类决策必须同时明确源时间、服务端时间、时区/偏移与可信赋值方的边界。不要为修复候选路径擅自调整通用 Tag Schema 或历史迁移数据，也不能把有时区解释成真实性认证。
- **验证边界**：当前只有 GitHub 远程候选代码和测试定义，八份关联测试目标 **119 项**，`vp check`、`docs:check`、`messages:check` 均待维护者 Windows 实测；未执行真实工业协议/浏览器、服务端可信源认证、报警触发、确认与不可变审计或全量 ready。
- **证据**：`alarm-tag-freshness.ts`、`tag-store.ts`、五份关联测试、PR #165 及 `docs/VALIDATION.md`。

> **2026-11-23 · E-099 结案补录**：维护者 Windows 已实测 PR #166 八份 Core 关联测试 **119/119**、`vp check` **435/286 零警告错误**、文档检查 **90** 份和中文文案 **310** 个文件通过。GitHub 复核最后 HEAD `319e424005cf0bb6a6c77f74037e85f5a93f8678` 的额外提交仅为测试排版，经明确授权 Squash 合并至 `main@abc6c0913c1510da0797c2a6dd9acd6761c9370c`。此验证不代表生产工业报警已完成或完整 ready 通过。

### E-100 · 日期字符串可解析却不存在，导致报警时间被自动滚动（D5c0b，待 Windows 复验）

- **发现方式**：静态审查 D5c0a 合并后的 `alarm-tag-freshness.ts`。明确时区正则只检查年月日的数字形状，`validateTagValue` / `Date.parse` 可能把 `2026-02-30T09:00:00.000Z` 解析为 3 月 2 日相同时刻。独立 Node 22 复现了 2026-02-30、2025-02-29、2026-04-31 的归一化；未发现真实设备事故。
- **根因**：把 `Date.parse` 可解析当作公历日期有效性判断，忽略了宿主对某些越界日的隐式规范化；D5c0a 的明确时区要求不能证明日期实际存在。
- **最小修复**：只在报警候选时效分类器的有时区格式匹配后，对捕获的年月日执行真实公历月长及闰年校验，失败抛 `TypeError("报警服务器时间戳日期无效")`，不产出候选数值。保留现有 GOOD/非数值/时区拒绝优先级、Date.parse 时间窗口、服务端时间非倒退、TagStore 宽松兼容契约及会话失效逻辑。新增五项测试定义，涵盖底层、初始快照、直接增量、纯归约终止和适配器资源清理。
- **防复发**：时间字符串格式合法、能被宿主解析、代表真实公历日期是三个不同的条件。涉及工艺报警候选时，应当检查每项前提；测试在无效日期被归一化后恰位于有效窗口的时钟下运行，避免因超龄而产生假阳性。不得将纯输入格式校验当成可信来源认证。
- **验证边界**：独立 Node 22 日期归一化复现与 7/7 日历规则样例验证不代表项目 Vitest。D5c0b 的八份关联测试目标 **124**，`vp check`、`docs:check`、`messages:check` 均待 Windows 执行。没有工业协议、正式报警规则、授权确认、审计、数据库和完整 ready 实测；发布安全 Gate 保持 fail-closed。
- **证据**：`alarm-tag-freshness.ts`、五份新测试、GitHub D5c0b 分支、PR #166、`docs/VALIDATION.md`。

> **2026-11-23 · E-100 结案补录**：维护者 Windows 在 PR #167 实测八份 Core 关联测试 **124/124**、`vp check` **435/286 零警告错误**、文档检查 **90** 份及中文文案 **310** 个文件通过。GitHub 核对最终 HEAD `1ccf2d7ac7a9fcd7a1cdb17bc71d892fdef9ce87`、11 个修改文件、无未解决意见和冲突，并按本轮明确授权 Squash 合并至 `main@1acb4b1d3750a67f6741ae7899d49c017b8946a8`。E-100 的定向安全回归已验收，不等同完整 ready、可信工业源认证或生产报警上线。

### E-101 · 二十四时表示可被 Date.parse 自动映射为次日零点（D5c0c，待 Windows 复验）

- **发现方式**：静态审查 PR #167 合并后的报警候选时效分类器，发现原有明确时区正则匹配任意两位小时。Node/V8 可将 `2026-02-28T24:00:00.000Z` 解析为次日零点，因而在窗口内得到 `READY`；RFC 3339 §5.6 的互联网时间格式仅允许 00–23 小时，而更宽泛的 ISO 8601 允许 24:00 表达日末。此处是跨格式消费者的一致性风险，不是生产工业事故。参考：https://www.rfc-editor.org/rfc/rfc3339#section-5.6。
- **根因**：D5c0b 只保证公历日期存在，D5c0a 只保证时区明确；将剩余小时范围交给具有 ISO 日末归一化行为的 `Date.parse`，与报警候选期望使用的无隐式跨日格式不一致。
- **最小修复**：在 `alarm-tag-freshness.ts` 的现有时间格式捕获小时并拒绝大于 23 的值，抛 `TypeError("报警服务器时间戳小时无效")`；规范的次日 `00:00` 和日末 `23:59:59.999` 均允许。仍保留 GOOD/数值、时区、公历日期与时效拒绝优先级，TagStore 宽松解析与公共类型不变。新增 5 项测试定义覆盖底层时效、快照、增量、纯会话归约和订阅回收。
- **防复发**：格式上允许的 ISO 日末表示、可被运行时解析、符合项目跨端传输协议是三个不同的前提；报警候选应使用明确的规范子集，并由可信服务端统一时间格式。不得将 Node 的自动归一化冒充原始传感器时间，也不得为了实现规范校验修改通用 Tag Schema 或关闭来源认证门禁。
- **验证边界**：当前只有 Node 日期解析小复现与 GitHub 远程候选源码/测试，八份关联测试目标 **129 项**；`vp check`、`docs:check`、`messages:check`、完整 ready、真实工业网关均未在 D5c0c 执行，须由维护者 Windows 独立验收。暂不实现正式报警触发/确认或不可变审计，发布 Gate 继续 fail-closed。
- **证据**：`alarm-tag-freshness.ts`、新增五份测试、D5c0c 候选分支、PR #167 和 `docs/VALIDATION.md`。

> **2026-11-23 · E-101 结案补录**：维护者 Windows 已实测 PR #168 八份 Core 关联测试 **129/129**、`vp check` **435/286 零告警错误**，`docs:check` **90 份**、`messages:check` **310 个文件**通过。GitHub 复核最终 PR HEAD `97cc7e91eae4de44253e0319554fed64d5033c69` 无阻塞，经本轮明确授权 Squash 合并至 `main@93d3fe63b47c37a2c9ad72901920cbfe4ef33104`。该结果仅代表定向候选与质量门禁，不代表完整 ready、真实网关或生产报警已通过。

### E-102 · 任意长度小数秒被解析器截断后绕过细粒度时间顺序（D5c0d，待 Windows 复验）

- **发现方式**：静态审查 D5c0c 合并后的 `alarm-tag-freshness.ts`：正则允许任意长度 `\.\d+`，`Date.parse` 却只保留毫秒。`2026-11-22T09:00:00.000900Z` 对毫秒时钟被解析为“当前”而不视为未来；同会话 `08:59:59.999900Z` → `08:59:59.999100Z` 的原始亚毫秒倒退被解析为相同毫秒，不触发既有低层 `SERVER_TIMESTAMP_REGRESSED`。独立 JS 复现了这些值的毫秒碰撞；没有生产工艺事故证据。
- **根因**：将高精度时间传给毫秒整数时间接口时缺少输入精度前提，隐式截断造成新鲜度和相对顺序信息丢失。
- **最小修复**：仅在报警候选时间正则中捕获小数秒，长度大于三位时抛 `TypeError("报警服务器时间戳精度超过毫秒")`；原质量、时区、日期、小时、时效及序列校验顺序不变。上层 TypeError 继续映射为终止代次的 `INVALID_INPUT`，不修改通用 TagStore。六项新增测试定义覆盖底层时效/序列、初始快照、直接增量、会话归约与订阅资源清理。
- **防复发**：对精度敏感的时间协议须明确输入表示与判定时钟的单位，不能将解析器舍弃的数字位误认为已经验证。未来上游如提供微秒或纳秒时间，应在可信系统中显式定义规范化和有序性，不能静默截断；小数秒能否解析不证明采集来源真实。
- **验证边界**：本次只完成 GitHub 代码、差异静态核对和独立 JavaScript 正则/解析样例检查（8/8）；八份关联回归目标 **135 项**，项目 `vp check`、Vitest、文档和中文门禁、完整 ready、真实工业网关仍待维护者 Windows 执行。没有修改生产报警触发、确认、审计、数据库或设备写入。
- **证据**：`packages/core/src/alarm-tag-freshness.ts`、六份关联测试、D5c0d 分支、PR #168 和 `docs/VALIDATION.md`。

> **2026-11-23 · E-102 结案补录**：维护者 Windows 已在 PR #169 提供八份 Core 定向测试 **135/135**、`vp check` **435 文件格式正确/286 受检零警告错误**、文档检查 **90**、中文文案检查 **310** 均通过的日志；GitHub 复核最新 HEAD `b9977f6f2d2cf0506eaa8580e8609b7143ee6b89`，按明确授权 Squash 合并至 `main@50148bfd5ce5f66bdf18c32009ce2b076ddb9e3f`。E-102 的本地时间精度修复已完成定向验收，但不证明完整 ready、可信工业上游或生产报警链路已通过。

> **后续设计风险提示（非新错误编号）**：当前逐 Tag `sequence` 是**严格单调增长**而非已确认连续。未经需求与上游协议确认，不能把任何跳号强制判断为丢包，也不能凭严格增长保证中间报警变化未遗漏。后续 FR-011 开发应先完成来源身份、序列域、跳号/重同步、可信时钟和不可变审计的 ADR 与隔离联调计划；不要把尚未实现的服务端报警身份认证写成已通过的本地测试。

### E-103 · D5c0j 进程内 Lab JSDoc 纯类型行触发中文文案门禁（PR #175，待 Windows 复验）

- **现象**：维护者 Windows 执行 `node --experimental-strip-types --test scripts/lab-alarm-inprocess.cases.mjs` **5/5 通过**，独立 Lab 诊断符合预期；`vp check` **439 个格式文件 / 288 个受检零警告错误**，`docs:check` **92 份 Markdown 通过**。随后 `messages:check` 在 `scripts/lab-alarm-inprocess.mjs` 的四处单行 JSDoc `@type` 注释报告“注释缺少中文”，退出码 **1**，整个 `&&` 命令链失败。本问题不属于 Lab 报警候选运行故障，且不能把前面的成功记成完整门禁通过。
- **根因**：仓库 `scripts/check-chinese-messages.mjs` 对自有注释按**单行**识别；`/** @type {...} */` 含英文类型、无中文描述，触发已有中文化规则。先前只执行了格式/Lint/运行测试，没有在推送 PR 前独立运行文案门禁。
- **最小修复**：只在四处原有 JSDoc 的 `@type` 类型表达式后补上中文说明，保留 TypeScript 类型约束、模拟数据、核心逻辑、五项测试、默认无网络/无正式报警安全边界；不修改中文检查器、不关闭规则、不删除类型声明。
- **防复发**：新增或修改 JSDoc 类型标注时，同一条注释也必须包含简体中文说明。提交前按 `node --experimental-strip-types --test`、`vp check`、`docs:check`、`messages:check` 顺序完整执行；`&&` 链中任何一步失败即为整体失败。
- **验证边界**：已从 GitHub 最新候选内容逐行对照 `check-chinese-messages.mjs` 的注释判定条件，四处静态扫描不再命中；**修复后 Windows Node/Vite+/文档/中文门禁尚未复验**。PR #175 继续 Draft，不能据此前测试结果合并，也不代表真实网关认证、序列完整性或工业报警验收。
- **证据**：维护者 2026-11-23 Windows 原始输出、PR #175、`scripts/lab-alarm-inprocess.mjs`、`scripts/check-chinese-messages.mjs`、`docs/VALIDATION.md`。

> **2026-11-23 · E-103 Windows 结案补录**：维护者修复四处 JSDoc 中文注释后，在 Windows 实际运行 `pnpm run messages:check` **312 个文件通过**，并执行 `vp check` **439 格式/288 受检零警告错误**、`docs:check` **92 份**、Node 进程内 Lab **5/5** 和独立诊断，均通过。GitHub 复核最后 PR #175 HEAD `9f7fecfab4432f37e9be7ae882f5d481d5c8870f`，按维护者授权 Squash 合并至 `main@54a3d4b9868474e94ecbed81f088cdd8c259710e`。原条目“待 Windows 复验”是历史阶段说明，本次中文文案门禁阻塞已经关闭。Windows 日志未输出本地 HEAD，不将其冒充为合并 SHA 的直接运行证据；FR-011 正式可信采集与报警仍未上线。

### E-104 · D5c0l UI 视觉改造覆盖既有 Studio 侧栏宽度契约（PR #177，待 Windows 复验）

- **现象**：维护者 Windows 对 PR #177 执行 `pnpm run ready`，输出显示 `messages:check` **312 文件**、`vp check` **440 格式/288 受检零警告错误**、Vitest **863/863**、S0 Lab **5/5**、NestJS E2E **63/63**、文档 **93 份**与双框架 Web 构建均成功；但原始日志未单独打印 `ready` 最终退出码。随后 `pnpm run test:browser` 在 React/Vue 的 **1440×900** 和 **1024×768** 四组场景均为 **16/19**：固定左宽 252px、固定右宽 320px 与“画布占据剩余宽度”三项失败，整个命令链退出码 1，`test:tags:browser`、`test:interop` 因 `&&` 未运行。
- **根因**：新共享 `packages/tailwind/src/studio.css` 的末尾覆盖了既有 `--studio-left-width: 252px` 与 `--studio-right-width: 320px`，设置成 260px/324px，并在不超过 1250px 时再次覆盖为 238px/292px。先前只做了 CSS 括号/双端类名静态核对，没有逐项比对 `scripts/test-studio-browser.mjs` 对工作区几何的实际验收断言。此为视觉改造引入的回归，不能通过改测试宽度或放宽断言消除。
- **最小修复**：仅删除 D5c0l 新增 CSS 中这两组布局变量覆盖，保留原共享工作区的 **252px/320px** 与画布 `minmax(0,1fr)` 计算。不修改现有脚本、图元、交互、工程文档、React/Vue 页面或组件 API。
- **防复发**：修改 UI 前先检查现有 CSS Token、可执行浏览器断言、分辨率和真实组件依赖。布局与控件职责分开：复用 `tdesign-react` / `tdesign-vue-next` 及官方 Token，不为 TDesign 已支持的 Button、Input、Select、Tabs、Dialog、Table、Tree 等重新封装同职责控件；Tailwind 管布局，受控 CSS 只用于工业画布等独特交互。尚未查询的 TDesign API 不能猜测。修复浏览器回归时优先修生产 CSS，不降低现成测试要求。
- **验证边界**：GitHub 已静态核对主线宽度定义及脚本三项几何断言；删除覆盖后的浏览器回归、`vp check`、`docs:check`、`ready` 与后续双端视觉检查 **均待维护者 Windows 在最新 HEAD 重新执行**。此修复不能标记为已通过。
- **证据**：维护者 2026-11-23 Windows 原始 `ready` 与 `test:browser` 日志、`scripts/test-studio-browser.mjs`、`packages/tailwind/src/studio.css`、PR #177、`docs/VALIDATION.md`。

### E-105 · D5c0p 主题 CSS 静态测试忽略媒体查询覆盖（待 Windows 复验）

- **现象**：新主题测试最初使用 `findLastRule(css, selector)` 检查某个 CSS 选择器的 Token。静态复核发现 `.scada-app-nav` 和 `.scada-app-nav > button` 在共享样式中同时有基础规则与后面的窄屏 `@media` 规则，最后一条不一定声明正在检查的属性，因此原断言会错误失败。
- **根因**：把 CSS 中最后出现的同名选择器当作唯一目标规则，忽略媒体查询对不同属性分别设置响应式覆盖的合法写法。
- **修复**：改为 `findRules(css, selector)` 获取所有匹配规则，再检查至少一条确实声明预期 Token；不改媒体查询、不取消响应式覆盖、不削弱样式原值和 Studio 252px/320px 的独立断言。
- **规避与验证**：未来写静态 CSS 断言先检查选择器是否在 `@media` 中重现，不能假定最后声明包含所有属性；对样式改动逐行比较原值与替换后的 Token 解析值，确认结果相等。已在 GitHub 源码静态核对 19 处 Runtime、11 处 Studio 替换值不变；Windows `vp test run packages/runtime/test/theme-tokens.test.ts`、`vp check` 和浏览器验收**尚未执行**。
- **证据**：D5c0p 开发分支的 `packages/runtime/test/theme-tokens.test.ts`、`packages/runtime/src/runtime.css`、`packages/tailwind/src/studio.css`。

> **2026-11-23 · E-105 Windows 复验补录**：维护者在 PR #181 的 Windows 日志中实际完成 `theme-tokens.test.ts` **6/6**、`vp check` **445 格式/289 受检零警告错误**，完整 Vitest **870/870**、NestJS E2E **63/63**、文档 **93** 份、React/Vue 构建均通过。最后一次远程提交 `44cd8b562f5b0434172d1823531f7a780f00b919` 仅增加测试格式化修改；经维护者授权 Squash 合并至 `main@66c006de3fb915138ca79608afac5bb1b9c542a7`。因日志未给本地 HEAD、完整命令退出码和浏览器记录，不把这些缺失证据视为已验证；本次确认 CSS 重复选择器断言不再阻断 Windows 主题测试。

### E-106 · D5c0u 双标签页由 React 切换到 Vue 时异步工作台未挂载（PR #186，待定位）

- **维护者 Windows 真实现象**：PR #186 的 `typecheck:web` 通过，`vp check` **446 个格式文件/289 个受检零告警错误**，`docs:check` **94 份**，`test:browser` React/Vue 四组 **120/120**，`test:interop`、`test:versions:safety`、`test:legacy:browser` 均通过。独立 `test:multitab` 中 React 广播停写、无广播 CAS、墓碑重建及 IndexedDB 故障恢复四阶段通过；切换 Vue 时首次 `navigateStudioForInterop` 在 `enterStudioInPage()` 报“点击组态编辑后未能加载工作台”，退出码 **1**。Vue 导航按钮已激活，页面只见导航，未到 Vue 多标签页的业务断言。
- **已确认的代码背景**：Vue `App.vue` 使用 `defineAsyncComponent(() => import('./studio/StudioPage.vue'))`。`runStudioMultiTabSafety` 用 `Promise.all` 同时导航两个标签页；`enterStudioInPage()` 点击编辑后等待 `.studio-workspace` 和 `.studio-svg`。这个控制流解释失败发生的阶段，**还不能确认是模块网络请求、Vue 运行时、Popup 组件、服务资源或同时导航所致**。其他 Vue 专项通过不等于当前多标签页已经通过。
- **当前最小诊断候选**：仅修改 `scripts/test-studio-browser.mjs` 的 `enterStudioInPage`，在导航期间监听脚本错误、资源失败与未处理异步拒绝，并通过固定布尔字段说明是否发出 Studio 模块请求、是否观察到模块加载异常。保留原有 **15 秒 + 5 秒** 严格等待和真实双标签页断言；在 `finally` 清除监听器，不输出原始错误或资源 URL，不重试或吞掉失败。未修改正式 Vue/React 页面、草稿 CAS、Popup 或浏览器实例管理。
- **防复发**：带异步组件的双端浏览器测试，应将“导航已经切换”与“组件实际挂载”区分；定位失败前记录严格白名单诊断，再依据真实证据修复，不得只延长超时、串行化业务断言、禁用安全测试或将其他专项通过冒充当前通过。
- **待验证**：维护者在 PR #186 最新 HEAD 上执行 `node --check scripts/test-studio-browser.mjs`、`vp check`、`pnpm run test:multitab`。若复现，依据新增分类确定后续最小修复；即使偶发通过，也不能凭一次结果断言根因解决。**本条为已发生的测试阻塞和待核实诊断，非结案。**

> **2026-11-23 · E-106 第二次 Windows 诊断补录（根因仍待定位）**：维护者在未修改业务逻辑的诊断分支实测 `node --check`、`vp check`（446/289 零告警）与 `docs:check`（94 份）均通过；`test:multitab` 再次退出码 **1**。React 四阶段仍通过，Vue 第一次导航观测为工作台=false、SVG=false、模块请求=true、模块加载异常=true、脚本异常=false、未处理异步拒绝=true、脚本/样式资源失败=false。这证明异步导入已被请求且发生失败，**未提供失败资源的 HTTP 状态码或 Chromium 网络错误，不能直接认定 Vite 缓存或 504**。
> **进一步最小诊断**：仅在 `test:multitab` 首次 Vue 双标签并发导航期间启用 CDP `Network` 事件观察，按首/次标签记录同源 Studio 模块、Vite 预构建依赖、Vue 应用模块或工作区模块的 HTTP 失败状态和白名单网络错误类别；遇到失败时追加汇总，不输出资源 URL、Cookie、请求/响应正文或底层异常。保留真实两标签同时导航、全部 CAS 安全断言和现有 15s/5s 门禁；尚未运行新提交的 Windows 验收，因此 E-106 **仍未关闭**。

> **2026-11-23 · E-106 第三次 Windows 诊断与预构建候选（待复验）**：维护者再次执行 `node --check`、`vp check`（446/289 零告警）与 `docs:check`（94 份）均通过，但 `test:multitab` 仍退出码 **1**。双标签网络诊断报告首标签 `Studio模块HTTP=200` 且 `Vite预构建依赖:其他网络错误`，次标签 `Studio模块HTTP=200` 且 `其他同源资源:导航中断`；动态导入模块源文件可响应，至少一个预构建依赖在首次双标签加载时发生网络错误。**未取得准确 Chromium 错误码或明确 HTTP 504；不把缓存过期当作已证实根因。** 截图中的正常 Vue 运行监控不代表按需 Studio 已加载，且不能直接证明与脚本隔离的 Chromium 会话是同一浏览器上下文。
> **最小候选变更**：`apps/web-vue/vite.config.ts` 的 dev `optimizeDeps.include` 增加项目已安装的 `tdesign-vue-next`、`tdesign-icons-vue-next`，针对 `App.vue` 按需 `import('./studio/StudioPage.vue')` 首次发现 TDesign 依赖而重新预构建的可能性；不升级依赖、不修改业务、React/Vue DOM、HTTPS 或工业数据。浏览器网络监视器对不在已知中文映射中的错误仅输出通过 `^net::ERR_[A-Z0-9_]{1,64}$` 限制的 Chromium 固定码，拒绝原始 URL、Cookie、请求正文和异常文本。两标签同时导航、15s/5s 门禁、CAS 保护均不变。配置改动需要**重启 Vue Vite 开发进程并强制预构建**才可有效复验；如果仍失败，保留真实错误码进一步定位，不能以缓存假设替代事实。Windows 验收尚未执行，E-106 仍待结案。

> **2026-11-23 · E-106 第四次 Windows 复验：已确定 Chromium HTTP 缓存写入失败**：维护者的最新 `node --check`、`pnpm run typecheck:web`、`vp check`（446 格式/289 受检零告警）和 `docs:check`（94）通过；`test:browser` React/Vue 四组 **120/120** 通过。`test:multitab` React 广播、无广播、墓碑及 IndexedDB 故障保护四阶段均通过，但 Vue 首次异步 Studio 加载仍退出 1。CDP 明确报告首标签 `Studio模块HTTP=200`、`Vite预构建依赖:Chromium错误码=net::ERR_CACHE_WRITE_FAILURE`，次标签 Studio 模块 200、未见其他失败。这说明 Chromium 读取开发资源时 HTTP 缓存写入发生故障，不能把它等同 Vite 返回 504 或 TDesign 源码错误；具体文件系统容量、权限或安全软件原因仍未验证。
> **最小隔离候选**：撤回上一轮未能解决问题的 `apps/web-vue/vite.config.ts` 中 `optimizeDeps.include`（配置恢复至 PR #185 合并主线）；仅在 `scripts/test-studio-browser.mjs` 的 Vue 双标签测试进入导航前，通过官方 CDP `Network.enable` 和两次 `Network.setCacheDisabled({ cacheDisabled: true })` 让两个标签页忽略 HTTP 缓存。禁用的仅是测试会话的网络缓存，不触碰 IndexedDB、BroadcastChannel、草稿修订号或 CAS，也不放宽 HTTPS、等待阈值和并发导航断言。失败仍保持非零退出，保留网络诊断。参考 Chrome DevTools Protocol Network.setCacheDisabled 官方文档。
> **待 Windows 验证**：运行 `node --check scripts/test-studio-browser.mjs`、`vp check`、`pnpm run docs:check`、`pnpm run test:multitab`。若仍报告 `ERR_CACHE_WRITE_FAILURE`，进一步检查 Chromium 临时配置目录所在盘的剩余空间、系统安全软件和本机文件权限，不删除任何个人浏览器配置、不关闭 TLS、不跳过 Vue 多标签。未经复验不能关闭 E-106 或合并 PR #186。

> **2026-11-23 · E-106 Windows 验收补录（阻塞已绕过，系统诱因仍待查）**：维护者在 PR #186 最终候选实测 `node --check`、`vp check`（446 格式/289 受检零告警）、`docs:check`（94）和多标签页专项。此前反复出现的 Vue Studio `net::ERR_CACHE_WRITE_FAILURE` 在测试 CDP 为 Vue 双标签调用 `Network.setCacheDisabled({cacheDisabled:true})` 后，本轮 React 与 Vue 各 4 阶段（BroadcastChannel、无广播过期 CAS、墓碑修订号、模拟 IndexedDB 故障恢复）全部通过，失败退出检查未触发。**确认的是受控测试环境 HTTP 缓存隔离有效，不意味着 Windows 磁盘权限或 Chromium 缓存的系统成因已修复，也不证明永远不会复发**。GitHub PR #186 最终 HEAD `c67bc33d1520b10a0a046e51d52213a8115bff0c`，经维护者授权 Squash 合并 `main@1faca1a386c83314e24f245b7ea394c80f1c7cb0`。日志没有单独提供本地 HEAD；历史四次失败证据保留，后续发现同类异常仍须按分类复诊。

### E-107 · D5c0v 测试 Popup 关闭超时在 finally 内抛出异常（PR #187）

- **维护者 Windows 现象**：PR #187 在追加本地历史迁移 Popup 关闭同步后，执行 `vp check --fix` 报 `eslint(no-unsafe-finally)`：`scripts/test-studio-browser.mjs:1743` 的 `finally` 内抛出「TDesign 文件草稿弹层关闭超时」。Vite+ 报 **0 错误、1 告警**，格式化阶段完成；不能将其记录为零告警通过。
- **根因**：`studioDraftFileActionInPage` 为等待 TDesign 弹层关闭，把 5 秒轮询与 `throw` 放在恢复 `window.confirm` 的 `finally` 中；如果此前点击操作已经失败，`finally` 再抛出异常会覆盖原始失败，并违反仓库 `no-unsafe-finally` 约束。
- **最小修复**：保留原有真实按钮操作、12 秒业务通知等待及异常传播，将成功通知先记录在局部变量；`finally` 只负责恢复 `window.confirm` 和触发关闭；正常完成后在 `finally` 外继续等待面板隐藏，并保留原 5 秒关闭超时与中文报错。业务动作失败时先传播原始错误，不让关闭检查覆盖它；不修改 React/Vue 组件、草稿数据或其他版本安全断言。
- **防复发及验证**：浏览器测试中的 `finally` 仅执行不改变控制流的清理，不在其中 `throw`、`return` 或 `break`；等待可能失败的关闭流程应安排在正常路径，避免掩盖真正的断言或 I/O 异常。修复已提交 PR #187 功能分支；**修复后的 Windows `node --check`、`vp check`、`docs:check`、`test:legacy:browser`、`test:versions:safety` 及发布预检测试尚待真实复验**，不得写成已通过。
- **证据**：维护者 2026-11-23 Windows `vp check --fix` 原始输出、`scripts/test-studio-browser.mjs` 和 PR #187。

### E-108 · D5c0w 首次批量迁移未先核对 React Collapse 的面板导出契约

- **发现阶段**：全量 TDesign 迁移候选初稿误将 React `CollapsePanel` 当作 `tdesign-react@1.18.6` 可直接命名导出的组件，套用了与 Vue `CollapsePanel` 相同的写法。随后在正式提交交付前复核固定版本官方源码的 `collapse/index.ts` 与 `Collapse.tsx`，确认 React 应使用 `Collapse.Panel` 静态子组件；Vue Next `1.20.11` 才直接提供 `CollapsePanel`。此为代码候选阶段发现的**真实 API 使用错误**，尚没有 Windows 类型检查失败日志，不得伪称实测报错。
- **修复**：将 React Studio 三处 `CollapsePanel` 改为 `Collapse.Panel`，移除错误命名导入；Vue 保持 `TCollapsePanel`。React/Vue 通用组件替换仍须分别核对各自固定版本，不凭名称相似假设 API 完全一致。
- **防复发与验证**：代码批量替换前核对固定版本的组件入口、Props、事件、插槽与真实 HTML 语义；发生 JSX 标签替换时检查首尾配对、残留标签和浏览器测试的旧 DOM 选择器。已在 GitHub 候选分支静态确认误用移除；`pnpm run typecheck:web`、`vp check` 及真实浏览器仍待维护者在最终 PR HEAD 运行。
- **证据**：D5c0w 分支 `apps/web-react/src/studio/StudioPage.tsx` 历史修改、Tencent TDesign React 固定版本 `Collapse.tsx` 和 `docs/TDESIGN_COMPONENT_AUDIT.md`。

### E-109 · D5c0w React TDesign Button 拖拽事件类型与 Select 值域不一致（PR #188）

- **Windows 实测现象**：维护者执行 `vp check --fix`，在 `apps/web-react/src/studio/StudioPage.tsx` 的 `startLayerDrag`、`overLayer`、`dropLayer` 调用处出现 TypeScript **TS2345 共 3 个错误**；`apps/web-react/src/runtime/PublishedRuntimePage.tsx` 一处、`StudioPage.tsx` 三处 `String(value)` 出现 `typescript(no-base-to-string)` **共 4 条告警**。输出为 291 个受检文件，格式化完成**不能视为类型和 Lint 通过**。
- **根因**：把原生按钮批量改为 TDesign React `Button` 后，`onDragStart/onDragOver/onDrop` 暴露的是 `DragEvent<HTMLElement>`，原函数仍要求更窄的 `DragEvent<HTMLButtonElement>`。当前固定版本 `tdesign-react@1.18.6` 的 Select `onChange` 返回 `SelectValue`，可能为字符串、数字、布尔、选项对象或数组；对整个联合类型调用 `String(value)` 可能把对象错误转换为 `[object Object]`，重复 E-052 隐式字符串化风险。
- **最小修复候选**：仅修改 React 两个页面文件：三个现有图层拖拽处理函数参数改为 `ReactDragEvent<HTMLElement>`；四处 Select 回调先检查 `typeof value === "string"`，只接受合法字符串 ID，不转换对象、数组或布尔值。不修改拖拽/命中算法、Vue 适配、Tag/工程 Schema、CAS、已发布工程权限、数据持久化、既有测试或 TDesign 依赖版本。
- **防复发与复验**：迁移基础 UI 控件时不能假定 TDesign 事件泛型与原生标签完全一致；确认官方回调联合类型后收窄再写入状态，禁止靠类型断言或关闭 Lint 规避。请在最终 PR HEAD 上运行 `pnpm run typecheck:web`、不带 `--fix` 的 `vp check`、`pnpm run docs:check`，并执行图层拖拽与 Select 操作的 React/Vue 浏览器回归。**截至本记录仅完成 GitHub 静态修复，尚未获得修复后的 Windows 检查结果。**
- **证据**：维护者 2026-11-23 `vp check --fix` 原始输出、PR #188 的 React 代码和固定版本 TDesign React `select/type.ts`。

### E-110 · D5c0w Vue TDesign Select 回调签名遗漏 bigint 与模板类型推断错误（PR #188）

- **Windows 实测现象**：维护者执行 `pnpm run typecheck:web`，React `tsc --build` 后进入 Vue `vue-tsc --build`，共报 **7 个错误**，最终命令退出码 1（Vue 递归脚本退出码 2）。其中六条 TS2322 分布在 Vue 已发布运行页 1 处、Studio 4 处、TagManager 1 处；另有一条 TS2339 位于 Studio 模板 `TAG_DATA_TYPE_LABELS[option.dataType]`。后续 `vp check`、`messages:check`、`docs:check`、单测及浏览器脚本因 PowerShell 失败即中断，**均未在本轮执行**。日志未单独给出本地 HEAD，不伪造验证对应的 SHA。
- **根因**：D5c0w 首次批量迁移为 TDesign Vue Select 自行声明了 `string | number | (string | number)[]` 类型的回调，但固定 Catalog `tdesign-vue-next@1.20.11` 的官方 `SelectValue` 还包含 `bigint`、布尔值、选项对象与递归列表，回调参数因此不能直接匹配。Tag 候选项在 Vue 模板的多行 `:options` 表达式中拼接导入的 `TAG_DATA_TYPE_LABELS`，触发了 `vue-tsc` 对该 Record 的 `.value` 访问诊断。
- **最小修复候选**：只修改三个 Vue SFC。六处 `@change` 处理函数参数类型统一为 `unknown`，函数内部仍只接收字符串 ID 或限定枚举；拒绝将对象、数组、数字、`bigint` 转成非法 Tag/页面/图层 ID。把 Tag 绑定下拉候选项提为 `<script setup>` 中的 `tagBindingOptions = computed(...)`，模板仅使用 `:options="tagBindingOptions"`。保留“未绑定”、历史缺失 Tag 占位、数据类型中文标签及原有 Tag 类型约束；不触碰 React、Core、Schema、CAS、OIDC 与工业写入边界。
- **防复发与验证**：双框架 UI 组件事件回调不能按原生 `select` 事件的值域自行缩窄形参；先核对各自固定版本 API，宽接受、窄校验。复杂选项列表放在脚本 `computed`，减少 Volar 模板自动展开的歧义。**目前只完成 GitHub 源码静态核对；修复后的 Windows `pnpm run typecheck:web`、`vp check`、`docs:check` 及双框架浏览器测试仍待真实执行**，不可将本次改动视为质量门禁通过。
- **证据**：维护者 2026-11-23 Windows PowerShell 中 `vue-tsc` 七条错误及最终失败退出码、PR #188 的三个 Vue SFC、`tdesign-vue-next@1.20.11` 固定官方 `select/type.ts`。

### E-111 · D5c0w 全量 TDesign 迁移后残留原生样式导致 Studio 控件视觉不一致

- **真实现象**：2026-11-23 维护者提交 React/Vue TDesign 全量迁移后 Studio 深色页面截图，红框标示左侧图层区的输入描边、图层行与侧栏分界，以及右侧 Tag 定义区的编辑/删除按钮：焦点/边框过亮、右侧按钮纵向大块堆叠、同一区域按钮尺寸不一致。维护者同期 Windows `typecheck:web`、`vp check`（448/291 零告警）、`messages:check`（318 文件）、`docs:check`（94 文档）通过；**这些静态检查并不能证明视觉质量或所有浏览器安全测试通过**。PR #188 经明确授权 Squash 合并为 `main@30d1133e711361640e9b86bd89664a19aee6c085`。
- **源码原因**：迁移后两套 `apps/web-*/src/studio/studio.css` 仍向全部 TDesign Button 注入 `height:auto` 和最小高度，遗留 `.studio-field input/select/textarea` 的原生边框与填充；`packages/tailwind/src/studio.css` 对所有原生控件无差别应用强烈的青色 `:focus-visible` 轮廓。TagManager 的条目与表单操作沿用未专门布局的 `studio-toolbox`，所以旧式全宽按钮行为与新 TDesign `size=small` 并存；左侧图层选中边框及侧栏边界叠加强调。
- **修复候选**：新 D5c0x 分支最小范围内，将 Tag 条目和表单动作明确分为各自 2 列并统一 `--adui-control-height-sm`（28px），编辑/删除分别使用现有 TDesign Text Button 及 danger 语义，不再堆叠整列主色按钮；两端图层行复用 TDesign Text Button，搜索使用 `size=small`。清理两端旧按钮通用高度覆盖和原生输入二次描边；共享 CSS 将焦点交给 TDesign 自己管理，仅保留专用图层键盘焦点状态，同时柔化侧栏分界与选中边框。不改 Tag 删除确认、Tag ID、图层命中/拖拽、工程 Schema、CAS 或工业安全边界。
- **防复发**：迁移 UI 组件时必须同时清理旧原生控件尺寸/轮廓覆盖，而不是仅替换 JSX/Vue 标签；对同一业务区域增加真实 DOM 的尺寸/布局断言。已在 `test:tags:browser` 对两端 Tag 行及表单动作增加双列、等宽、等高约束。**截至候选提交未执行 Windows Vite+/真实浏览器，静态 CSS 和源码检查不等于完成验收**。
- **证据**：维护者 2026-11-23 Studio 截图、两端 `TagManager` 和 `studio.css`、共享 `@adui/tailwind/studio.css`、原 `scripts/test-studio-browser.mjs` 及 PR #188。

### E-112 · React 19 未加载 TDesign 官方适配器导致 DialogPlugin 无法挂载（PR #189）

- **Windows 实测现象**：维护者在 PR #189 分支执行 `pnpm run typecheck:web`、`vp check`（448 格式文件 / 291 受检文件零告警）、`messages:check`（318 文件）、`docs:check`（94 份）和 `test:browser`（React/Vue × 1440×900/1024×768，四组各 **33/33**）均通过，但 `test:tags:browser` 在真实点击 Tag 的「删除」后等待 TDesign Dialog 确认按钮超时，报 `Tag 删除确认弹层未出现`，整个命令链退出码非零。其后 `test:interop`、`test:versions:safety`、`test:multitab` 未执行。日志未单独打印本地 Git HEAD，不能把通过记录绑定为修复后提交。
- **确定的源码缺口**：根 Catalog 声明 `react@19.3.1`、`react-dom@19.3.1` 与 `tdesign-react@1.18.6`，React 入口 `apps/web-react/src/main.tsx` 未加载官方 React 19 适配器。对照 TDesign 固定版本 `packages/components/_util/react-render.ts`：React 19 下既没有 ReactDOM 旧版 `render`，也不会自动初始化 `legacyCreateRoot`；`DialogPlugin.confirm` 调用该内部渲染函数时可无内容挂载。官方 `packages/tdesign-react/site/docs/getting-started.md` 的「如何在 React 19 中使用」明确要求 `import "tdesign-react/es/_util/react-19-adapter"`。组件按钮、确认文案和原 `.t-dialog__confirm` 选择器不是已证实的根因，不通过弱化测试规避问题。
- **最小修复**：只在 React 入口 `main.tsx` 的 `createRoot` 导入后、`App` 导入前加入官方适配器副作用 import，不新增依赖、不修改 DialogPlugin Promise 取消/确认契约、不替换为 `window.confirm`、不改 Vue 端。保留 Tag 删除前真实 Dialog 授权和已绑定 Tag 删除保护。针对双框架 `test:tags:browser` 增加「点击取消后工程 JSON 中该 Tag 仍存在」断言，原确认删除/受绑定拒绝用例继续有效。
- **防复发**：引入需要 React Portals / 插件式动态渲染的 UI 库时，必须按当前 React 主版本阅读固定依赖的兼容说明，不能以普通 Button/Input 类型检查通过推断插件式 Dialog 正常。浏览器专项除静态 DOM 选择外必须点击确认与取消两条路径，并验证项目 JSON 未被取消操作修改。
- **验证边界**：以上为固定版本官方源码与仓库现状的确定性诊断及 GitHub 修复候选，**尚未拿到新 HEAD 的 Windows `typecheck:web`、`vp check`、`test:tags:browser` 或 Vue/React 真实 Dialog 结果，不能声称已复验通过**。后续依次执行质量检查及 `test:browser`、`test:tags:browser`、`test:interop`、`test:versions:safety`、`test:multitab`。
- **证据**：维护者 2026-11-23 Windows PowerShell 输出、`apps/web-react/src/main.tsx`、`apps/web-react/src/studio/StudioDialog.tsx`、`scripts/test-studio-browser.mjs`、TDesign React `tdesign-react@1.18.6` 官方 `react-render.ts`、`react-19-adapter.ts` 和 `getting-started.md`。

### E-113 · Tag 浏览器验收导航失败缺少 Chromium 级诊断（PR #189）

- **Windows 实测现象**：维护者在 PR #189 最新一轮执行 `pnpm run typecheck:web` 成功、`vp check` **448 格式文件/291 受检零告警错误**、`messages:check` **318 文件**、`docs:check` **94 Markdown** 后，`test:tags:browser` 在第一个 React URL `https://127.0.0.1:15173/?scada_interop_check=tag-management` 导航阶段失败，退出码 1。未到 Tag 删除 Dialog 检查阶段；后续其他浏览器专项未执行。用户日志没有附上当前本地 HEAD，不能将先前 React 19 适配器缺口直接断定为本次导航失败的原因。
- **定位结果**：`navigateStudioForInterop` 用固定 60 次 × 150ms 读取目标地址和 `document.readyState === "complete"`，失败时仅输出实际 URL，没有 Chromium `Page.navigate.errorText`、文档状态或同源模块网络错误；单凭该异常无法区分 TLS、网络中断、Chromium 缓存、Vite 热重建及其他资源原因。先前 E-106 在隔离多标签页中**实测**出现 `net::ERR_CACHE_WRITE_FAILURE`，通过 CDP `Network.setCacheDisabled` 绕过，但本次 Tag 导航尚未取得同种错误码，不能把 E-106 当成已证实的新根因。
- **最小候选**：仅改 `scripts/test-studio-browser.mjs`。在 `--tags` 独立临时 Chromium 中调用 `Network.enable` 与 `Network.setCacheDisabled({cacheDisabled:true})`，使本机开发资源不依赖有故障记录的 HTTP 磁盘缓存；**不触碰 IndexedDB、BroadcastChannel、业务 CAS、TLS 校验或设备数据**。对 `--tags` 的真实导航开启已有 `watchStudioModuleNetwork` 观察器，只在失败时附加按同源资源类别脱敏的诊断，在 `finally` 关闭监听。导航失败错误增加白名单 `net::ERR_[A-Z0-9_]{1,64}`、地址匹配布尔值和 `document.readyState`，同时补充 React 入口、React 19 适配器、React/Vue Studio 模块分类；不输出 HTTP 正文、Cookie、授权信息或异常堆栈。
- **防复发与验收**：不延长原 60 × 150ms 门槛，不重试掩盖失败，不取消真实 Tag 确认/取消和已绑定拒绝断言。若隔离 HTTP 缓存后通过，仅证明该会话可继续验收，不能据此认定本次原失败根因就是缓存；若仍失败，先据新诊断分类查网络/证书/模块再改正式应用。**本批仅已提交 GitHub 候选，尚未运行 Windows `node --check`、`vp check`、`test:tags:browser`，不得声称修复已实测通过。**
- **证据**：维护者本轮 Windows 原始失败日志、`scripts/test-studio-browser.mjs` 现有导航/网络诊断、历史 E-106 Chromium 缓存实测记录和 PR #189。

### E-114 · Tag 浏览器脚本可能点击退出动画中的旧 Dialog（PR #189，待 Windows 复验）

- **真实现象**：2026-11-23 维护者在 PR #189 上执行 `node --check scripts/test-studio-browser.mjs` 与 `vp check`（448 个格式文件/291 个受检文件，零告警错误）通过；`pnpm run test:tags:browser` 已越过 React 首次导航、新建/编辑、取消删除及已绑定 Tag 删除保护，最终失败于「React 删除 Tag 后工程仍包含该定义」，退出码 1。Vue 端及后续专项未执行。该日志只说明最终导出仍含 Tag，不能单独证明 Core 删除功能有缺陷。
- **源码分析（候选根因）**：浏览器函数 `clickTagRowActionInPage` 在连续三次 Dialog 确认/取消之间从整个文档选取首个带 `t-dialog__confirm`/`t-dialog__cancel` 的可见按钮；固定版本 `tdesign-react@1.18.6` 的插件 `destroy` 经 `requestAnimationFrame` 调用，Dialog 具有约 300ms 退出动画。前次弹窗残留节点可能被再次命中，导致脚本没有确认新一轮删除。当前无 Chromium DOM 快照，故仅属与源码及症状一致的竞态推断，不视为实证根因。
- **最小修复候选**：点击业务按钮前记录已有 `.t-dialog` 节点，只在本次新增的弹窗内定位确认/取消按钮；保持原 12 秒弹窗门槛、真实点击和旧弹窗拒绝。最终删除先等待现有成功提示「项目 Tag 已删除，可撤销」，再导出实际工程 JSON 校验 Tag 不存在；已绑定 Tag 必须拒绝删除，取消必须保留定义，原有断言不变。仅修改 `scripts/test-studio-browser.mjs`，不动 React/Vue UI、Core Tag 规则、持久化、权限或工业边界。
- **防复发与验证边界**：连续使用插件式 Dialog 的浏览器验收应按弹窗实例隔离定位，不以全局首个按钮或固定延时推断操作已经完成。协作容器仅对选择器模拟场景执行 Node 22 的 2/2 烟雾用例与语法检查；**未执行本仓库完整 `vp check`、Windows React/Vue Chromium `test:tags:browser` 或后续专项**。这些均须在最新 PR HEAD 复验。
- **证据**：维护者本轮 PowerShell 日志、PR #189 最新源码、`scripts/test-studio-browser.mjs`、`apps/web-react/src/studio/StudioDialog.tsx`、TDesign React 1.18.6 `dialog/plugin.tsx` 与 `Dialog.tsx`。

### E-115 · D5c0y 历史载入确认误点旧 Dialog 的回归风险（PR #189 合并后）

- **Windows 真实现象**：维护者在 PR #189 Squash 合并后的回归中运行 `pnpm run test:versions` 与 `pnpm run test:versions:safety`，均在「等待版本历史操作结果超时：已载入本地版本 #1」处退出 1；未提供新的完整 HEAD、真实 Dialog DOM 快照或历史库内容。同期 `test:interop` React→Vue→React→Vue 与非法 JSON 保护全部通过，普通 `test:browser` 四视口各 33/33 通过。
- **源码定位（待真实浏览器验证的根因候选）**：`studioVersionActionInPage` 连续点击「取消载入」与「确认载入」时，使用全局第一个 `.t-dialog .t-dialog__confirm`/`.t-dialog__cancel`。固定 TDesign 版本的 Dialog 销毁经过异步关闭动画，旧弹窗节点可能仍有布局，继而误点上一轮按钮。此路径与已修复的 E-114 Tag 删除竞态同类；不能凭超时本身推断真实编辑器、IndexedDB、CAS 或历史快照损坏。
- **候选修复与防复发**：点击历史载入前快照当前 `.t-dialog` 节点，只在本轮新生成的 Dialog 内定位真实确认/取消按钮；保持原 12 秒等待与成功提示、JSON 复原、自动保存暂停、取消不覆盖、草稿未被改写及存储失败恢复的全部断言。不修改 React/Vue 正式组件或 Core/Schema。
- **验收边界**：补丁在功能分支提交后仍需 Windows 最新 HEAD 的 `node --check`、`vp check`、`test:versions` 和 `test:versions:safety` 复验；没有运行实机前不能宣布 E-115 关闭。

### E-116 · D5c0y 文件草稿 Popup 退出动画期间切换触发器可能重新打开

- **Windows 真实现象**：PR #189 合并后 `pnpm run test:multitab` 通过 React BroadcastChannel 停写和无广播 IndexedDB CAS 阶段，进入后续草稿操作时抛「TDesign 文件草稿弹层关闭超时」，退出码 1；Vue 尚未执行。用户日志不包含关闭时 Popup 内部 visible 状态，不能将超时认定为草稿删除失败。
- **源码定位（候选）**：`studioDraftFileActionInPage` 完成操作后只要 `.studio-file-popover` 仍有布局矩形，就再次 `trigger.click()`。Dialog 确认可能已使 Popup 逻辑关闭，但 CSS 退出动画期间保留布局；此时点击触发器可能把 Popup 重新打开。TDesign React 1.18.6 与 Vue Next 1.20.11 固定源码均监听文档 `mousedown` 进行外部关闭。
- **候选修复与防复发**：改为向文档外部区域发送 `mousedown`，无论 Popup 正在关闭或仍展开均只请求关闭，不使用切换开关；继续在 `finally` 只执行清理、在正常控制流等待实际 DOM 收起，保留 5 秒超时，不吞没真实操作异常。同时为连续草稿确认按钮复用 E-114 的新 Dialog 实例定位，原 CAS、墓碑、恢复保存和故障注入断言不变。
- **验收边界**：仅核验固定版本源码，仍需 Windows `test:multitab` React/Vue 全阶段及相关旧草稿与历史专项；不应把候选路径说成已实测根因。工业设备与生产数据未涉及。

> **2026-11-23 · PR #190 Windows 复验关闭 E-115 / E-116 阻塞**：维护者在修复候选后的真实 Windows 浏览器依次通过 `node --check`、`vp check`（448 格式文件 / 291 受检零警告错误）、`messages:check`（318 文件）、`docs:check`（94 Markdown）、双端 `test:versions`、双端 `test:versions:safety`（含 Origin 隔离）、双端 `test:multitab`（各 4 阶段）、双端 `test:legacy:browser`（各 3 条路径）及普通 Studio 四视口 132/132。原超时路径在本轮未复现，回归阻塞解除；未记录 Dialog/Popup 内部逐帧 DOM，因此不将候选竞态机理上升为已实证的唯一根因。PR #190 经明确授权 Squash 合并至 `main@493a793614dbbe21c7d97a3c6400442de9d88bff`；本轮日志未打印本地完整 HEAD，证据边界保留。

### 2026-11-23 · D5c1 跨页面重设计预防性检查（非新错误编号）

- **已完成验收的旧阻塞**：维护者在 PR #190 最新候选真实 Windows 回归中已通过 React/Vue 本地历史、历史安全、多标签页四阶段、旧草稿三路径、普通 Studio 132/132；PR #191 在 HEAD `031f496d68782bbd0beacea87cca171d588dbe9b` 上真实通过双端 Tag 128 字符窄屏和 CDP Tab 焦点、新增/编辑/绑定删除保护/确认删除、四视口 Studio 以及 JSON 互通，已依授权合并至 `main@66c14fd067dea7c20cf69a085ab004a83d307081`。E-114/E-115/E-116 原超时阻塞在相应场景未复现；没有逐帧 DOM 证据能唯一证明此前候选根因。
- **当前预防性要求**：重新设计页面时，不可将上批固定深色主题静态测试视为新方案必须延续的视觉契约；修改 `@adui/theme`、TDesign `theme-mode`、React/Vue 壳层和共享 CSS 时必须**同步更新**静态主题门禁与真实双端 12 场景 UI 测试；保留 252/320 侧栏、16:9 SVG、TDesign Dialog 旧节点隔离、CAS、只读发布权限与模拟状态。旧的视觉截图/旧 CSS 检查不证明新 UI 可读可用。
- **不假装完成**：D5c1 设计与测试目前只是功能分支候选，完整 `ready`、React/Vue 浏览器与真实视觉截图尚未运行；不得写成已通过、不得跳过用户最终一次性验收，更不能仅用 CSS 静态检查替代工业安全验收。

### E-117 · 将复杂 Tag 编辑常驻在 320px 属性栏导致 UX 结构性失败（D5c1）

- 真实证据：维护者上传截图，显示 3 条 Tag 定义及其描述、重复编辑/删除操作和全部五字段表单在单一狭窄侧栏串联，主次操作没有明显任务区分，字段与提交距离过远。原浏览器 CRUD 通过不能证明设计合理。
- 根因：旧组件把资源目录、列表操作、全量表单及危险确认混为同一面板，后续主题换色与等高按钮仅是视觉表面修复。
- 修复候选：React/Vue 均采用可搜索的精简目录 + 独立 TDesign Dialog，双列必填/选填、字段错误就近反馈、编辑 ID 锁定与底部保存/取消；保留共享 Core CRUD、图元绑定拒绝、历史 JSON 与受控工业读写边界。FUXA 仅为信息架构参考，不复制其设备连接或源码。
- 防复发：真实 Chromium 必须检查侧栏无常驻表单、弹窗宽度/双列与字段错误、目录检索、键盘、窄屏、取消确认、绑定删除拒绝和工程 JSON。PR #192 尚未运行 Windows ready 或浏览器，只有最终统一验收与实际截图审阅后才能关闭 E-117。

### D5c1 · 防止将“默认画板大小”误解为修改全部历史工程（预防项，非已发生错误）

- 新画布默认 1920×1080 只适用于全新的 Studio 初始演示页面，不是 Schema 尺寸白名单。历史 JSON、草稿、快照、旧水处理只读示例及正式发布页面均可能保持 880×460 或其他合法尺寸。
- 原 `createPage` 明确继承**当前页面尺寸**；不能为了强制 1920×1080 而重构该命令或自动迁移用户工程。
- 由于原演示 880×460 图元定位是业务测试基线，新 Studio 使用共享 Core 派生的新默认文档，统一缩放与居中示例图元，不修改原示例、旧版解析器或图元几何语义；跨 Vue/React 必须复用同一实例定义。
- 强制覆盖核心单测的 1920×1080、16:9、图元一致比例、旧工程原尺寸；真实浏览器校验两个框架与两个视口。PR #192 完整 Windows / Chromium 验证未执行，不能提前声称全部通过。

### E-118 · Figma 式画板只改外层底色时内部 SVG 仍绘制深色背景（D5c1）

- **预防性源码检查**：共享 `renderSvgPage` 默认会在 SVG 内嵌一个深色全页矩形；如果仅把 Studio 外部 SVG 或舞台 CSS 改成白色，图片数据层仍完整覆盖白色底板，用户看到的仍是深色演示画面。当前是根据源码和维护者 Figma 参考发现的设计不一致风险，尚无新分支真实 Chromium 画面佐证。
- **候选修复**：为 Core SVG 渲染增加显式 `appearance="light"` 选项，默认 `dark` 严格向后兼容，Studio 的 `svgDataUrl` 显式传入 light；图元文字、设备背景随选项适配，但 Tag 质量和数据不变。工程 JSON、已发布只读 Runtime、工业网关和默认模拟监控不变。
- **进一步防复发**：页面/图层应进入左侧导航，创建按钮应位于底部可达的独立工具组；不得因为移动按钮而丢失真实点击能力。React/Vue、新默认1920×1080、视口 48px 留白、首页/运行模式切换及 SSE 资源清理须覆盖对应的真实浏览器/单元测试。
- **验证边界**：目前只有 Github 提交和源码比对，`vp check`、`ready`、Chromium 16 场景与截图未执行；不得把预防性候选写成已实测修复。

### E-119 · 适应画板留白引入同作用域重复变量声明（PR #192）

- **源码证据**：`studio-viewport-rect.ts` 中用于留白的 `const width` / `const height` 与之后计算 SVG 世界视区的同名常量在同一函数作用域重复声明，阻止 TypeScript 正常解析。
- **最小修复**：将扣除留白的 CSS 像素变量命名为 `availableWidth` / `availableHeight`，世界坐标计算及平移约束不变。
- **防复发**：视口像素、逻辑页面尺寸与世界坐标采用不同语义变量名；最终执行 `vp check` 和 `studio-viewport-rect.test.ts`，不能以 GitHub 文件提交替代编译验收。
- **验证边界**：当前根据源码确认重复声明并提供修复候选，Windows 完整门禁仍待执行。

### E-120 · React Tag 编辑表单条件 JSX 缺少闭合花括号（PR #192）

- **Windows 真实现象**：维护者拉取 HEAD `eadc44fdc8b76e41fe16e37068dc9fcb4679c65b` 后运行 `vp check --fix`，在 `apps/web-react/src/studio/TagManager.tsx:298` 报 Expected `}` but found Identifier，格式化中止，尚未进入后续 Lint/类型检查。
- **确定根因及最小修复**：第 290–297 行全局表单错误条件渲染以 `{formError && ... && (` 开始，却只以 `)` 结束，缺少闭合 `}`；补为 `)}`。Vue 对应的 `v-if` 块无此缺口，保持不变。Tag 验证、提交、取消、删除保护及共享 Core 不变。
- **局部实测**：协作容器 Node.js 22.16.0、TypeScript 5.8.3 使用 `createSourceFile` 的 TSX 模式解析从仓库取出的错误区域（外包最小函数和表单）：原片段复现 `'}' expected` 等 5 条语法诊断，修正后 0 条。不是完整文件或项目类型检查，不代表 Windows 格式化、构建和浏览器通过。
- **防复发**：修改 JSX 条件渲染必须核对括号与花括号配对；涉及双端大批修改时，先运行实际语法/格式检查再声称开发候选完成。不能用标签计数替代 TSX 解析；未取得完整工具链时须标注验证范围。
- **待验收**：Windows 最新 HEAD 的 `vp check --fix`、`vp check`、`typecheck:web` 与最终统一回归。当前不得宣称 E-120 已通过项目实测。

### E-121 · Studio 浏览器脚本三项 Lint 警告（PR #192，E-070 同类复发）

- **Windows 实测**：维护者在 E-120 修复后执行 `vp check --fix`，格式化完成，292 个受检文件零错误、3 条警告。分别为未使用的 `inspectScadaUIInPage(view)` 参数、百分比后缀正则以及范围输入原生 setter 的独立引用（`unbound-method`）。完整质量门禁尚未通过。
- **最小修复**：移除未使用参数及 CDP 序列化调用实参；用 `endsWith("%")` 替换后缀正则；复用 E-070 已验证的 `Reflect.set` 原生 receiver 模式，保留 setter 存在性检查，并在设置失败时拒绝继续，保留冒泡 `input`、`change` 事件。仅修改浏览器脚本，不调整业务断言或正式 UI。
- **验证**：从候选脚本提取实际修改后的函数执行独立 JavaScript 模拟，原生 receiver、自有 setter 旁路、两个事件及缺失 setter 拒绝均符合预期；百分比断言 5 个边界场景通过。未运行 Windows Vite+ 或真实 Chromium，需复验。
- **防复发**：新增浏览器受控输入时优先复用 E-070 的原生 setter 模式；删除不再使用的 CDP 参数需同步调用端，简单字符串后缀采用标准方法。不得禁用 Lint 规则。

### E-122 · Studio 顶部工具栏裁剪 TDesign Popup（PR #192，待实机复验）

- 现象：维护者截图报告文件与草稿、版本历史、发布预检、工程管理、服务端工程菜单点击无效果。
- 源码原因候选：五个 Popup 附着于工具栏内的菜单容器，而工具栏横向自动滚动、纵向隐藏。布局矩形存在不能证明弹层在屏幕上可见。另工程管理自身收到授权拒绝时已清空目录，父组件仍因授权修订号变更立即卸载菜单，错误可能无法展示。
- 最小修复：工具栏改自动换行和可见溢出，保留官方 Popup；工程目录自身拒绝时只跳过目录自身重建，服务端会话、CAS、历史摘要、预检失效保持清理，其他授权失效仍重建目录。
- 防复发：真实浏览器以 elementFromPoint 检查浮层是否实际命中，覆盖五项菜单及外部关闭，不以 DOM 存在或截图代替可交互性；React/Vue 的真实权限和版本安全测试保持不变。
- 验收：候选源码与浏览器断言尚需 Windows 最新 HEAD 复验，不能将静态定位视为实际双端通过。

### E-123 · Studio 共享样式迁移后配置检查仍读取旧文件（PR #192）

- **Windows 实测**：HEAD `6c756a48cd0a268e545f3282438e8f0cc5cfba12`，pnpm 12.18.0 的依赖安装及冻结锁文件安装成功，13 个清单、54 项 Catalog 检查通过；`ready` 在 `scripts/check-shared-config.mjs:246` 读取已删除的 React Studio CSS 时发生 ENOENT，退出码 1。
- **确定根因**：两份本地 Studio CSS 已合并为 `packages/tailwind/src/studio.css`，但末段中央画布滚动条槽位检查仍逐端读取旧路径，固定侧栏宽度断言也遗留旧设计。
- **修复候选**：检查共享 CSS 的画布槽位，显式拒绝恢复两份重复文件，验证实际生效的可调整侧栏与视口上限；保留共享导出、双端导入、区域、画板尺寸和视区计算断言。
- **防复发**：移动或删除公共资源时同步审查所有配置校验及测试的读文件路径，不以保留空壳文件掩盖迁移错误。完整 `config:check` 与 `ready` 待最新 HEAD Windows 复验。

### E-124 · 运行监控选中导航文字对比度验收失败（PR #192）

- **Windows 实测**：同一 HEAD 的 `test:ui:browser` 通过 React 1440×900 浅色工作台，随后在浅色运行监控的当前导航文字对比度断言失败，退出码 1；其余场景未执行。
- **源码定位**：明暗最终选中色 Token 的静态对比度分别约为 5.80:1 与 5.61:1，均高于 4.5:1。原导航存在颜色和透明背景过渡、历史工作台专用选中色规则；浏览器日志未提供计算颜色，尚不能确定具体失败是过渡中间态还是组件样式层叠。
- **修复候选**：移除重复历史选中色规则，统一四工作区选中态的成对前景/不透明背景并取消导航颜色渐变；浏览器读取实际文字节点的颜色并在失败时打印色值与对比度，不放宽 4.5:1 门槛、不跳过场景。
- **验收**：Token 数值计算不代表实际 Chromium 通过；须复验双端、两视口、两主题、四工作区共 32 场景。保留原用户锁文件，不涉及数据库或设备写入。

### E-125 · 文件草稿单层文本菜单尺寸回归失败（PR #192）

- **Windows 实测**：HEAD `3729db9a4966bfc07216a5d2f3ed65516b85fe84`，普通 Studio 浏览器 React/Vue 两端两视口各 77/78，仅「文件草稿为单层浮层且五项操作统一使用文本菜单」失败，合计 308/312。其他浮层可见、导入包裹层和关闭断言已通过。原日志未分离数量、类名、对齐及高度，不能确定唯一根因。
- **候选修复**：已核对固定 React 1.18.6、Vue Next 1.20.11 Button 官方类名及共同样式；保留五项 TDesign Text Button 与危险操作语义，集中共享 CSS 的宽度、边框盒 28px 高度、左对齐和尺寸稳定性，Upload 触发容器满宽。取消菜单按钮尺寸相关过渡，不修改 Popup 的业务行为。
- **防复发**：失败时输出单层判断、按钮数及逐项非敏感计算样式，仍要求五项文本按钮、左对齐、精确 28px CSS 高度及实际边框盒高度；仅容许 0.5px 浏览器几何精度偏差，不放宽逻辑尺寸或业务断言。
- **验收**：最新 HEAD 的 Vite+ 与真实四视口浏览器待复验，后续 Tag、互通、版本安全及 SSE 专项尚未执行；不合并未通过的 PR。

#### E-125 · 2026-11-24 实机诊断补充

- **确认证据**：维护者在 HEAD `66ed77bf29063b4364560546f9ea36d3a1db78dd` 复验，Vite+ 456 个格式文件、298 个受检文件零警告错误，95 个 Markdown 通过；普通 Studio 四视口仍各 77/78。新增诊断表明四视口共 20 个菜单按钮的单层、数量、文本变体、border-box、计算高度/最小/最大高度及渲染高度全部符合要求，唯一不符为浏览器返回 `justifyContent = "flow-start"`，原断言只接受 `flex-start`。
- **最小修复**：仅修改浏览器测试，接受起始对齐的序列化值 `flex-start`、`flow-start`、`start`，同时要求横排 LTR、实际可见文本左边界与按钮边框及内边距之和相符（1 CSS px 几何容差）。使用 DOM Range 测量实际非空文本节点而非可能满宽的组件包装层；保留五项、单层、28px 全部尺寸与诊断，不接受居中或末端对齐。不修改正式 UI 或锁文件。
- **防复发**：跨浏览器的 CSS 计算值不宜只做单一字符串比较；语义等价值必须辅以实际布局测量，且失败时保留完整诊断。最新补丁仍须 Windows 四视口实测后才能关闭 E-125。

> **2026-11-24 · E-125 Windows 复验关闭**：维护者在 HEAD `c31c86ef1bf25e51987251fe277bade1de38c027` 实际通过浏览器脚本语法、Vite+（456 格式文件、298 受检零警告错误）、95 份 Markdown 及 React/Vue 两视口各 78/78，合计 312/312。起始对齐计算值和实际文本位置修复验证通过。后续 Tag 专项遇到独立的 E-126 阻塞，不代表所有回归已通过。

### E-126 · Tag 编辑弹窗入场期间测量宽度失败（PR #192）

- **Windows 实测**：同一 HEAD 普通 Studio 312/312 通过，随后 `test:tags:browser` 在 React 报「Tag 编辑弹窗宽度不足」，退出码 1；Vue 和后续专项未执行。日志没有实际宽度、动画状态及计算样式，尚不能唯一确认实机根因。
- **源码定位**：React/Vue TagManager 都设置 `min(700px, calc(100vw - 32px))`，固定版本官方 Dialog 的宽度转换均保留该 CSS 字符串。官方共同样式 `tDialogZoomIn` 从 scale(.01) 开始，组件入场时长约 300ms；测试只等表单拥有布局矩形即读取 `getBoundingClientRect().width`，可能测得动画中间尺寸。这是有源码依据的候选原因，并非已经实测的唯一根因。
- **最小修复**：仅在测试测量函数中等待 Dialog 动画不再运行、可见且不透明、实际边界宽度与布局宽度相符，以及连续两次稳定采样；仍使用最终实际边界矩形断言至少 600px，不以通过宽度门槛作为等待条件。保留双列、五字段、操作主次、CRUD、删除保护与 JSON 断言。超时或宽度不足时输出实际宽度、布局宽度、CSS 计算宽度、变换、不透明度及动画状态，不输出业务正文。
- **防复发与验收**：测量具有入场动画的组件时，DOM 存在不代表最终视觉几何稳定；不得缩小验收阈值或为测试关闭正式动效。最新补丁的语法、Vite+ 和真实双端 Tag 浏览器仍须复验，正式 UI 与依赖不变。

### E-127 · Vue Tag Dialog 初始隐藏内容仍挂载在目录内（PR #192）

- **Windows 实测**：维护者在 HEAD `bd9e699d95890a5a06ec0d10d4ccc5e09e476ab6` 通过脚本语法、Vite+（456 格式文件、298 受检零警告错误）、95 份 Markdown；React Tag 专项完整通过，E-126 的 React 宽度阻塞解除。Vue 在首次目录检查时仅 `noSidebarForm: false` 失败，行操作 flex、两个按钮及紧凑尺寸均符合要求，后续八项专项未执行。
- **源码定位**：固定版 TDesign Vue Next 1.20.11 的 `dialog.tsx` 初始化 `cardVisible = !props.lazy || props.visible`，首次 `shouldRender` 返回 `!lazy`，Teleport 在无有效挂载目标时禁用；仅设置 destroyOnClose 不能阻止首次隐藏表单渲染。原 Vue TagManager 未指定 attach 和 lazy。这解释 DOM 断言失败的候选机制，不证明用户看见常驻表单。
- **最小修复**：Vue TagManager 显式使用官方 `attach="body"` 与 `lazy`，保留关闭销毁、Esc、遮罩保护、700px 配置、原 CRUD 与共享 Core。浏览器保留目录无表单断言；成功新建和编辑后等待旧表单实际销毁，编辑时也检查弹窗脱离侧栏及稳定宽度，避免关闭动画与再次打开竞争。
- **防复发与验收**：跨框架 Dialog 须分别核对固定版本的挂载、初次渲染及关闭销毁语义，不能将隐藏 DOM 当成可见布局，也不能通过放宽断言掩盖实际挂载错误。Vue 真实浏览器与最新 HEAD Vite+、文档和剩余专项待复验；不提前关闭 E-126/E-127 或合并。

> **2026-11-24 · E-126/E-127 Windows 复验关闭**：维护者在 Windows HEAD `a5ff6a855e79d8b6d8a4306545c138ec752f96b8` 实测脚本语法、Vite+ 456/298 零警告错误、95 份 Markdown、双端 Tag 全流程、双框架 JSON 互通、历史版本及安全、多标签页各四阶段、历史迁移各三路径、发布预检双端全部通过。E-126/E-127 原验收阻塞已解除。

### E-128 · SSE 浏览器专项遗留 HTTP 地址与正式路由（PR #192）

- **Windows 实测**：同一 HEAD 七项浏览器专项通过后，普通 SSE 在 React 首页预检使用 http://127.0.0.1:15173/，fetch failed（other side closed），退出码 1；维护者 JetBrains 截图明确 React 15173、Vue 15174 均已启动 HTTPS。故障专项尚未运行。
- **确定根因**：两项 SSE 命令共用 test-runtime-sse-browser.mjs，开发地址仍硬编码 HTTP，未复用 E-049 已实现的本机 HTTPS 开关和目标解析。另静态发现 Hash 路由切换后仍比较旧首页 URL；原故障代理只接受 HTTP，不可直接转发 TLS 密文。这两项是源码预防性修复，不是已实测后续失败。
- **修复候选**：普通和故障浏览器复用 resolveStudioBrowserTargets；预检 HTTPS 显式严格校验证书和配置 CA，读取首页与模拟工程响应，保留内容类型和 Schema 校验。真实导航后按完整 URL 的 #/runtime 路由检查。故障代理继续限定 127.0.0.1，HTTPS 使用已有本机联调证书建立两段 TLS/HTTP1.1 连接，在代理内部识别 SSE 请求并阻断真实解密下行字节，保留旧 socket、STALE、重建及回收断言；Docker HTTP 不变。不关闭证书校验、不提交证书或私钥，不用于认证或生产流量。
- **防复发**：所有本机浏览器入口需统一协议解析、保留真实路由和目标检查；故障注入必须明确 TLS 边界，不能对 TLS 密文使用 HTTP 请求行匹配，不以忽略证书或协议降级绕过测试。Windows 新 HEAD 的代理单测、配置单测及两个真实 SSE 专项待复验，不提前关闭 E-128。

> **2026-11-24 · E-128 Windows 复验关闭**：维护者 Windows 最终日志：两份 SSE 脚本语法检查、Vite+（456 格式文件、298 受检零警告错误）、95 Markdown、协议配置 6/6、代理单测 5/5 均通过；React/Vue HTTPS 15173/15174 的普通 SSE 心跳、Tag 过期、静默重连、资源清理及真实下行阻断、STALE、主动重连、连接回收均通过，九项功能专项累计完成。最终日志未单独打印本地 SHA；GitHub 核对候选 HEAD ae249f55d372fc3babb2aec8011fdca45c62f99e 相对 85f30ff7 仅有条件语句格式化，无语义改动。维护者明确同意合并。 原 HTTP/HTTPS 协议阻塞解除；本机两段 TLS 代理实际通过，不代表生产工业通信或认证流量故障注入验收。

### E-129 · 历史缓冲区稀疏数组测试触发 no-new-array（PR #194）

- **Windows 实测**：维护者运行 `vp check --fix`，301 个受检文件零错误、1 项 `unicorn(no-new-array)` 警告，位于 `packages/core/test/tag-history-buffer.test.ts` 的 `new Array<TagValue>(2)`；格式化已完成。日志未单独打印本地 HEAD，当前远端候选仍存在该写法，尚未提供本轮 25 项测试结果。
- **根因与候选修复**：单参数 Array 构造器违反项目 Lint 规则。普通 `Array.from({ length: 2 })` 会创建含显式 undefined 的稠密数组，不能等价覆盖稀疏数组空位。改为数组字面量包含首个采样，再扩展 length 至 2；增加长度及 `Object.hasOwn(values, 1) === false` 断言，仍要求拒绝整批、已有历史不变。
- **防复发**：构造稀疏数组测试须同时符合 Lint 和真正空位语义，不禁用规则，不把空位替换为普通 undefined，不放宽原子性断言。不修改生产代码；最新 HEAD 的 Windows Vite+、25 项定向测试、中文文案和文档检查待复验。

> **2026-11-24 · E-129 Windows 复验关闭**：维护者 Windows 实测：Vite+ 459 文件格式正确、301 个受检文件零警告和错误；历史缓冲区 11/11、历史查询 8/8、TagStore 6/6，共 25/25；中文文案 328 文件及 Markdown 95 份全部通过。日志未独立打印本地 SHA；GitHub 最终候选 54b116e64a96acad12d0af75bbe9c23898c9b4f7 相对 069c63b9 仅三份 TypeScript 文件格式化，无业务或测试语义变化。维护者明确授权合并。 稀疏数组空位和批次原子性用例已通过，原 Lint 阻塞解除。

### E-130 · 历史归档不可变性测试遗漏异常断言约束（PR #196，E-003 同类复发）

- **Windows 实测**：Vite+ 461 文件格式正确，303 个受检文件零错误、1 项 `vitest(require-to-throw-message)` 警告，位于归档测试的无参数 `toThrow()`；46 项正式定向测试结果尚未提供。
- **根因与修复候选**：原测试以 Object.assign 修改冻结记录并使用无参数异常断言，违反 E-003。改为 `expect(Reflect.set(batch.records[0], "value", 300)).toBe(false)`，直接验证写入被拒绝，无需匹配不同引擎的原生 TypeError 文案。保留批次、数组、记录冻结及原始值、缓冲记录不变断言，不修改生产代码。
- **验证与防复发**：Node.js 22.16.0 独立实验确认冻结对象的 Reflect.set 返回 false、原值不变、Object.assign 抛出 TypeError；并非完整仓库测试。编写异常断言前核对 E-003，原生不可写属性可使用 Reflect.set 的布尔结果验证，禁止禁用规则或删除行为断言。Windows 最新候选零警告检查、46 项定向测试、中文文案及文档待复验。

> **2026-11-24 · E-130 Windows 复验关闭**：维护者 Windows 实测 D5c5：Vite+ 461 文件格式正确、303 个受检文件零警告和错误；归档 8/8、采样 13/13、历史缓冲区 11/11、历史查询 8/8、TagStore 6/6，共 46/46；中文文案 330 文件及 Markdown 95 份全部通过。日志未独立打印本地 SHA，当前远端候选为 73a06349e114a73465dd6551723820eb02cd589b。维护者明确授权合并。定向测试不代表完整 ready、生产采集、真实数据库持久化或现场工业安全验收。 冻结对象拒绝写入及数据不变断言通过，原 Lint 阻塞解除。

### E-131 · React 运行页替换时保留旧 Effect 尾部和重复变量（PR #198，待 Windows 复验）

- **Windows 实测**：维护者执行 `vp check --fix`，格式化在 `apps/web-react/src/runtime/RuntimePage.tsx:123:4` 报 Unexpected token 并中止。日志未打印本地 HEAD，远端文件 Blob d2a50e98e4d0277990dacbbc87e6025deba83811 确有同一残留。
- **根因**：扩展 RuntimeMonitor 时使用首次匹配的 return 作为旧组件替换边界，误匹配 Effect 的清理回调，遗留旧回调结束语句与同作用域第二个 svg 声明。与 E-013、E-055、E-119、E-120 同类，独立核心逻辑检查不能代替最终 TSX 解析。
- **最小修复**：删除旧回调及重复 svg 声明所在的五行（含分隔空行），保留当前 Effect 的清理函数、project 依赖及含 pageId 的 SVG 渲染。Vue、共享模拟源、历史事务和工业安全门禁不变。
- **实际复验**：协作容器 Node.js 22.16.0 / TypeScript 5.8.3 对完整修复前文件（git hash-object 与原 GitHub Blob 一致）以 ScriptKind.TSX 解析，得到 3 条语法诊断，其中 123:4 与维护者报错位置一致；修复后完整文件为 0 条。修复 Blob 5ce8ad1f52d20b72a3d0c7ce5f7d8ca845e148fb 与 GitHub 回读一致。正式 TypeScript 6、Vite+、Lint、类型检查及浏览器仍待 Windows 实测。
- **防复发**：组件重构不得以首个通用 return 字符串确定替换边界；必须使用唯一的结构化定位、检查完整差异、解析每个变更 TSX 文件，并对提交后 Blob 回读校验。无真实项目工具链时明确记录局部验证范围，不能用独立 Core 测试结果替代页面解析。

> **2026-11-24 · E-131 语法阻塞复验通过**：维护者后续 Windows 日志显示 Prisma Schema、Client 生成、Core 编译完成，`vp check --fix` 格式化完成，`vp check` 469 个文件格式正确、311 个受检文件零警告、Lint 或类型错误。原 TSX 解析阻塞不再出现。独立 Web 类型检查另报 E-133，不能据此认定完整质量链通过；维护者日志未打印 HEAD。

### E-132 · PR #198 验收顺序未先刷新生成产物（E-054 同类复发，已关闭）

- **现象**：维护者先运行 `vp check --fix`，出现 25 个类型错误、零警告；服务端无法识别 Core 历史导出和新 Prisma 模型，随之出现隐式 any。重新拉取源码后直接检查仍报相同错误。
- **根因**：验收指令把 Vite+ 类型检查放在 Prisma Client 生成与 Core Node 构建之前。Core 的 Node 条件导出读取 dist 声明，Prisma Client 亦由本地生成，Git 拉取不会同步这些产物。不是源码缺少相关导出。
- **修复和实际复验**：维护者依次执行 db:validate、db:generate、build:core、vp check --fix 和 vp check；Prisma 7.10.1 成功生成，Core 编译成功，469 个格式文件、311 个受检文件零警告错误，原 25 项错误消失。未执行数据库迁移，不新增依赖，不以 any 或重复导出掩盖错误。
- **防复发**：凡涉及 Core 公共导出或 Prisma Schema，给出验收指令时先校验 Schema、生成 Client、构建 Core，再做 Vite+ 与双端独立类型检查。保留现有 ready 的产物准备顺序。

### E-133 · 共享历史类的构造函数参数属性违反前端 erasableSyntaxOnly（E-006 同类复发，待 Windows 复验）

- **Windows 实测**：修复生成产物顺序后，Prisma 校验/生成、Core 编译与 Vite+ 均通过，`pnpm run typecheck:web` 在 React 的 tsc --build 阶段报四项 TS1294。TagHistoryArchiveWriter 的 buffer/storage 以及 TagHistorySampler 的 buffer/tagId 使用 private readonly 参数属性。Web 后续检查及文案、文档尚未执行。
- **根因**：共享 Core 使用 NodeNext 构建配置，未启用 erasableSyntaxOnly；浏览器共享 TSConfig 启用该限制，React/Vue 直接消费 Core 源码。因此 Core 编译成功和根 Vite+ 检查通过不足以证明前端独立类型检查通过。
- **最小修复**：两个类分别改为显式 private readonly 字段与构造函数赋值，保留参数顺序、类型、初始化和校验顺序、采样判定、归档幂等与回执语义。后端专用类、TSConfig、依赖、数据库 Schema 和迁移不变。
- **实际局部复验**：Node.js 22.16.0、TypeScript 5.8.3 对修复前后 GitHub 构造函数摘录（其余依赖为最小类型声明）使用 strict、ES2023、Bundler 与 erasableSyntaxOnly 执行 tsc --noEmit，修复前复现 4 项 TS1294、退出码 2；修复后 0 项、退出码 0。Node 原生类型擦除实际验证字段绑定、非法采样配置拒绝、工程范围冻结及重复归档写入者拒绝。不是完整仓库编译或 Vitest；Windows TypeScript 6、双端类型检查、正式单测与 ready 仍待运行。
- **远端修复证据**：TagHistoryArchiveWriter 提交 b0c1d7f7fc4eccbe91d9c46431f34a3bd599290e，Blob b9ac92dd13a62611b2b3e3f346810dd3d1431738；TagHistorySampler 提交 1098b214e4d89fa98719ce017aca99765510dc37，Blob e0d7dbbe53cd40d5ebf2bba76aa763c6e914bddc。均回读与预期最小修改一致。
- **防复发**：所有供浏览器消费的共享包使用可擦除 TypeScript 语法，不采用参数属性简写，不为兼容修复而关闭严格配置；把独立 Web 类型检查与 Core 编译均视为必须通过的门禁。不能将仅面向 Node 的构建或根 Vite+ 通过视为全链完成。

### E-134 · Prisma Skills 重复生成进入工作区质量检查（PR #202，待 Windows 复验）

- **Windows 实测**：HEAD `81ac5185e6d8f990a65b0a5d0a2b365ed93ff688`，固定依赖安装、Skills 同步和两版 Prisma 生成成功。Skills 列表显示三项技能分别写入服务端四个 Agent 目录；`vp check --fix` 报 317 个错误、68 个警告（498 个受检文件），命令链退出码 1，后续 ready 未执行。
- **根因**：原根脚本使用 pnpm filter 将 CLI 运行目录切换到 apps/server，且未限制 agents；第三方脚本进入项目自有代码检查。已核对 CLI 8.0.0-rc.35 源码，Skills 以进程 cwd 为根，配置路径不改变 cwd。
- **最小修复**：统一从仓库根启动已安装的 Prisma 8 CLI，显式指向原服务端配置，限制 agents 为 agents 并保留 check；只允许同步、列表、离线生成，沿用根目录已有格式化/Lint 排除规则。旧的本机重复副本需备份移出且撤销对应新增路径暂存；共享配置检查拒绝残留。无依赖、锁文件、Schema、迁移或正式查询语义变更。
- **防复发与验证**：Node.js 22.16.0 使用模拟 CLI 的三项独立入口测试通过；须 Windows 真实 Skills 同步、列表、两版生成及完整 ready 复验。不得通过关闭第三方过期检查或修改其代码消除告警。

### E-135 · Prisma 8 公开客户端工厂泄漏传递依赖类型（PR #202，待 Windows 复验）

- **Windows 实测**：同一日志在 `prisma8-readonly-client.ts` 触发 TS2883，工厂推断返回类型无法脱离 pnpm 中 @prisma/orm-family-sql 的 NoCollectionClasses 命名。
- **根因与候选修复**：Prisma ORM PostgreSQL 8.0.0-rc.25 的 runtime 公开导出 `PostgresClient<TContract>`，默认集合泛型由库内部处理。将项目类型别名改为 `PostgresClient<Contract>` 并显式声明工厂返回值，保留同一强类型 Contract、连接池与关闭语义；不使用 any、传递依赖深层路径或关闭类型检查。
- **验证**：固定版本公开类型源码已核对，正式 TypeScript 6、Vite+、Vitest 与真实 PostgreSQL 只读对照尚待维护者复验。

### E-136 · Prisma 8 CLI 前置配置参数导致命令解析失败（PR #202，待 Windows 复验）

- **Windows 实测**：HEAD `5be430a6dec9d071fc1827ee8b47a4f7f6671977`；pnpm 12.23.0 冻结安装、原三项模拟 CLI 测试通过，但真实 `db:prisma8:skills` 报 `CLI.UNKNOWN_COMMAND`，将 `--config` 识别为命令，退出码 2；后续列表与配置检查未执行。
- **根因**：入口把共享配置选项放在命令路径之前，模拟 CLI 只回显参数，未验证真实解析语法。固定 Prisma CLI 8.0.0-rc.35 的上游 `packages/cli-engine/tests/config.test.ts`（`--config on the command line`）验证命令在前、配置选项在后；Skills 上游测试同样先传入命令路径。
- **最小修复**：保持根 cwd、显式服务端配置、无 Shell、固定命令白名单及退出码传递，仅调整子进程参数顺序为命令路径、`--config`、配置路径。模拟 CLI 现在拒绝错误命令顺序并返回 2，保留原有安全用例。
- **局部复验**：Node.js 22.16.0 使用加强后的三项模拟测试，原入口 2/3 通过（退出码 1），修复后 3/3 通过（退出码 0），两个脚本语法检查通过。脚本 Git Blob 分别为 `bb4fae533f364b2a982370ca6c34103810efa160`、`189da799cae43b3cc2cd3f7c208b197207fdbca3`。协作环境访问 npm Registry 发生 DNS EAI_AGAIN，无法执行固定版本真实 CLI。真实 Skills 列表、同步、契约生成及完整 ready 尚待复验。
- **防复发**：包装第三方 CLI 时核对已锁定版本的命令语法及官方测试；模拟必须拒绝实际不合法的参数顺序，不能只检查回显与自设预期一致。先执行真实无写入的 Skills 列表，再执行同步及离线生成，随后进行完整质量门禁。

> **2026-11-25 · E-136 Skills 命令解析复验通过**：维护者 Windows 在 HEAD `a141b5a58eba622fb89a6f09f1a23fc2640b79a0` 通过加强后的模拟入口测试 3/3、真实 Skills 列表、同步及再次列表。CLI 报告根目录 D:\Workspace\adui-studio\adui-scada、check enabled，两项当前包内技能均为 synced；原 UNKNOWN_COMMAND 阻塞已解除。后续 config:check 因本地旧副本保护而退出 1；契约生成入口、E-134 完整质量验收和 E-135 类型检查尚未复验。

### E-137 · 包内 Skills 孤立副本被 Git 跟踪且本地重复目录残留（PR #202）

- **Windows 实测**：同一 HEAD 同步成功后，CLI 删除根目录的 `prisma-composer-core-concepts`；Git 显示其 SKILL.md 被删除。共享配置检查在 `apps/server/.agents/skills/prisma-8` 正确拒绝本地旧副本，退出码 1；不能认定其他旧目录全部存在或已清理。
- **根因**：此前保留了已跟踪的 Composer 生成技能，但当前仓库根 CLI 只识别 Prisma ORM PostgreSQL 与 prisma 两个技能来源。官方同步按已安装来源、配置 Agent 和元数据识别孤立技能并清理；Git 快进不会清除未跟踪的旧工作区目录。远端完整 Git 树核实服务端四个 Agent 目录未被跟踪，旧 Composer 文件不属于 skills-lock.json 的索引。
- **最小修复**：从候选分支移除该单一孤立 Composer 文件，更新 Skills 索引说明和验证记录；不安装额外依赖，不改 pnpm 配置、锁文件或质量检查。维护者仅备份迁出本机已知旧 Prisma 目录，保留其他 Agent 配置及原有根 Skills。
- **防复发与验收**：包内生成 Skills 的实际列表以固定依赖在仓库根运行的 CLI 为准，不能因过去的安装日志而保留失效生成文件；先核实 Git 跟踪状态，再处理本地残留。同步后应无重复副本且不产生孤立 Composer 删除记录。完整 config:check、ready 和只读数据库专项尚待实测。

> **2026-11-25 · E-134/E-135/E-136/E-137 局部门禁复验**：维护者在 Windows HEAD `e281d595efec99724798b837a1dc646435e8bdff` 备份迁出 12 个旧 Prisma 技能目录，CLI 入口测试 3/3、根目录重复同步及列表、config:check 退出码 0，Git 当时干净。Prisma 7 Schema 校验、Client 7.10.1 生成、Prisma 8 Contract 生成和 Core Node 构建通过；vp check --fix 及 vp check 均无警告、Lint 或类型错误（482 格式文件、324 受检文件），原 TS2883 未再出现，未报告 Skills 过期。旧副本与 CLI 入口阻塞解除；独立服务端类型检查、完整 ready 和真实数据库仍需验收。

### E-138 · 模拟 CLI 的机器输出触发中文文案门禁（E-022 同类复发，PR #202）

- **Windows 实测**：同一 HEAD 执行 ready，在 deps:check、config:check、env:check 和 LF 检查通过后，messages:check 在 scripts/prisma8-cli.cases.mjs:28 报一处日志文案缺少中文，整体退出码 1；后续单测、HTTP E2E 和构建未执行。格式化后 Git 出现四份自有源码及 pnpm Skills 忽略文件差异；维护者随后提交 ff92a981，纳入根目录两项包内技能的 132 个文件并保留自有源码格式化。
- **根因**：测试把模拟子进程的 JSON 数据输出写成字符串形式的 console.log，单行扫描器同时识别 console 调用和字符串字面量，误判为面向用户的日志。此前局部入口测试未独立执行实际文案检查。
- **最小修复**：仅将该模拟进程改为 process.stdout.write 输出 JSON，并添加中文说明；保留 JSON.parse、命令参数、退出码断言及全部安全用例。检查器不变，不关闭中文门禁，不修改第三方技能或覆盖维护者格式化。
- **局部复验**：Node.js 22.16.0 最小目录中使用与 ff92a981 Git Blob 一致的真实文案检查器和两个入口脚本；修复前复现唯一报错（退出码 1），修复后局部文案检查 8 个文件通过（退出码 0），Node 语法检查及三项入口测试 3/3 通过。修复后测试脚本 Blob 为 10aed9bfe70cf8905d82cb23c98daf55d9704bcb。未运行全仓文案检查、Vite+、完整 ready 或真实 PostgreSQL。
- **防复发**：测试进程的机器协议数据使用标准输出直接写入，面向用户的日志继续中文化；修改脚本后先执行 messages:check 和对应专项测试，再运行完整 ready。不能将局部复现通过记录为全仓验收。

> **2026-11-25 · E-134 至 E-138 工程质量复验关闭**：维护者 Windows HEAD `06a38de6680308a1ed49644450b43e5256f69922` 全仓中文文案 351 文件通过，CLI 3/3，Prisma 双版本生成、Core、独立类型检查、Vite+ 482 格式及 324 受检零警告错误、979/979 单测、63/63 HTTP E2E、95 Markdown、全部构建、ready 退出码 0；真实根目录 Skills 同步已在此前 HEAD 复验。上述结案仅对应工程质量，不等于历史非空查询已验收。

### E-139 · 历史只读专项遗漏数据库迁移前置核验（PR #202）

- **Windows 实测**：完整 ready 已通过。首次真实只读专项在 URL 安全门禁失败，屏蔽输入原始密码并构造完整 URL 后工程真实查询 MATCHED，历史阶段失败。数据库只读预检确认第八项历史归档迁移未应用，两张历史表及索引不存在。维护者明确确认后，Prisma 7 migrate deploy 成功，8 项迁移状态最新；只读专项 2/2、退出码 0，但历史 EMPTY。
- **根因**：先前验收指引未先确认本机历史结构及迁移状态，通用历史阶段脱敏提示不能区分缺表与查询缺陷。另将完整连接串作为 Read-Host 提示会泄漏凭据且不构成默认值，输入格式不能凭遮蔽字符推断。
- **防复发与验证**：不修改既有只读门禁或泄露第三方异常；先只读检查迁移和实际表/索引，缺失时须经明确授权仅用现有 Prisma 7 增量迁移，禁止重置或 Prisma 8 签名。密码仅屏蔽输入并编码，不回显 URL。EMPTY 只表示空结果，非空对照另用明确授权的随机合成夹具，先检查隔离连接及历史结构，严格验证正向结果后按本次联合主键事务清理。维护者已实测前述迁移及只读空查询通过；新增非空专项的真实执行仍待 Windows 验收。

> **2026-11-25 · E-139 非空对照复验关闭**：维护者 Windows 在 b12727f7 拉取、格式化后通过 483/325 Vite+ 零警告错误、352 自有文案文件及 95 Markdown、真实只读 2/2 和非空三方 1/1（专用夹具清理通过）、979 单测、63 HTTP E2E、完整 ready 退出码 0；后续格式化提交 b87eb651 已核对为纯排版。PR #202 按授权合入集成分支 f649105a。非空读取验收缺口关闭，但不证明 Prisma 8 写入事务或生产数据库接管。后续新增写入专项必须保持严格隔离 URL、真实数据库边界、迁移前置核验、约束与失败脱敏，不自动重试、签名或修改生产仓储。

### E-140 · 迁移预检参数化测试异构数组触发对象展开告警（PR #210，E-003/E-051 同类复发）

- **Windows 实测**：507 个格式文件、348 个受检文件零错误、1 条 `typescript(no-misused-spread)` 警告，定位 `scripts/inspect-prisma8-migration-readiness.cases.mjs:323` 的 `...changes`；375 个中文文案文件、96 份 Markdown 通过。日志未提供本轮 HEAD、九项离线测试及真实数据库预检完整结果。
- **根因与修复**：异构二维数组的元素被推断为普通联合类型数组，解构的 changes 可能包含 RegExp。仅将五组参数改为具名对象 `{ changes, expected }`，保持原错误正则、拒绝断言、五次调用及回滚关闭顺序；九项测试定义全部保留，不调整生产逻辑或 Lint 规则。修复提交 `5cee243361a1ebfac7560b019b5e59a05db0fe0e` 已回读一致。
- **局部实测及防复发**：Node.js 22.16.0 独立参数与合并结果等价测试 5/5、独立示例语法检查通过；TypeScript 5.8.3 声明生成确认原数组元素包含 RegExp、修复后 changes 为对象且 expected 为 RegExp。异构参数化测试优先采用具名对象，避免未收窄的数组联合类型展开，不禁用规则。协作环境无 pnpm/vp 且 GitHub 域名解析失败，正式 Vite+ 零警告、九项离线测试和真实 PostgreSQL 只读预检仍待 Windows 复验；不得签名或迁移。

> **2026-11-25 · E-140 Windows 复验关闭**：维护者在 HEAD `06990a536c931884f4d593e51a336cb7f9843329` 实际通过 Contract emit、CLI 3/3、离线预检 9/9、Vite+ 507 个格式文件与 348 个受检文件零警告错误、375 个中文文案文件、96 份 Markdown，增量退出码 0；真实 PostgreSQL 只读预检退出码 0，目录指纹 `73079d85974ddc9cbabf59741f2a4a94dd7bfff3d70a23bab27a7283456e8c52`，标记不存在、UTC、REVIEW_REQUIRED、签名许可否。日志最后两份脚本有格式化差异；远端最终 HEAD `adc3d55f1b4adb59d55a15213c9315641a4e1bc9` 相对验收 HEAD 仅两份脚本格式调整，归一化空白/尾逗号、字符串常量与 SQL 模板核对未发现业务语义变化。维护者明确授权后 PR #210 Squash 合入 `24391af99df003f19dbcec5a46d891874df03be7`。E-140 关闭，不代表迁移接管完成。

### E-141 · 原生 CHECK 谓词中的美元符号被测试替换字符串解释（原生 Contract 候选，局部复验通过）

- **现象**：协作容器 Node.js 22.16.0 使用与远端 Blob 一致的原生候选评审脚本及初版测试，实际执行为 7/8，首项逐字保留谓词测试失败；预期字符串中的正则结尾美元符号紧接单引号，触发 String.replace 的特殊替换序列，实际生成器输出仍为原始谓词。
- **根因与修复**：测试用字符串作为 replace 的第二个参数，动态 SQL 中的美元替换元字符被解释。修复提交 `ba3a821909a431aa63a468741962bc2e471d6ad6` 改为返回文本的替换回调，保留精确断言，不修改生成器或放宽 SQL 约束。
- **复验与防复发**：Node 语法检查及实际八项离线测试 8/8；本地评审模块 Blob `ba3fc5678489e7a9f50ea9776791e2b1b7ac42f9`、修复后测试 Blob `30d43d57a0a23a27a2033695df33c590d51cae8b` 与远端一致。对任意 SQL/正则等动态内容使用替换回调，避免特殊替换序列；不得通过删除美元锚点或归一化谓词掩盖测试错误。固定 Prisma 8 CLI 真实生成和 Windows Vite+ 全仓回归仍待验收。

> **2026-11-25 · E-141 Windows 复验关闭**：维护者在 HEAD `6fbc054ad0627520c44cc7765a696f68723735d7` 实测原生评审 8/8，真实候选生成及三十六项 CHECK 物理 IR 评审退出码 0。另有独立 E-142 排序告警，不影响本条谓词修复的复验结论。

### E-142 · 原生候选表映射集合缺少显式排序比较器（PR #213，待 Windows 复验）

- **现象**：维护者 Windows 在上述 HEAD 实测 CLI 4/4、预检/对照 16/16、重放门禁 9/9、原生候选 8/8；Vite+ 515 个格式文件、356 个受检文件零错误但一条 `typescript(require-array-sort-compare)`，位于 `scripts/prisma8-native-contract-review.mjs:81` 的 `[...mapped].sort()`。增量退出码 0 不能替代零警告要求。
- **根因与修复**：新增物理表映射集合未显式限定元素类型及排序比较器，触发与 E-027 同类规则。使用 Set<string> 的 JSDoc 和按字符串 UTF-16 码元比较的显式比较器，保持原默认字符串排序及历史基线语义，不使用地区排序改变数字与下划线顺序；不改变 PSL 模板、CHECK、外键、比较范围、指纹或 Lint 配置。代码修复 `06f427fc44f8e9ff8abb6a8d8a2aacf34c41adce`，新增排序回归 `17cf375756e5cc6c05c6a437296d860362e52d38`。
- **实际验证**：协作容器 Node.js 22.16.0 对修复后提取的 materializeNativeContract 函数、依赖的比较辅助代码进行语法检查和四项局部实测（字典序与模板顺序、缺失及重复表拒绝、与原默认排序等价、CHECK 谓词逐字保留）4/4 通过；提取片段本地与远端 1624 个 UTF-8 字节及 FNV-1a 32 位校验值 f02ba9ae 一致。不是完整九项仓库测试或 Vite+ 复验，待维护者确认。新增测试后本专项应为 9 项；保留已生成候选证据，不重复迁移、签名或清理目录。

> **2026-11-25 · E-142 Windows 复验关闭**：维护者在 HEAD `8252e1fc058b8f517f46efa5d93b7c71a4393633` 实际通过原生候选九项测试 9/9、Vite+ 515 个格式文件及 356 个受检文件零警告错误。中文检查另有 E-143 阻塞，增量链退出码 1，文档检查未执行；排序规则修复已得到实测验证，不代表整个 PR 已验收。

### E-143 · 原生候选集合 JSDoc 缺少中文说明（PR #213，E-103 同类复发）

- **现象**：维护者 Windows 在上述 HEAD 实测九项原生候选测试全部通过，Vite+ 零警告错误，但 `scripts/prisma8-native-contract-review.mjs:62` 的单行 `@type {Set<string>}` 注释触发中文文案检查，发现一处待处理内容，退出码 1，后续 docs:check 未运行。
- **根因与最小修复**：E-142 新增 JSDoc 时遗漏同一行中文说明，重复触发 E-103；之前仅验证排序及局部逻辑，没有复验新增注释的文案门禁。修复提交 `a19457229be7c590850f329f8c0af36f3ef64a9e` 仅在类型标注后追加“已映射的物理表名称集合”，保留类型、排序比较器、所有九项测试、生成及安全逻辑，不修改扫描器或 Lint 配置。
- **实测与防复发**：Node.js 22.16.0 使用与远端 Git Blob `00127f6ba4d622de026246be6fc0eca011099d5d` 完全一致的原中文检查器，在独立七文件最小夹具复现一处错误（退出码 1），追加相同中文说明后退出码 0，Node 语法检查通过。远端目标完整源码按原扫描器的单行判定逻辑核对，修复前一处、修复后零处，回读确认仅一行注释变化。新增 JSDoc 后必须先检查中文文案，不能仅修 Lint；局部夹具不是全仓库检查。协作环境仍无 pnpm/vp，修复后正式 Windows 九项测试、Vite+、messages:check、docs:check 待复验。保留现有候选及双库，不执行重放、签名、迁移或清理。

> **2026-11-25 · E-143 Windows 复验关闭**：维护者实际通过原生候选 9/9、Vite+ 515/356 零警告错误、中文文案 383 文件、Markdown 96 份及增量退出码 0，工作区干净。PR #213 按授权 Squash 合入 `4bada62a85fd099eb7a24857f66e2b411eb6a2bf`，未解除原生候选运行时阻塞。

### E-144 · Prisma 8 离线规划模拟结构与固定 RC 的真实机器响应不一致（PR #219，待 Windows 复验）

- **现象**：维护者 Windows 在 PR #219 通过原离线 9/9、原生评审 9/9、运行时评审 6/6、Vite+ 527/368 零警告错误、395 个自有文件中文检查、96 份 Markdown、增量退出码 0 后，实际离线规划包装器报“离线规划包含未填充、非新增操作或缺少预览”，退出码 1。官方子进程已退出 0，独立目录保留完整迁移包。
- **根因**：模拟 CLI 使用无封装顶层结果并强制要求 pendingPlaceholders=false；固定 CLI 8.0.0-rc.35 实际输出 kind=result、commandId=migration.plan、envelope.ok=true、envelope.exitCode=0，结果在 envelope.result，成功结果没有 pendingPlaceholders。直接读取顶层字段的检查必然错误拒绝。上传原包确认 46 项新增操作、无 placeholder 调用、无诊断，完整目标 JSON 与原生 JSON 深度相等，仅序列化不同。
- **修复候选**：按真实封装严格校验，区分失败阶段；仅允许缺省或明确 false 的占位符状态，并继续检查迁移源码；严格对照操作摘要和 PostgreSQL 执行 SQL 预览、拒绝非新增/未知参数/已应用语句及非空扩展目录。新增固定只读复验入口，复用历史、候选、版本、声明和目录完整性门禁，不启动规划器，不改原件、不覆盖、不自动重试。保持完整快照比较及签名/部署拒绝。
- **局部验证**：协作容器 Node.js 22.16.0 基于修复前同逻辑本地源码的补丁实际执行 12/12 回归及语法检查；对维护者真实 ZIP 独立解包后直接执行修正后的核心检查器，46 项操作摘要/预览与 ops.json 逐项匹配、目标 JSON 深度相等、三项声明哈希匹配，十个文件复验前后 SHA-256 均不变。远端保持维护者已有格式并应用同一逻辑，尚未执行最新 HEAD 的 Windows Vite+、中文/文档及完整复验入口。
- **防复发**：第三方 RC 的机器接口应先从实际成功和失败产物提取结构，再建立回归夹具，不能把文档列举字段当作无封装顶层的严格必填结构；生成器的成功与包装门禁成功分开记录，检查失败应给出具体阶段。迁移包的内部一致不等于物理等价、迁移标识重算或可部署。实际生成 SQL 无任何 COMMENT ON，历史 119 个中文注释仍是独立阻塞，不得篡改官方 JSON 或运行迁移来掩盖。
- **证据**：维护者实际上传 prisma8-native-baseline-review-20261125-172955.zip，SHA-256 55c1cc0c899095cdcdee3be8bd4e197592706e08b593dda302fa382bbd5b2af2；PR #219、docs/VALIDATION.md、ADR-0072。

> **2026-11-25 · E-144 Windows 复验关闭**：维护者 Windows 实测 12/12 基线、9/9 原生、6/6 运行时、Vite+ 527 格式/368 受检零警告错误、中文文案 395、文档 96、真实已有候选复验 46 项，目标、原文及迁移标识与原包一致，退出码 0。日志未单独打印本机 HEAD；远端最终 `fbe2fc2e370ab3cca807311fbb134a40022f5e0e` 相对 `21fcc5472fc0a91a283d924186ba8161fb50fbc8` 仅两份文件排版。经维护者授权 PR #219 Squash 合入 `55688fe7e261bdade6f7f72cb80329d31b1d478b`，E-144 关闭。 仅关闭真实 CLI 封装及已有候选只读复验阻塞，不代表注释完整、迁移哈希重算、自发射、部署或正式接管。

### E-145 · Unicode 正则中的裸右花括号导致新增测试无法解析（局部已修复）

- **现象与根因**：协作容器 Node.js 22.16.0 首次运行新增注释自发射逻辑测试时，匹配 rawSql 导入结束花括号的正则使用 Unicode 标志却未转义右花括号，触发 SyntaxError，测试未开始。
- **最小修复与复验**：仅对正则中的右花括号进行转义，保留匹配目标及原有断言；修复后核心、测试语法检查及八项离线测试 8/8 通过。修复在首次提交前完成，测试 Blob a4c5290e19b08715cd02d43d3d233e3917a97bae。固定 RC 与 Windows 全仓质量门禁未运行。
- **防复发**：使用 Unicode 正则时对语法保留字符明确转义，先 node --check 再运行实际测试；不得把语法检查或模拟测试当作真实迁移自发射验收。

### E-146 · 真实原生基线脚手架被固定排版匹配拒绝（PR #221，修复待 Windows 复验）

- **Windows 实测**：HEAD 87cade6f47db3bcd13a53f05f183ce108b89289a 开始验收，新增注释 8/8、DDL 8/8、基线 12/12；Vite+ 533 格式文件、374 受检零警告错误，401 个中文文案文件、96 份 Markdown，增量退出码 0。真实入口确认原包十文件、46 项 DDL、119 项注释及固定指纹，随后报“官方空起点迁移脚手架形状变化”，退出码 1。远端维护者格式提交 2ed5199726d95b8a8cc21e57a0186930b9f324dc。
- **根因范围**：此前以单行 import、固定空格/换行及完整文件结尾匹配脚手架，真实固定原件未通过其中一个断言；当前协作容器无法取回原 ZIP 的 migration.ts，无法确认具体不匹配的文本。失败发生于创建独立输出目录及启动自发射之前，不代表官方 self-emit 失败。
- **最小修复**：复用仓库已有 TypeScript，以语法树定位唯一官方命名导入、默认空起点迁移类、目标快照、单一 getter 返回数组及末尾官方入口；原文件十项哈希门禁不变。仅在原语法节点末尾插入 rawSql 导入及操作，不重排原有源码；再次解析并逐字核对原操作表达式。拒绝重复导入、非空起点、非数组、占位符、错误入口及语法错误。各阶段独立中文诊断；不放宽生成物、完整操作、快照或官方哈希比较。
- **局部验证与防复发**：Node 22.16.0、容器已装 TypeScript 5.8.3，以同逻辑源码执行新增两项及原八项回归 10/10，语法检查通过，新增夹具包含 CRLF、分行导入、尾逗号、返回类型、字符串内数组闭合标记及逐字恢复原源码断言。不是固定 RC 原文件或项目 TypeScript 6 全仓验证。今后不得把第三方代码生成的排版当作语义契约；真实产物仍需用已固定原件复验，失败保留诊断，不运行数据库或自动清理。

> **2026-11-26 · E-145/E-146 Windows 真实复验关闭**：维护者在 HEAD f4f134dd0a7772f57963d9ba8f8e85d01ac1874e 实测注释 10/10、DDL 8/8、基线 12/12，Vite+ 533 格式/374 受检零警告错误、中文文案 401、Markdown 96，增量退出码 0。实际独立 self-emit 干跑、完整 165 项比较、自发射及官方 migration check 均通过，原件与正式契约复核通过，官方新迁移标识 e6b95ed88834dce3f6448445a5ba12a00ba34c8e5c68f4335751659b15a77f17，退出码 0，工作区干净。远端最终 47d2d5fe137e1cc58076f0b9243584edf49bb454 相对验收起点仅两个脚本排版变化，维护者明确授权后 PR #221 Squash 合入 6dd53088aac7b48a7a76f37c594e6d176c65c1b0。关闭脚手架与离线生成阻塞，不代表数据库迁移及签名许可。

### E-147 · 第三座空库预检控制字符正则触发警告（PR #223，E-010 同类复发）

- **Windows 实测**：维护者运行五组专项共 45/45 通过，Vite+ 538 格式文件、378 受检文件零错误但两条 eslint(no-control-regex) 警告，中文 405 文件、文档 96，增量退出 0。独立候选固定十四文件及 165 项、官方再次干跑与完整性检查通过，证据指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e；真实空库预检另有 E-148。
- **根因与最小修复**：原始 URL 与百分号解码后口令分别使用控制字符正则，再次触发 E-010。改为逐码元 charCodeAt 检查，原 URL 仍拒绝 ASCII 0 至 32、127 及反斜杠，解码口令仍拒绝 ASCII 0 至 31 及 127，保留合法编码空格、原始 URL 和连接白名单、既有确认参数；不禁用规则、不降低安全门禁。
- **复验与防复发**：协作容器 Node.js 22.16.0 对与远端 Blob 完全一致的完整新核心、测试及固定 JSON 清单执行语法检查和十项测试 10/10 通过，新增穷举 ASCII 控制字符及编码边界回归。Vite+ Windows 零警告复验仍待完成；本地没有 vp，不能宣称全仓 Lint 通过。后续 URL 校验统一复用字符码检查，不再使用控制字符正则。

### E-148 · 第三座空库真实只读失败未区分连接与目录查询（PR #223，E-017 同类复发）

- **现象**：维护者 Windows 45 项回归、固定候选复验通过；在第三座专用库确认参数的真实入口中，原包十文件、46 项 DDL、119 项注释再次匹配，随后只输出“第三座专用库只读查询失败”，退出码 1。未取得库存在性、身份验证或具体 SQL 错误证据。
- **根因范围**：第三方异常在连接、启动事务、边界查询及目录查询的公共 catch 中统一脱敏，无法定位真实失败阶段；原始原因未确认，不能据此断言空库不存在、密码错误、SQL 有缺陷或权限不足。
- **最小修复**：保留既有 SQL、23 类检查、固定连接及证据白名单和回滚关闭；新增固定阶段以及已知 SQLSTATE/Node 网络错误码分类，涵盖 3D000、28P01、42501、42703、57014、ECONNREFUSED 等；未知错误仅输出固定中文回退，禁止回显原始异常、SQL 详情、连接串或凭据。回滚及关闭失败同样分类，不把失败当作成功。参照 PostgreSQL 官方错误码表，不依据通用失败消息改动数据库。
- **复验**：完整新核心 Git Blob 8393fec0fc3dedd504a3b7f5eeef51e2c1382bf1、测试 Blob 9c60881b6aad355bba3c3525ce1b837c64071cda、既有证据 Blob 6de926fef297190822192df32cf7aa5e8f9d6fc6 与本地文件一致，Node.js 22.16.0 实际 node --check 两模块及 node --test 10/10 通过；新增模拟各阶段已知错误及未知敏感错误码不回显断言。实际 PostgreSQL 新诊断及 Windows Vite+ / 中文 / 文档待复验。尚未创建、清理或迁移数据库；E-148 真实根因保持未确认。

### E-149 · 空库预检模拟参数的冗余 undefined 默认值（PR #223）

- **Windows 实测**：维护者五组专项 10+7+10+8+12=47/47，Vite+ 538 格式/378 受检，0 错误、1 条 typescript(no-useless-default-assignment) 警告，中文 405、Markdown 96，增量退出码 0。E-147 两条控制字符正则警告未再出现；E-148 的实际数据库失败原因尚未确认。
- **最小修复**：移除模拟客户端 failureCode 的冗余默认赋值，以可选 JSDoc 字段保留缺省 undefined，并显式标注固定错误诊断用例的元组类型。十项预检测试和全部原断言不变，不修改正式预检核心、固定证据、SQL 或数据库权限。
- **局部验证与防复发**：协作容器 Node.js 22.16.0 对修改后的模拟函数执行两项独立回归（含九组错误码）均通过，局部语法及 TypeScript 5.8.3 JavaScript 类型检查通过。仅删除默认值会使未显式声明的解构属性在局部 JavaScript 类型检查中产生错误，故保留可选类型。未执行最新提交的完整十项专项、Windows Vite+、全仓文案及文档检查，仍须维护者复验。
- **数据库边界**：维护者已明确授权仅创建本机第三座专用空库 adui_scada_fresh_prisma8_native；尚无实际创建或连接成功证据。若同名库已存在则保持原状，不重建、改所有者或清理。创建不等于部署授权；保持签名、迁移部署及正式 Provider 切换禁止。

> **2026-11-26 · E-147/E-148/E-149 Windows 结案补录**：维护者 HEAD f1c6b7cbaeb27a232413560c42b8811cba096cdc 实测五组 47/47、Vite+ 538 格式/378 受检零警告错误、中文 405、Markdown 96，增量退出 0；真实第三座 PostgreSQL 17.11 专用空库 23 类通过，回滚关闭、原件及十四文件指纹一致，退出 0，工作区干净。E-148 原始失败具体根因仍无独立证据；真实预检阻塞解除。经明确授权 PR #223 Squash 合入 2f8b692a8284f2eab182b5a44155bebaeff1c696。维护者已单独同意第三座专用库原生迁移；不代表正式 Provider 切换或其他库签名许可。

### E-150 · 第三座专用库真实迁移失败时官方错误封装被丢弃（PR #224，E-017/E-148 同类复发）

- **Windows 实测**：六组 52/52、Vite+ 542 格式/382 受检零警告错误、中文 409、Markdown 96，增量退出 0，工作区干净。维护者未单独打印本机 HEAD；远端最终 87b8e4d43144fda3e1118e43856bed395b63c4f1 相对 7b5256870c78d73d8367feb6638af23cbd3b6d24 仅两份脚本排版。真实空库及官方在线路径两次通过，固定十四文件证据一致；进入官方 db migrate 后包装器只输出子进程未确认成功，退出 1。未取得官方退出码、结构化错误或实际数据库回滚证据。
- **根因范围**：已确认包装器在 spawnSync 非零结果时丢弃 stdout/stderr/error 中的诊断，无法判断真实迁移失败类别。不能断言实际 DDL、注释、权限、前后置条件或 marker 的问题，也不能按文档所述事务原子性直接认定本次已经回滚。
- **修复候选**：在原分支冻结再次写入确认，不提供运行时绕过；保留原包、独立候选、历史、固定 CLI/Provider、SQL 与连接边界。新增只读恢复入口，复用专用 URL 白名单，检查实际目标、角色、所有者、其他会话及可重复读只读事务，读取 public 表/列/约束/索引/非空注释计数与固定 marker/ledger 表存在性、匹配统计；仅在未发现表或标记 schema 等时另行复用原二十三类空库门禁。回滚关闭后再核对证据，不执行迁移、签名、重置或业务数据查询。新增官方错误码、SQLSTATE 及进程错误白名单，仅从匹配命令的结构化封装提取固定代码，不回显原始异常、SQL、连接串、凭据或元数据。
- **实测及防复发**：Node.js 22.16.0 局部语法检查与六项模拟恢复回归 6/6；新核心 Blob bfd14ffc327b058eec860b74bcfa776bd35d3046、测试 Blob b9a779585572c8b6213b4ad6366def6098b021fd 与本地实测文件一致。依赖为仓库现有源码摘录，不是完整 Windows 或真实 PostgreSQL 验收。实际固定 RC 的 marker/ledger 字段及读取结果仍待验证，若不符以失败类别停止，不能据模拟统计宣称回滚或已迁移。原始失败诊断未被保留，须先检查数据库现状及必要的本机日志，再决定是否允许新的受控执行。

> **2026-11-26 · E-150 恢复验收补录**：维护者 Windows 七组 58/58、Vite+ 544 格式/384 受检零警告错误、中文 411、Markdown 96、增量退出 0；真实 PostgreSQL 170011 恢复检查退出 0，业务目录及注释九类计数均零，无 marker schema、marker、ledger 或旧迁移表，严格空库 23 类通过，十四文件指纹不变，工作区干净。远端最后 c5d77e6e23667a77662bfb5111d47396ba2ca57b 为格式化提交，经维护者授权 PR #224 Squash 合入 0ffb6672134c4676da31970d74b9bf7f7462bf89。此证据确认恢复后的受检空库状态，不证明首次执行的具体失败点或完整回滚。维护者补充容器日志，实际运行 postgres:17-alpine，健康检查通过；最后一条为 2026-11-26 00:48:31 UTC 目标库不存在，早于后来成功预检与原生迁移；其余为连接中断、认证超时和启动期间连接失败，未取得可关联首次官方迁移的错误。E-150 诊断丢失防护与只读恢复已验收，首次官方迁移失败根因仍待查。后续仅提供新一次性人工确认入口；旧写入确认继续拒绝，不自动重试，不调整数据库或候选。

> **2026-11-26 · E-150 诊断码复验补录**：维护者在 HEAD `240d70a3a2fbb3efeb43257ac1bb874d594bd75c` 开始 Windows 验收，恢复 12/12、迁移 5/5、空库预检 10/10（合计 27/27），Vite+ 546 格式/386 受检零警告错误、中文 413、Markdown 96，增量退出 0，工作区干净。最终 HEAD `ef8782371e3aaa0f56d557d3772ccc88e6db6ac3` 相对验收起点仅一份测试排版；经维护者授权 PR #225 Squash 合入 `9a8bfe5bb630c0c2dbb8b2df1c505f33d0948664`。真实一次性执行两次空库预检、唯一在线路径及固定证据核对通过，独占尝试记录已登记；官方迁移退出 2、诊断 `MIGRATION.SCHEMA_VERIFY_FAILED`，包装退出 1。随后真实第三座库 PostgreSQL 170011 只读恢复退出 0，九类目录及注释计数均零，无 marker schema、marker、ledger 或旧迁移记录，严格空库 23 类通过，十四文件指纹 `02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e` 不变。该证据不证明实际迁移成功或全部回滚过程。 原始直接错误诊断码已经取得，E-150 只读恢复及错误码识别已通过真实验收；具体结构差异仍未确认。

### E-151 · 宽容模式验收不能覆盖迁移后严格结构校验，且结构差异未保留

- **实际现象**：PR #225 已取得真实官方结构验证失败码及恢复证据，但原白名单诊断只返回固定错误码，未保留具体 schemaIssues。不能把已通过的宽容校验视为严格迁移验证成功。
- **源码核查与边界**：已核对固定 PostgreSQL Provider v8.0.0-rc.25 上游源码 `packages/3-targets/postgres/1-target/src/core/migrations/runner.ts`（https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/1-target/src/core/migrations/runner.ts）：app 空间在执行计划后、提交事务和更新 marker/ledger 之前，以同一 driver introspect 并调用 verifySchema，默认 strictVerification 为 true；失败携带 meta.schemaIssues。既有 #216 是宽容 schema-only 对照，不能代替迁移严格验证。尚未确认固定 CLI rc.35 是否覆盖默认选项，也未保留此次 schemaIssues 具体内容，严格模式只是待验证的差异假设，不得认定历史登记、中文注释或某一约束为根因。
- **最小后续候选**：本批冻结原确认和已消耗的单次恢复确认（无论本地记录是否存在），保留一次性记录和原件。只在既有 CLI 白名单新增 `db native-schema-verify-strict`，映射固定 `db verify --schema-only --strict --json`，复用原生配置、原 adui_scada_test URL 守卫与 PostgreSQL default_transaction_read_only、超时和 search_path 参数；不扩大允许库名，不运行任何写入，不改第三座库、候选、历史、正式 Provider 或依赖。严格 JSON 是官方机器输出，仅供维护者在本机提取诊断码、结构路径和差异类别，不分享原始输出、凭据、任意元数据或业务值。严格对照可能返回历史 Prisma 7 登记等未声明对象，不能据此推断第三座库实际失败点，也不应删除对象、放宽验证或签名。
- **验证**：协作容器 Node.js 22.16.0 核对 CLI Blob `16308a36bfddaf90380afc42000c155b853f7aff` 及现有 URL 守卫 Blob `3a84f36578e21973f9f1c4fe6a60e391e80fd32b` 与本地一致，CLI 语法检查通过；独立模拟子进程 5/5（严格参数与根 cwd、只读选项、退出码，宽容行为保持，非法目标/选项、附加参数/写命令拒绝，离线环境隔离）。首次局部测试受 Node 22.16 默认未启用 TS 类型擦除影响为 3/5，使用 NODE_OPTIONS=--experimental-strip-types 后 5/5；不是 Windows Node 24 仓库九项回归，不是固定 RC 实际结构验收。Windows CLI 9 项、恢复 12 项、迁移 5 项、空库 10 项及 Vite+、中文、文档与真实严格对照尚待维护者执行。

> **2026-11-26 · E-151 严格控制库验收补录**：维护者 Windows 实测 CLI 9/9、恢复 12/12、迁移 5/5、空库 10/10，共 36/36；Vite+ 546 格式/386 受检零警告错误、中文 413、Markdown 96、增量退出 0、工作区干净。固定 RC 与两份 Contract SHA-256 通过；历史验收库真实宽容及严格 schema-only 均退出 0，严格官方机器结果 True。日志未单独输出本机 HEAD，远端 PR #226 HEAD ac0b7abad8094b0ce38036f1fe5a2a234709cbd7，经明确授权 Squash 合入 5797d5388eac7b531ae13e51e0b336ef770bf460。仅确认控制库结构符合契约，不证明第三座库迁移后的实际目录或失败原因。

固定 Provider rc.25 Runner 源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/1-target/src/core/migrations/runner.ts 的 applyPlan 在 postcheck 和幂等检查均启用时先执行 postcheck；非空且全部满足则跳过该操作，否则继续执行 precheck、execute、postcheck，随后 app 空间整体 schema 验证。已有 DDL 对照只验证 execute 文本，并未分析真实 precheck/postcheck 参数及是否可能提前满足。此为调查方向，不能断言实际发生过跳过，也不能把空检查或相同检查判定为故障。控制库严格验证已通过，不再把宽容/严格差异单独作为根因。CLI rc.35 实际参数、真实失败 schemaIssues 和失败瞬时结构仍缺证据。

> **2026-11-26 · E-151 执行检查真实验收补录**：维护者 Windows 实测 PR #227：执行检查 4/4、DDL 8/8、候选完整性 7/7，共 19/19；Vite+ 549 格式/389 受检零警告错误，中文 416，Markdown 96，增量退出 0，工作区干净。真实固定离线报告退出 0，十四文件指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 不变，46 项结构、119 项注释，缺前置 1、缺后置 1、相同前后 0，状态 EXECUTION_CHECK_REVIEW_REQUIRED。日志未打印具体操作标识或报告全文，不能断言两项为同一操作或判定实际发生错误跳过。日志未单独打印 HEAD；远端唯一 HEAD 8328529cd078bfb6ff37df206c426ca864c0dcd5，经明确授权 Squash 合入 46d9e0e757d1ad46c3b88f302f012612da4356f0。

新增上游证据：v8.0.0-rc.25 标签的 CLI 共享源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/control-api/operations/run-migration.ts 在 perSpaceOptions 显式传入 strictVerification: false，不能继续将 Runner 默认 true 当作实际迁移参数；此标签 CLI 源码不等同维护者已安装的 CLI rc.35，后者实际选项仍未核实。相同标签的 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/control-api/operations/db-verify.ts 使用 collectAggregateNamespaces(aggregate) introspect，再按空间 verify；而 Runner 使用 destinationContract 直接 introspect/verifySchema。Provider 公开控制入口 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/9-facade/src/exports/control.ts 与 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/control-api/client.ts 的 schemaVerify 使用完整反序列化契约直接 introspect/verifySchema。该差异值得对照，但不证明第三座库失败由聚合或非严格模式导致。

### E-152 · 直接结构验证入口在 finally 中抛出证据复核异常（PR #228，E-107 同类复发）

- **实际现象**：维护者 Windows 实测 PR #228：直接结构 4/4、执行检查 4/4、候选完整性 7/7，共 15/15；Vite+ 552 格式/392 受检，0 错误、1 条 eslint(no-unsafe-finally) 警告，中文文案 419、Markdown 96、增量退出码 0，工作区干净。日志未单独打印本机 HEAD；远端 b7d5bcd0e607485e75d11fd880447ea0bc8b0105 相对交付 HEAD ea5cb8760751cf60078e46e291500dd9710f0303 为三份源码排版提交。真实历史验收库 adui_scada_test 的直接宽容与严格验证均 ok=true，issueCount=0、warningCount=0、issuePaths=[]，退出 0，十四文件证据指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 不变，状态 DIRECT_SCHEMA_REVIEW_REQUIRED，签名与部署均 false。这里的数据库结构警告为零不等于 Vite+ 零警告。
- **根因与最小修复**：最小修复：E-107 同类复发。入口原 finally 中直接 throw 违反 no-unsafe-finally，且证据复核失败会覆盖先前验证或关闭失败。将成功与异常路径统一交给 runLockedDirectSchemaReview：先等待原只读验证及关闭，捕获既有脱敏诊断，再独立复核固定指纹；指纹不同或复核异常都记录固定中文原因，最后在普通控制流汇总抛出，不在 finally 内改变控制流。成功或失败均执行证据复核，双重失败不输出成功 JSON、不掩盖原始脱敏阶段，不回显第三方异常。保持原 CLI 参数、连接白名单、超时、只读设置、快照、候选、输出格式、退出码 0/4/1、签名及部署冻结。
- **验证与防复发**：协作容器 Node.js 22.16.0 使用与远端当前三个源码及 URL 守卫 Blob 字节一致的文件进行修改；真实执行三份新增修改后源码 node --check 与 node --experimental-strip-types --test scripts/prisma8-native-direct-schema-review.cases.mjs，7/7 通过（保留原 4 项并新增 3 项：关闭后复核及保留不匹配报告、成功验证后指纹变化/读取异常阻断、验证与关闭失败同时证据异常的汇总脱敏）。修复后核心 Blob 5f46984ef13c58344eff20f018434d6301c2e96b、测试 13fd48c16052cddb7fb13ce01f5a11b185b42023、入口 9da69724fd8834e1d4a76008426ef49da93cc8b4 与本地相同。容器没有完整仓库、固定 RC、真实数据库、pnpm 或 Vite+，修复后的 Windows 格式、零警告、文案、文档及真实入口尚待复验；不冒称已经消除全仓警告或迁移成功。
- **真实证据补录**：维护者从已存在的离线报告提取出 missingPrecheck 与 missingPostcheck 均仅为 schema.public，identicalChecks=[]。该项为已验收的 CREATE SCHEMA IF NOT EXISTS public（实际 SQL 使用双引号）；Runner 的空 postcheck 不会触发预满足跳过，其余 164 项均具备前后检查。不能据此确认实际执行情况，也没有证据将该项视为失败根因。历史库聚合、直接两种路径各自宽容与严格均通过；未复现失败事务内目录，仍无第三座库原始 schemaIssues，CLI rc.35 实际选项仍未核实。

> **2026-11-26 · E-152 Windows 复验关闭**：维护者在明确打印的 HEAD c10e154cb38170b4c58fa4ab9917a089e5bdadb6 实测 PR #228 E-152 修复：直接结构 7/7、执行检查 4/4、候选完整性 7/7，共 18/18，Vite+ 552 格式/392 受检零警告错误、中文 419、Markdown 96、增量退出 0，工作区干净。按明确授权 Squash 合入 3bfb92229980f5f46a1f7c9244d4e3c59ff83d4c。E-152 静态质量与模拟保护复验关闭；修复前真实历史库直接验证两种模式均通过，但此次日志未包含修复后的真实数据库复验，不重复登记为新的数据库实测。

> **E-150/E-151 取证后续**：固定 Provider rc.25 上游 Runner 源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/1-target/src/core/migrations/runner.ts 在事务内结构验证失败时返回 MIGRATION.SCHEMA_VERIFY_FAILED 并携带 meta.schemaIssues；CLI 共享源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/utils/runner-failure-error.ts 将 failure.meta 保留在 CLI 错误对象。上游 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/1-core/framework-components/src/control/schema-diff.ts 的 issueOutcome 明确从 expected/actual 是否存在派生 not-found、not-expected、not-equal；解释类别仅为 differs、possibly-equivalent。固定 CLI rc.35 的最终 JSON 序列化仍须实测，不能将 rc.25 标签共享源码认定为安装包完整实测。现有迁移包装器在内存捕获 stdout/stderr 后仅输出白名单错误码；一次性尝试记录只含范围和指纹。仓库代码未持久化原始 schemaIssues；不能确认维护者是否另有原始机器输出，也不能从恢复后空库反推失败时具体差异。

新增只读离线诊断解析器：只接受已有机器诊断的标准输入，16 MiB 上限，匹配唯一 db.migrate 结构失败封装，兼容直接错误、逐行事件最终错误及最终诊断数组；命令、严重度和结果状态矛盾、重复或畸形结果拒绝。仅输出契约白名单结构路径、由 expected/actual 存在性派生的类别、两种已知解释类别和数量，未知路径脱敏，不输出节点原值、摘要、解释正文、凭据、连接串或任意元数据；缺失列表与空列表分别用 null 与 0 表达，均不代表零差异通过。入口复用原包/固定十四文件门禁，另核对候选 contract.json 长度及 SHA-256，复用已有路径白名单，输出前复核固定证据。离线入口不认证日志来源，不调用 Prisma CLI、数据库驱动、迁移、签名或任何写入；不能通过旧错误码重构丢失的具体结构差异。退出 0 仅表示取得非空合法脱敏差异，4 表示唯一失败但缺少具体差异，1 表示输入或证据拒绝。所有报告 signingAllowed 和 deploymentAllowed 均为 false；旧迁移入口及写入冻结门禁不变。

### E-153 · 独立迁移配置在暂存文件检查时缺少 Node 全局类型（PR #230，待 Windows 复验）

- **Windows 实测**：维护者六组专项 51/51、Vite+ 559 格式/399 受检零警告错误、中文文案 426、Markdown 96、增量退出 0。全仓格式化留下五份暂存文件。真实迁移指令在工作区干净门禁处拒绝，未读取专用口令、未启动复现入口、未消耗一次性尝试。JetBrains Git 提交触发共享 staged 的 vp check --fix，对五份暂存文件检查报 apps/server/prisma8-native-repro.config.ts 的 process.env TS2591，退出 1；提交 Hook 回退任务产生的修改，不得把全仓检查通过视为提交检查通过。
- **根因范围**：根 tsconfig 仅包含 vite.config.ts，服务端 tsconfig 仅包含 src、test 及 vitest.config 文件；独立 Prisma 配置位于服务端根，未被其 include 直接覆盖。共享 staged 单独检查暂存路径，Node 全局类型未加载是实际错误所指向的原因；固定 Vite+ 内部选择 TypeScript 项目的完整过程仍待实际复验。根与服务端已声明 @types/node，不新增依赖或放宽共享检查。
- **最小修复**：仅在第四座专用配置文件顶部显式声明 Node 类型引用，保持原 process.env、连接白名单、独立路径、候选和冻结门禁不变。不修改共享 tsconfig、不关闭 Hook、不绕过类型检查。
- **局部实测**：协作容器 Node.js 22.16.0、TypeScript 5.8.3，模拟 types=[]、已安装 Node 类型和两个 Prisma 配置模块声明。原配置 Git Blob d2c867d9c56e7e91a3323309359ec9ba6c07cdf7 精确复现 TS2591，退出 2；独立最小夹具中仅导入 node:process 仍报 TS2307，退出 2；添加文件级 Node 类型引用后完整配置 Blob 4f81c22c14a30e60f88def57f7671352dce096c2 检查退出 0。使用模拟配置工厂实际验证合法专用 URL 及七种错误/缺失 URL，共 8/8 通过。该结果不是固定 Prisma RC 或 Vite+ 实测，Windows 暂存路径检查及真实 pre-commit 仍待复验。
- **防复发**：独立 Node 配置须确认文件自身具备必要类型来源；全仓检查后新增暂存文件专项验证并实际通过 Git Hook，保存格式化改动后同步远端，核对最终提交及干净工作区才允许第四座一次性实验。不通过删除尝试记录、跳过 Hook、增加全局类型或更改数据库授权解决。

> **2026-11-26 · E-153 复验及 E-150/E-151 取证补录**：维护者 Windows 六组 51/51、Vite+ 559 格式/399 受检零警告错误、中文 426、Markdown 96、增量退出 0，修复后的格式提交 a25962d7f4eee6db5a7b5cd35080486ec205c0bd 已推送且真实实验明确核验本机与远端一致，工作区干净；未独立取得成功 Hook 输出。PR #230 经授权合入 265c02a7fd679abf3771140c4196135b1cbdb40f。第四座真实迁移官方退出 2，MIGRATION.SCHEMA_VERIFY_FAILED，两项 CHECK 的实际失败诊断已认证解密、精确确认 ARRAY_CAST 与 ELEMENT_CAST 差异；E-150/E-151 的诊断缺失问题在第四座实验中取得实证，但第三座旧失败的原始差异仍不可恢复。后续新候选须从独立源文件发射，禁止根据长度推测而直接改写旧 JSON 或哈希，禁止仅依据控制库比对通过宣称迁移重放成功。固定版本 exact-named CHECK 比较文本，不能以字符串规范化自行放宽任意约束。原第四座入口及配置明确冻结，不依赖本地证据文件存在；不删除任何证据或重试。

### E-154 · 第四座复现实验保留候选被中文文案扫描误纳入（PR #231，待 Windows 复验）

- **Windows 实测**：五组专项 43/43（7+9+7+8+12），Vite+ 563 文件格式通过、403 个受检文件零警告错误。messages:check 对 apps/server/.artifacts/prisma8-native-repro-candidate 根契约声明及目标快照声明报四处 Prisma 自动生成英文注释，退出 1；后续文档检查未执行，增量退出 1。日志未提供本机 HEAD 或工作区状态；尚无新修复契约实际发射结果。
- **根因**：第四座单次实验创建的独立十四文件副本位于服务端工作区 .artifacts 下，中文扫描从 apps 递归进入该目录；已有排除清单只覆盖正式生成物和独立注释候选，没有同步纳入第四座副本。共享 Format/Lint 清单也缺少这一精确路径，故补齐以保护保留证据；未证明此次 Vite+ 已改写副本。
- **最小修复**：沿用现有归一化相对路径排除机制，仅新增 apps/server/.artifacts/prisma8-native-repro-candidate 及共享 Format/Lint 中同一路径的子树模式。相邻路径和其他自有源码继续受检，不排除整个 .artifacts 或放宽中文判定，不翻译、删除或修改官方生成物、固定指纹、候选、数据库连接或冻结逻辑。新增实际子进程扫描回归两项，并注册 test:messages 至 ready。
- **局部实测**：Node.js 22.16.0、原扫描器 Blob 3fa8fc77f683c931510d39855f6dee775252e42f，独立临时目录包含根声明、嵌套快照、原注释候选及自有源码。修复前新增两项回归均失败（退出 1）；修复后 2/2 通过（退出 0），断言根及快照声明原文保持不变，自有英文注释与名称相近的其他目录仍被拒绝。局部自有文案扫描 7 文件通过；语法检查通过。修复扫描器 Blob af4904e7fcb233d712da2b16bf3c5cafa9d914bb、测试 Blob 8b05d9dcb232ffb4a48536da9da581e9c51150ba 与远端一致。真实 Windows 完整扫描、共享 Vite+、文档检查及第四座副本实际十四文件指纹待复验；不能把临时夹具视为真实实验目录验收。
- **防复发**：新增第三方独立生成目录时同步检查中文文案、格式化与 Lint 精确边界，并增加真实目录形状回归；任何已保留的迁移证据必须先复核字节及指纹，再继续离线候选生成。若真实副本不符，应保留现场，不恢复、不覆盖、不重试数据库迁移。

> **E-154 Windows 复验关闭（2026-11-26）**：维护者 Windows 在 HEAD 15b533cf43cb37b4d378a41248381cc46f3f5b66 完成 PR #231 验收：累计专项 45/45，Vite+ 564 格式/404 受检零警告错误、中文 431、Markdown 96，增量退出 0；固定 RC 官方修复契约发射退出 0，第四座十四文件指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 单独复核退出 0。维护者授权后 Squash 合入 3537b9b878a2e33da442c9a7ce16d4c41eb9df26。新 storageHash 为 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436；仅两项已定位的 CHECK expression 与新存储标识改变，正式 Prisma 7 和四座数据库均不变。尚未验证 PostgreSQL 往返。 本批沿用同一精确边界，将新独立迁移包目录加入中文扫描、共享格式化与 Lint 的排除清单，并扩展临时目录回归，实测中文回归 2/2，仍拒绝相邻目录和自有英文注释；实际新迁移包生成后全仓复验待执行。

### E-155 · 将两个缺失排序规则版本误报为版本匹配（PR #237 后续）

- **真实现象**：PR #237 已经维护者明确授权 Squash 合入 `fc459570f39708cc3746bc140d8d9e3fe96d6425`。Windows 增量验收四组专项 35/35（7+8+12+8），共享配置通过，Vite+ 582 格式文件/421 受检零警告错误，中文文案 448 文件、Markdown 96，退出码 0、工作区干净；增量日志未独立打印本机 HEAD。维护者另行明确授权四个冻结库系统目录只读核验，并在已打印的合并 HEAD 上实际执行固定离线计划与目录采集，退出码 0；计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a` 不变，四库两集群、UTF8、libc（c）、LC_COLLATE/LC_CTYPE 均为 en_US.utf8、locale=null、记录版本=null，旧报告 recordedCollationVersionMatches=true。旧源码将实际版本与记录版本作严格相等比较，由此可知实际版本亦为 null；这只能证明目录字段相同，不能视为排序规则版本或运行库身份已获认证。八项宿主机许可均为 false。
- **确定根因**：旧目录采集以 `row.version === row.actualVersion` 校验，两个值同为 null 时也成立，随后无条件将 recordedCollationVersionMatches 设为 true；目录元数据相等与存在可核实的版本不是同一结论。前一轮候选生成时另静态发现 SQL 模板转义及 Docker 参数下标错误，均在本次验收前更正；未将其伪称 Windows 失败。
- **修复与防复发**：本批修正 PR #237 的目录报告语义，保留已记录的历史原始结果，不改 SQL 查询、只读事务、角色、库名、端口、固定证据及正式 Prisma 7。新增 actualVersion 字段；仅两版本均存在且相等才报告 recordedCollationVersionAvailable=true、recordedCollationVersionMatches=true、recordedCollationVersionStatus=MATCHED；libc 两版本均为 null 时报告 false/null/UNAVAILABLE，缺失字段、单侧 null、版本不一致、非 libc 双 null、自定义规则均拒绝。保留 allFrozenCollationsMatch 兼容字段，其含义仅为目录元数据一致，并以 allFrozenCollationCatalogMetadataMatch 明确说明。两座容器必须与已固定镜像 ID 相同；仅通过 Docker inspect 的固定模板读取挂载目标 JSON（不读取源路径或环境），并以两次 docker diff 检查指定 libc/locale 路径及其祖先和子树的可见变更。路径不规范、挂载覆盖、可见文件变更、异常输出均先于数据库连接拒绝，保留固定中文诊断。本次保守规则也可能因 Docker 报告的祖先目录变更而拒绝正常容器，须评审实际观察，不删除、重建、清理或修改冻结容器以通过。成功仅报告 containerImageIdentityMatched=true、localeRuntimePathsObservedUnchanged=true，collationRuntimeIdentityVerified 始终为 false；Docker inspect/diff 不是实际进程加载库的内容哈希或 locale 行为认证，亦不排除未列路径、环境覆盖、并发变化。第五座尚未创建，后续创建与真实执行仍须分别授权；所有许可及来源认证继续为 false。
- **实际验证**：协作容器 Node.js 22.16.0 实际运行目录专项 12/12（原 7 项扩展为 12 项）及宿主机专项 8/8，共 20/20，零失败、零跳过；核心、测试、宿主机、入口及宿主机测试的 node --check 均通过。缺少确认参数及非 Windows 环境的真实入口均实测退出 1，未调用 Docker。两个变更文件 Git Blob `ed27fd1d673de3e651313bc819419e1c0a7e8af7`、`66eef27a877a9f5ac61944bd2e337ceebdeefcad`，原宿主机 `a7a56e5e7bbd0ef499c22e6b8712e5d296a36cf9`、宿主机测试 `cc58bd01b67b6e37c7cf92fe797a360f3d09443f`、入口 `e526e21c3362ce05d65ef8b2843f3be4a3a9bc1b` 与本地实测文件字节一致；执行模块仅取原始两个固定导出，未运行完整依赖环境。真实 Windows Docker inspect/diff、更新后的四库目录采集、完整 Vite+、中文文案及 Markdown 待维护者复验；本批未执行任何 PostgreSQL SQL、未创建或修改任何数据库资源。

### E-156 · 全新安装对象及诊断码缺少显式字符串排序比较器（PR #241，E-142 同类复发）

- **现象**：维护者 Windows 四组专项 52/52（11+13+15+13），共享配置通过，Vite+ 592 格式文件、430 受检文件零错误但三条 typescript(require-array-sort-compare) 警告；中文 457 文件、Markdown 97 份通过。尚无真实官方发射或 PostgreSQL 19 只读预览结果。
- **根因与修复**：全新安装核心存在四处默认字符串排序，测试另有一处默认排序。核心统一显式 UTF-16 码元比较器，并明确对象标识及诊断码集合的字符串类型，JSDoc 同行保留中文说明；测试使用固定预期清单，新增数字、下划线、乱序输入及诊断码去重回归两项。不使用地区排序，不放宽任何对象、指纹、诊断、数据库身份或权限门禁，不改变 PSL、注释 SQL 或依赖。
- **局部实测**：协作容器 Node.js 22.16.0 对实际修改的规划与诊断函数提取片段、原夹具和两个新增测试执行语法检查及测试，另验证比较器与原默认字符串排序等价，共 3/3 通过，提取片段 4874 个 UTF-16 码元、FNV-1a 校验值 1d9d1de5；源码及测试 Git Blob 分别为 7295a31fd1e4da7509a51a43a81a107a2f450668、764c8c968e7aba985fb4d89e1bd1acb05184e096，远端回读一致。不是完整十三项测试或 Vite+ 验收。Windows 专项及质量链仍待复验。
- **防复发**：所有新增字符串排序须检查元素类型并显式保留原码元顺序；新增类型注释同步核对中文门禁，提交前实测完整质量链。真实初始化仍须先完成只读预览、合并并取得维护者独立授权。

> **2026-11-27 · E-156 Windows 复验关闭**：维护者 Windows 四组专项 54/54（13+13+15+13），Vite+ 592 格式文件/430 受检文件零警告错误，中文 457 文件、Markdown 97 份、增量退出码 0。八份源码格式化经正常提交 Hook 后推送 HEAD 09385336fa9a7880965c89597b85dea7b1742a99，官方发射及真实 PostgreSQL 19 只读规划通过，45 项新增操作、23 类空库检查、databaseInitialized=false。PR #241 按维护者授权 Squash 合入 4a06766da5d9ec99bed96104dc26c17d21112d43。合并后再次预览通过；维护者另行授权并实际在已核验的合并提交运行首次初始化和独立严格校验，分别返回 FRESH_DATABASE_INITIALIZED、FRESH_DATABASE_VERIFIED，databaseInitialized=true，严格校验退出码 0，工作区干净。仅数据库结构及中文注释已验收，不代表正式 NestJS Provider 已切换。

### E-157 · 授权仓储注入改造遗漏历史 ACL 对照测试构造调用（PR #244，待 Windows 复验）

- **现象**：维护者 Windows 修复前全新原生专项 28/28、原生运行时 7/7、四份身份及装配专项 39/39、HTTP E2E 63/63，共 137/137；Core 构建、双版本客户端/契约生成及共享配置通过。vp check --fix 在 445 个受检文件中报告 TS2739 一项错误、零警告，格式化完成但增量退出码 1；后续独立 vp check、中文、文档、服务端构建和真实原生授权只读烟测未执行。日志未给本机 HEAD。
- **根因**：ScadaProjectGuard 首个参数已由具体 PrismaService 改为 AuthorizationReadStore，历史 ACL 对照测试仍传入 { client, onModuleInit, onModuleDestroy }，缺少 findActiveExternalIdentity 与 readProjectGrants；属于 E-047/E-069 同类测试依赖同步遗漏。
- **最小修复**：仅为 apps/server/test/prisma8-project-acl.db-spec.ts 中的历史 Prisma 7 Guard 构造调用补充 Prisma7AuthorizationReadStore 导入并包装原 database；复用现有适配器，不新建客户端、不改变 Prisma 8 对照 Guard、隔离库 URL、授权断言、撤权及清理逻辑。不改生产代码、数据库或配置。
- **验证边界**：已逐一读取当前 PR HEAD 的 59 份服务端 spec、db-spec、e2e-spec，核对两个改造构造函数的直接调用及显式 provider 匹配，并复核正式身份模块及原生烟测；仅发现上述直接构造调用仍传原数据库对象。协作容器 Node.js 22.16.0 / TypeScript 5.8.3 用最小依赖类型声明及对应真实端口签名复现旧调用 TS2345（缺少同样两个方法，退出 2），包装后 strict noEmit 退出 0。此为最小类型复现，不是仓库 TypeScript 6 或真实 SDK 编译；完整 Windows Vite+、中文、文档、服务端构建、原生只读烟测仍待复验，未执行历史数据库专项或数据库写入。
- **防复发**：改变注入端口或构造函数签名时，按当前功能分支全树逐一核对正式模块、所有直接 new 调用、测试 provider 与全部历史 db-spec/e2e-spec；不能以定向 Vitest/E2E 全绿替代全仓类型检查。先生成依赖产物再执行 Vite+，保持历史隔离测试不连接新业务库，不用 any 或类型断言掩盖类型不兼容。
- **证据**：维护者 Windows TS2739 原始日志、PR #244、apps/server/test/prisma8-project-acl.db-spec.ts、docs/VALIDATION.md。

> **2026-11-27 · E-157 Windows 复验关闭**：PR #244 Windows 修复后 Core 构建、双契约离线生成、Vite+ 607 格式文件/445 受检文件零警告错误、中文 472、Markdown 97、NestJS 构建、git diff --check 均通过，增量退出 0；此前修复前专项与 HTTP E2E 137/137。正常 Hook 格式化提交 c0990870e13e8cf143af144344c3f96d49b563ae 已推送，五文件远端差异仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、databaseInitialized/providerReady/providerClosed/readOnlyBoundaryVerified/authorizationReadVerified/missingProjectDenied=true、providerSwitched=false，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释，退出 0、工作区干净。维护者明确授权 Squash 合入 02087974c7cba37857cae1984c0a5fc2a09fb16d；无额外远端 CI 记录。E-157 的 Windows 类型修复已复验，历史隔离库写入测试未执行。 本条仅关闭类型构造遗漏，不代表新身份写入已验收。

### E-158 · 共享身份事务端口泄漏原生 Contract 类型并保留冗余默认值（PR #245，待 Windows 复验）

- **Windows 实测**：维护者 Windows 首轮 Core 构建、Prisma 7 客户端与新原生运行时契约离线生成（databaseAccessed=false）、共享配置通过；全新专项 28/28、运行时 7/7、身份与装配 58/58、HTTP E2E 63/63，合计 156/156。vp check --fix 报历史会话与 OIDC 候选 operation(tx) 两项 TS2345，原生身份测试 timeout 默认值一项 typescript(no-useless-default-assignment) 警告（451 受检文件）；格式化完成但增量退出 1。日志未提供本机 HEAD，后续独立检查、文案、文档、构建、真实烟测未运行。
- **根因与修复**：根因为共享端口 Pick<Prisma8Transaction, raw/query/execute> 仍携带新原生 Contract，历史 Contract 的主键声明缺少新生成物要求的 name，raw.sql 类型不可赋值。改为仅暴露参数化文本查询与影响行数的共享端口，两套适配器分别以自身强类型事务构造和执行 SDK 计划；保留相同的八条业务 SQL（模板逐字核对）、参数、事务超时、历史隔离库/Issuer 门禁、原生前后边界及只读拒绝、业务锁和影响行数判断。不跨契约断言、不拼接 SQL、不新增连接或修改生成产物。返回列缺失或非文本时失败关闭；移除测试模拟函数冗余默认值。新增两项 Vitest 候选覆盖两代适配器参数转发及异常行、原生签发遇异常行模拟回滚。
- **验证边界**：协作容器 Node.js 22.16.0、TypeScript 5.8.3，以最小 SDK 类型模型（两代 Contract 主键 name 差异、参数化 raw/query/execute 签名）复现旧端口类型不兼容并通过新端口 strict/noUncheckedIndexedAccess/exactOptionalPropertyTypes 检查；四项独立模拟测试通过，覆盖两代适配器参数转发、影响行数及缺失/继承/非文本列拒绝。该模型不等于已安装 Prisma 8 RC 或仓库 TypeScript 6；协作容器无固定 SDK、完整依赖、pnpm/vp 或本机 PostgreSQL。Windows 完整增量质量门禁及真实只读烟测仍待复验。保持 Draft，不切换正式根模块、不启用定时清理、不执行数据库写入或迁移。
- **防复发**：共享端口不直接 Pick 含具体 Contract 的 SDK 事务成员；对历史及原生各自的真实事务上下文进行编译验收，保留参数化计划与同一事务安全门禁；检查测试 Mock 参数默认值，定向 Vitest 通过不代替全仓类型检查。
- **证据**：维护者 2026-11-27 Windows 原始日志、PR #245、apps/server/src/auth/prisma8-auth-transaction-port.ts、docs/VALIDATION.md。

> **2026-11-27 · E-158 Windows 复验关闭**：维护者 Windows 复验全新专项 28/28、原生运行时 7/7、身份与装配 60/60（原生身份 11/11）、HTTP E2E 63/63，共 158/158；Vite+ 613 格式文件/451 受检零警告错误、中文 478、Markdown 97、NestJS 构建和 git diff --check 均通过，增量退出码 0。正常 Hook 格式化提交 da0c6a5eb348e5c4238b032bf30eed26f0ee937b 已推送，核对 13 文件差异仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释及存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436 一致，databaseInitialized/providerReady/providerClosed/readOnlyBoundaryVerified/authorizationReadVerified/sessionReadVerified/identityWriteDenied/oidcDiscoverySkipped/missingProjectDenied=true，providerSwitched=false，退出 0、工作区干净。维护者明确授权 Squash 合入 feat/mvp-first-integration 的 961c4b0278d3de5fbd4fdc3515b3783fb58f43e8；E-158 类型与 Lint 复验关闭，真实身份写入、并发消费及回滚仍未验收。

### E-159 · 原生工程事务后置身份漂移测试遗漏异常消息（PR #247，E-003 同类复发）

- **Windows 实测**：维护者 Windows 在 2cdbbd7441c7bb7bc7b74d5cfbba9b7ff3f1c781 完成全新专项 28/28、原生工程写入 11/11、查询 10/10、模块装配 9/9，共 58/58；Vite+ 619 格式文件/457 受检文件零错误但一条 vitest(require-to-throw-message) 警告，中文 484 文件、Markdown 97 份、NestJS 构建、git diff --check 及增量退出码 0。正常 Hook 格式化提交 bc8c9ecd03988c97c1349427be59f9aca7c374c4 已推送，三文件差异仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释一致，全部既有只读核验及 projectWriteDenied=true，providerSwitched=false，退出 0、工作区干净。
- **根因与最小修复**：后置身份漂移夹具将 role 改为 wrong，实际由 requirePrisma8RuntimeIdentity 抛出“Prisma 8 运行时数据库身份、标记或连接边界不一致”。仅将无参数 toThrow 改为该确定文案，保留边界执行顺序、模拟拒绝及未提交断言，不改变业务 SQL、提供方或数据库。静态复核唯一替换及该文件无无参数 toThrow；Windows 原生写事务定向测试、Vite+ 零警告及中文/文档检查待复验。
- **防复发**：编写所有新增异常测试时逐项核对真实抛出点及专属消息；提交前扫描无参数 toThrow，禁止禁用 Lint、放宽断言或以退出码 0 代替零警告验收。真实 PostgreSQL 写入和回滚仍未验收，不执行旧库专项。
- **证据**：维护者 Windows 日志、PR #247、apps/server/src/projects/prisma8-runtime-project-version-store.spec.ts、docs/VALIDATION.md。

> **2026-11-27 · E-159 Windows 复验关闭**：维护者 Windows E-159 复验 HEAD 8d18844f189afb726a27e95f66b84ffeda41e7b2：原生工程写入 11/11、619 格式文件、457 受检文件零警告/Lint/类型错误、中文文案 484、Markdown 97、git diff --check 均通过，退出码 0、工作区干净。此前 58/58 增量及 PostgreSQL 19 真实 FRESH_PROVIDER_SMOKE_READY（projectWriteDenied=true、providerSwitched=false、指纹和结构数量一致）通过，修复只修改测试及文档，未改变业务或烟测代码。维护者明确授权，PR #247 已 Squash 合入 feat/mvp-first-integration 的 6ef45e964c2b2bb87b4a01eed1e66cd3321fda9d。E-159 已关闭。 禁止用退出码替代零警告门禁，后续新增异常断言继续核对专属消息。

### E-160 · 原生清理后注释测试条件断言与身份标记错误文案未同步（PR #250，E-003 / E-023 / E-086 同类复发）

- **Windows 实测**：维护者完成 pnpm 12.23.0 锁文件刷新及 frozen 安装，退出码 0，移除 Prisma 7 三项直接依赖及 98 个包。原生契约离线生成通过，12 表、85 字段、36 CHECK、20 索引、13 外键、119 注释及存储指纹保持一致。全新专项 28/28、CLI 4/4、React/Vue/NestJS 类型检查、全量 82 文件 966/966 单测均通过。Vite+ 498 格式文件、339 受检文件零错误但存在两条 vitest(no-conditional-expect) 警告。身份绑定专项 13/14，原断言 /缺少已完成/ 与实际“本机业务库未通过 Prisma 8 原生存储标记验证”不一致，ready 退出码 1。维护者已推送锁文件和格式化提交 fb46b1d6710deea055fa90a92b4df97c3a2c73db。
- **根因与修复候选**：原生模型中文注释测试在两个条件分支内直接调用 expect；改为收集声明与前置注释，再在测试主流程断言模型数量及所有不合格声明为空。身份测试未同步旧迁移错误文案；改为精确匹配实际原生标记异常，同时覆盖预览和显式写入的拒绝、回滚、无插入及无提交。仅修改两个测试文件，不更改安全门禁、数据库、依赖或运行时代码。
- **防复发**：每次替换校验机制及中文异常文案必须同步搜索旧文案断言，按当前实际抛出点验证所有调用模式；条件分支只收集数据，测试主流程统一断言，禁止禁用规则或放宽安全断言。检查警告数量，不能把退出码 0 视为零警告。
- **验证边界**：协作环境对当前 PSL 复核 12 模型、122 项模型与属性声明均有中文注释；分别移除模型文档注释和字段文档注释的反例均被收集逻辑识别，实际身份错误文案与拒绝回滚路径已静态核对。Windows 定向测试、Vite+ 零警告、完整 ready 及真实只读原生 Provider 烟测尚待复验，不登记为通过。
- **证据**：PR #250、维护者 Windows 日志、apps/server/src/database/prisma-schema-comments.spec.ts、scripts/oidc-lab-identity.cases.mjs、docs/VALIDATION.md。

> **2026-11-27 · E-160 Windows 复验关闭**：维护者 Windows 已完成 PR #250 最终复验：中文注释 2/2、OIDC 身份 14/14、全新安装 28/28、CLI 4/4、82 个文件 966/966 单测、6 个文件 65/65 HTTP E2E；498 格式文件、339 受检零警告/Lint/类型错误，中文 365 个自有文件、文档 97 份，React/Vue/NestJS 构建通过。React 单个 chunk 591.62 kB 的构建体积警告暂保留。锁文件刷新与冻结安装已通过，移除 Prisma 7 三项直接依赖及 98 个包。真实 PostgreSQL 19 只读 FRESH_PROVIDER_SMOKE_READY，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释一致，所有原生根模块及只读标志为 true，最终退出码 0、工作区干净。远端验收提交 dbab7c2a7ca3737e23fd451811aef92981378801，维护者明确授权，PR #250 已 Squash 合并至 feat/mvp-first-integration 的 94106b29b328833d944f35361004411b5a3ddab2。E-160 已关闭。 两个测试文件修复及完整质量链已实测；防复发规则仍保留。

### E-161 · HTTPS 探针误拒绝 SSE 重复 no-store 响应头（局部修复通过，待 Windows 复验）

- **真实现象**：协作环境 Node.js 22.16.0 与真实 Nginx 隔离夹具使用候选共享模板、临时可信 CA/回环 IP SAN 证书及模拟上游；原探针在上游也返回 Cache-Control: no-store 时抛「本机 HTTPS 代理响应异常」。既有模拟服务 headers() 本身就发送 no-store，Nginx 的 SSE location 也追加 no-store，因此不能只比较单条字符串。该问题未在维护者 Windows 实际发生。
- **最小修复**：仅在探针将合并头按逗号拆分、去空白和忽略指令大小写，每个指令必须是 no-store，允许重复但拒绝缺失、public、max-age 或混合策略。不修改模拟服务、Nginx 缓存门禁、TLS、路由或业务数据。新增仓库回归定义覆盖单值、重复、大小写和四类拒绝。
- **验证与防复发**：已实际复现旧探针失败，修复后 Node TLS 六项及真实 Nginx 三项通过，探针 Git Blob 471574addbead49c7c467b1616ce34e3b0548d3b 与本地一致；新增断言与启动相关共八项在 V8 隔离模拟中通过。代理链的响应头可能被合并，须按协议语义校验且保留冲突拒绝。Windows 完整 Docker 22 项、真实七服务 HTTPS 和 Vite+ 零警告仍待验收，不提前关闭本条。

> **2026-11-27 · E-161 Windows 复验关闭**：维护者 Windows 在候选 HEAD 3e677cd2dca74b0d621cb8bed029018f8b5e62a0 实测 Docker 22/22、环境和 LF、中文文案 367 文件、Markdown 97 份、Vite+ 500 格式/341 受检零警告错误、git diff --check、四镜像构建、七服务运行、容器原生只读、双端 HTTP 及宿主 HTTPS 探针均通过，增量与真实验收退出码均 0。正常 Hook 格式化提交 56f48c2f81e9df95f9d97253098abef300ea665d 已推送，远端三文件差异仅 Markdown 围栏及 JavaScript 排版，无业务变化；无审查阻塞或额外远端 CI 记录。经维护者明确授权 PR #252 Squash 合入 feat/mvp-first-integration 的 b1218c0fd290344cf152500b4105e24ee9b29745。E-161 已关闭。日志未包含双端真实浏览器渲染证据，不将其视为浏览器或登录验收。

### E-162 · 独立诊断码被中文文案门禁误识别为英文异常提示（局部复验通过）

- **实际现象**：协作环境 Node.js 22.16.0 对与远端 Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 完全一致的中文检查器运行最小目录。初稿虽由 OidcProbeError 构造函数生成中文消息，但 19 处 throw new OidcProbeError 的首个字面参数是 INPUT、CA、JWKS_KEYS 等固定机器码，原单行扫描器将其判为缺少中文，退出 1。尚未发生维护者 Windows 失败。
- **最小修复**：将错误类明确区分 message 与 code，由同一 oidcFailure 工厂构造真实中文提示和独立诊断码；所有失败分支的拒绝条件、阶段、代码、异常类型、进程退出值与父进程白名单保持不变。不修改扫描器、不禁用规则、不翻译机器码、不隐藏第三方异常以外的实际失败状态。
- **实际复验与防复发**：修复后真实检查器在十文件最小目录退出 0，Node 语法、TypeScript 5.8.3 局部 JS 类型检查、十项离线门禁及七项真实 Node TLS 夹具全部通过，核心 Blob bcd4a4637a775ffcb213324d6b2a75220198d939 与远端一致。错误类必须明确区分用户可见文案与机器协议状态，新增异常分支应先执行中文检查再交付。局部复验不是全仓文案或 Windows Vite+，完整 35 项和真实 Docker Keycloak 联调仍待验收。

> **2026-11-27 · E-162 Windows 复验关闭**：维护者 Windows 在候选 HEAD f75b7e6fd06f7031b475b62be7b30b0b8f0e8a05 实测 Docker 35/35（编排 25、Keycloak 探针 10），环境/LF、中文文案 370 文件、Markdown 97 份、Vite+ 503 格式/344 受检零警告错误、git diff --check、四镜像构建、七服务运行、容器原生只读、双端 HTTP/HTTPS 及真实宿主与容器 Keycloak Discovery/JWKS 一致性均通过，增量与真实验收退出码均 0。正常 Hook 格式化提交 b74a3fe6b8ac5e2d1b2d4da9dfb2524d4375799d 已核对五文件仅排版；经维护者授权 PR #253 Squash 合入 feat/mvp-first-integration 的 b5378e263962d25883894e3416038472f845f1cb。E-162 已关闭。尚无正式授权码兑换、ID Token 验签或登录会话实测证据。

### E-163 · 正式 OIDC SDK 未显式开启应用层 JWS 签名验证（源码核实，候选待验收）

- **源码核实**：当前锁定 openid-client 6.9.1 / oauth4webapi 3.8.9。上游固定标签 v6.9.1 的 src/index.ts 中 enableNonRepudiationChecks 明确注册 validateApplicationLevelSignature，授权码流程仅在启用时执行该签名检查；OIDC Core 允许直接 TLS Token 响应依赖传输层验证，但项目 ADR-0065 明确要求验签。原 Discovery 服务仅固定 RS256 算法，没有启用此扩展，不能将已通过的公钥探针或历史 Mock 当作签名已验证。此为静态契约缺口，不声称已观察到真实伪造 Token 登录。
- **最小修复**：在既有正式配置完成元数据核验后调用 SDK enableNonRepudiationChecks，保留库的 State、Nonce、PKCE、Issuer、Audience、时间和算法验证，不另行手写 JWT 协议。新增真实 SDK 回归使用临时 RSA 密钥生成合法签名及错误私钥签名，分别断言成功和拒绝且都读取 JWKS；尚需 Windows 安装依赖执行。Docker 特定连接适配固定公开 Issuer、内部 keycloak:8443、可信 CA、TLS IP 身份及路径/方法/请求头门禁，无不安全回退。
- **验证与防复发**：协作环境执行独立适配器六项离线测试及七项实际临时 TLS 测试 13/13，局部 TypeScript 5.8.3 使用固定 SDK 接口最小声明检查通过；未运行实际 SDK 测试、全仓 Vite+ 或真实 Keycloak 正式登录。以后升级 SDK 须同时核对固定版本协议行为和真实有效/无效签名回归，而非只检查签名算法元数据。

> **2026-11-27 · E-163 Windows 复验关闭**：维护者 Windows 实测 PR #254：Docker 编排/只读探针/传输 41/41，Discovery 9/9（含真实 SDK 合法及错误 RSA 签名），Callback 12/12，共 62/62；Vite+ 505 格式文件/346 受检零警告错误、中文文案 372、Markdown 97、NestJS 构建及 git diff --check 通过，增量退出码 0。四镜像构建、七服务、容器原生只读、双端 HTTP/HTTPS、宿主与容器正式 OIDC Discovery/JWKS 通过，真实验收退出码 0。验收起点 d4494ef95e7b8c2aa0af799cfe0b9f68cfdbb20c，Hook 格式化提交 8f517321f2f4d2b10f85e960438f9b6db18f0821 经远端逐文件核对仅排版，无语义变更；维护者明确授权 Squash 合入 feat/mvp-first-integration 的 88024689f43419a01f9008b047643181498b853c。E-163 SDK 验签回归关闭，不代表真实 Keycloak 授权码、登录或写事务已验收。

本次常驻数据库连接候选防复发：E-021 继续区分宿主根环境与 Docker 随机凭据；E-139/E-148 先严格复核新库目录、标记及集群，失败不生成绑定、不启动应用；E-157/E-158 复用正式唯一原生提供方和事务端口；E-107 不在 finally 改写控制流；E-017 固定错误提示不输出凭据。协作环境局部类型检查首次因 Node 类型声明路径未定位而失败，改用已安装声明目录后通过；不是项目源码诊断。V8 编排夹具没有真实 WHATWG URL，明确跳过原 URL 专项，不能记为完整 Docker Node 测试。尚无 Windows 新代码故障证据。

### E-164 · PR #255 默认根模块 HTTP 回归缺少 Vitest 显式断言（E-012 复发）

- **现象**：维护者 Windows 在 de8dc9e07e2fe265658984b7cf6c662830b89db9 执行完整增量验收，Docker 49/49、HTTP E2E 71/71 均通过，vp check 仍报告 apps/server/test/app.e2e-spec.ts:32 的 vitest(expect-expect)，510 个格式文件、351 个受检文件，1 警告 0 错误；退出码 0 不能代替零警告。真实七服务、常驻 Prisma 8 原生只读、双端 HTTP/HTTPS 和正式 OIDC Discovery/JWKS 均已通过。
- **原因**：新增默认根模块隔离回归仅调用 Supertest .expect(404)，没有仓库 Vitest 规则识别的显式 expect，未落实 E-012 已记载的预防措施。
- **最小修复**：保留 GET /health/database 与 Supertest .expect(404)，取得 response 后追加 expect(response.status).toBe(404)，不改变被测路由、期望状态、业务代码或 Lint 规则。
- **验证边界**：修复测试提交 a2829cad1b38b611fcbe1439b1f4fc736744c467，远端 Blob 71eee900f3771ae3cea1d333c0f6a97973f0abbd；回读与预期唯一替换逐字一致，提取实际测试体并模拟 Supertest/Vitest 验证 404 通过、200 与 503 拒绝，3/3。协作环境没有完整项目依赖及 Vite+，真实 E2E 与全仓零警告待 Windows 复验；不宣称问题已关闭。
- **防复发**：每个新增 HTTP 测试必须检查 Vitest 显式断言，并在真实 Vite+ 报告确认零警告，禁止以 Supertest 链式断言、退出码或禁用规则代替。

> **2026-11-27 · E-164 Windows 复验关闭**：维护者 Windows 在 HEAD e7be1b522cf66e507ab7e2af5d83e61d51cb98b6 复验 HTTP E2E 7 文件/71 项、Vite+ 510 格式文件/351 受检零警告、Lint、类型错误、Markdown 97、git diff --check，退出码 0、工作区干净；前一轮 Docker 49/49 与真实七服务、常驻原生严格只读连接、双端 HTTP/HTTPS、正式 OIDC Discovery/JWKS 验收有效。维护者明确同意后 PR #255 Squash 合入 feat/mvp-first-integration 的 1870937aa0c2d77103c06a55f219491a1c87dd34，E-164 关闭。未取得额外远端 CI 运行记录。 本批候选新增测试均使用明确断言；仍需维护者对新提交复验完整 Vite+ 门禁，不得以退出码代替零警告。

### E-165 · Node 原生 assert.throws 正则匹配包含异常名称（PR #256，待 Windows 复验）

- **Windows 实测**：维护者 Core Node 构建、Prisma 8 原生契约离线生成及 NestJS 类型检查通过；Docker 五套件 59/60（新增临时事务 8/8，宿主编排 28/29）。唯一失败位于 scripts/docker-stack.cases.mjs 第 185 行，带首尾锚点的异常正则预期未包含 Error: 前缀，增量退出码 1；HTTP E2E、环境、中文、文档、Vite+ 和真实容器验收未执行。日志未独立打印本地 HEAD，远端原交付 HEAD dbea8ac0f84c5c3066922e0648bc4c35f4d993d2 的对应源码一致。
- **根因**：Node 内置 assert.throws 在直接传入 RegExp 时匹配异常的字符串表示而非仅 message。上轮隔离 V8 自定义断言只匹配 error.message，导致错误未被发现。真实宿主返回的固定脱敏异常文案正确，不是数据库或探针业务故障。
- **最小修复**：仅将该测试的三个机器诊断 expected 改为 name 与 message 的精确对象断言，保持严格数据库失败、执行中止、报告不完整、已知阶段和未知敏感阶段脱敏等原断言及测试总数，拒绝多余文本；不修改生产代码、数据库、容器、依赖或权限。测试修复提交 ea109ccdead21c08bbd7b504873c388637a44113，Git Blob a9136d9c7df17d9fec5ac3c9454aae2e221cf158，提交后全文回读与预期一致。
- **局部实测**：协作环境 Node.js 22.16.0 使用原生 node:assert/strict 和 node:test，对远端实际事务诊断分支（1580 个字符，FNV-1a 1a4c7578）及实际参数化测试循环（891 个字符，FNV-1a 1588db86）提取复现。旧断言失败，错误与维护者日志一致，退出 1；修复后三组诊断通过，附加测试验证文案附加模拟敏感值、错误异常名称、不抛异常均被拒绝，共两项局部测试通过，退出 0。修复循环 990 个字符、FNV-1a bebd0a69，与远端回读一致。使用最小外围夹具，不等于全量 Docker 测试；完整 Windows 60 项、71 项 HTTP E2E、Vite+ 零警告及真实临时事务仍待验收。
- **防复发**：不得使用自定义断言替代原生 Node/Vitest 断言验证实际异常语义；精确异常契约优先使用 name/message 对象；环境受限时直接使用真实运行时的断言进行最小复现。保留错误脱敏负例，不通过移除锚点放宽安全检查。

> **2026-11-27 · E-165 Windows 复验关闭**：维护者 Windows 于 2026-11-27 在 HEAD 47b84f8e2ece8cffebe931013b1cca865dc3cc41 完成两轮增量验收，均退出 0；Core 编译、Prisma 8 原生契约离线生成（databaseAccessed=false）、NestJS 类型检查、Docker 五套件 60/60（独立临时事务模拟 8/8）、HTTP E2E 七文件 71/71、环境及 LF、中文文案 380 文件、Markdown 97 份、Vite+ 513 格式文件/354 受检文件零警告、Lint、类型错误及 git diff --check 均通过。首次增量后工作区干净。存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，12 表、85 字段、36 CHECK、20 索引、13 外键、119 注释保持一致。 同一候选的四个 Docker 应用镜像构建、七服务启动、容器独立原生只读及常驻连接、React/Vue HTTP 和宿主 HTTPS、宿主与容器正式 OIDC Discovery/JWKS 严格只读验证均通过，常驻只读回归退出 0。OIDC 登录尚未启用。没有真实临时表 DDL/DML、SDK 实际提交/回滚/清理、正式业务写入或浏览器登录证据。 远端 47b84f8e2ece8cffebe931013b1cca865dc3cc41 相较 83ba2f3ba6585691f0f08696e230f2d1de637c73 的五文件差异已核对仅为排版。E-165 已关闭；PR #256 仍保持 Draft，真实临时事务门禁未关闭，不将模拟或常驻只读回归视为写事务验收。

### E-166 · B2 真实角色事务核验错误粒度过粗（PR #259，E-017/E-148 同类复发）

- **实际现象**：维护者 Windows 实测 PR #259：Docker 83/83（角色事务 8/8、事务内目录 2/2），Prisma 8 全新专项 29/29，共 112/112；环境/LF、中文 386 文件、Markdown 99 份、Vite+ 521 格式文件及 360 受检文件零警告/Lint/类型错误、git diff --check 均通过，增量退出码 0。维护者已推送格式化提交 6426a35570f6fd71d5b3baedc5eef44004da2b67，相较 1f009bd683dc28263a6501837e9a02b1e2a5d4f3 的四文件差异已核对为排版。真实 `docker:db:role:bootstrap --confirm-rehearse-docker-roles` 进入角色属性、精确授权及有效权限核验阶段后失败，退出码 1；&& 短路导致独立状态核查未执行。未获得具体 SQLSTATE、断言差异及独立角色状态；不据此宣称数据库层根因已定位或真实演练通过。
- **已确认代码缺陷与最小修复**：最小诊断修复：仅修改 `scripts/docker-db-role-bootstrap.mjs` 及对应 Node 测试。对角色属性、直接 ACL、有效对象权限、有效列权限、切换运行角色、运行角色身份及标记、启动工程读取、恢复管理身份八个固定步骤分别脱敏；仅允许 PostgreSQL 官方白名单 SQLSTATE（未知为 UNKNOWN），精确匹配失败仅报告预期/实际行数、未匹配的固定预期项序号和预期字段名，不回显实际目录名、值、连接串、凭据、SQL 原文或第三方错误正文。失败路径只有收到 ROLLBACK 命令标签才补充回滚确认，回滚未知及提交未知仍拒绝成功、禁止自动重试。原八条 SQL、所有权限白名单、精确匹配条件、确认参数、Compose、业务数据和正式准入均不变；真实根因尚待新诊断证据。
- **复验边界**：协作环境 Node.js 22.16.0 从格式化前已有 Git Blob 精确本地副本应用同一诊断修复，真实 `node --check` 两文件及 `node --test` 10/10 通过（原八项加两项参数化诊断回归，涵盖 12 类故障）。远端使用相同修改保留维护者的既有格式化，新增诊断核心块 3107 个字符/FNV-1a 202e8a23、两个新增测试块 1927 个字符/FNV-1a c8a5594f 与本地实测逐字校验一致；远端两个文件全文回读一致，但本地测试文件整体 Blob 仍与远端存在既有排版差别，不冒称完整最新远端字节实测。核心修复提交 adb3d4d70fe0164e26bb76a2f46be6fde358f4f8、测试提交 edbc67493bef64b7438d6bb3838d7a2ed87b72af。完整 Windows Vite+、中文/文档、Docker 预计 85 项与真实 PostgreSQL 演练未执行。
- **防复发与恢复**：在固定真实数据库事务中，所有关键 SQL 查询及证据断言须具备可区分的脱敏诊断；未知失败保留原拒绝行为，模拟测试不能替代 PostgreSQL 实机。先单独执行 `pnpm run docker:db:role:bootstrap:status` 并检查退出码 0、`rolesPrepared=false`；若已存在角色、状态不一致或失败，停止并保留现场，不删除、不回收权限、不执行创建。再完成定向测试与全仓增量质量复验，只有只读状态明确确认两个角色不存在且质量门禁通过后，才单独重新执行已明确确认的回滚演练；如仍失败，只提供新脱敏诊断，不执行正式创建或反复重试。PR #259 保持 Draft。

> **2026-11-28 · E-166 诊断复验关闭**：维护者 2026-11-28 Windows 于 096f5962c8126646773062ad8f0faf33c746bf7e 实测：演练前角色只读状态退出 0、rolesPrepared=false；Docker 85/85（角色事务 10/10）、Prisma 8 全新专项 29/29，合计 114/114；环境及 LF、中文 386 文件、Markdown 99 份、Vite+ 521 格式文件/360 受检文件零警告、Lint/类型错误及 git diff --check 全通过，增量退出 0。真实演练进入有效对象权限查询后返回 SQLSTATE=42809，并明确报告事务已确认回滚，退出 1；演练后独立只读状态退出 0，rolesPrepared=false、admissionPassed=false、databaseWritten=false、publicConnectRetained=true，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436 不变。维护者随后推送 195194ec103c846b995f3e0a1e8692ec31b3d870，两文件差异核对仅为格式化。E-166 的脱敏分阶段诊断及失败回滚确认已获真实证据，诊断缺陷关闭，但 B2 演练仍未通过。

### E-167 · 混合关系目录权限函数依赖布尔求值顺序（PR #259，待 PostgreSQL 实机复验）

- **实际现象及代码缺陷**：SQLSTATE 42809 是 wrong_object_type。当前有效对象权限 SQL 从含表、索引等多种 relkind 的 pg_class 查询混合关系目录，却依赖 AND/OR 中 relkind 过滤保护类型专用权限函数。依据 PostgreSQL 19 [表达式求值规则](https://www.postgresql.org/docs/19/sql-expressions.html) 与 [访问权限查询函数](https://www.postgresql.org/docs/19/functions-info.html)，优化器可调整布尔表达式求值顺序；官方源码 acl.c 的 has_sequence_privilege_id_id 对非序列 OID 抛出 ERRCODE_WRONG_OBJECT_TYPE。已确认存在该查询缺陷，与实测阶段及错误码一致，但尚无数据库原始错误正文或执行计划来确认具体先执行了哪个函数。最小修复在 effectiveSql 与 effectiveColumnsSql 的表/列、序列及列 SELECT 三处使用 CASE WHEN relkind ... THEN 对应权限函数 ELSE false END，确保仅对适用对象调用函数。保持原关系类型、Schema、权限集合、八条角色准备 SQL、十项直接 ACL、五项列权限及所有精确证据断言不变；不吞掉 42809，不增加授权，不改角色属性、业务数据、Compose、PUBLIC 或服务绑定。
- **复验边界**：协作环境 Node.js 22.16.0 对包含相同修复的已有本地副本执行两文件 node --check 及真实 node:test，11/11 通过；新增用例检查实际传入查询函数的三个 CASE 保护结构，既有参数化负例新增 noSequencePrivileges=false，仍拒绝并确认回滚。将新增测试与未修复查询组合执行，定向旧 SQL 回归按预期 ERR_ASSERTION、退出 1；修复后退出 0。两处 SQL 替换及新增测试块 FNV-1a 分别为 a562a4a6、4a8f5f71、2b7bcccf，与远端新增块逐字节校验摘要一致；本地副本未包含此前全部排版调整，不声称最新远端整体 Blob 已在 Node 实测。远端修复核心提交 324881c3cb36eefdb35345551fb169dc224a872f、测试提交 e28f9fcdaeeac7e7dd053e8a3ef22db6b0cdf8fd，两个文件回读一致。协作环境没有 PostgreSQL/Docker，网络也无法安装依赖，未执行实际 PG 查询；新增离线测试只验证 SQL 结构和模拟负例，不代替真实执行计划或权限语义。
- **防复发**：对 pg_class 等混合目录中的类型专用函数，必须显式 CASE 或使用具有求值边界的关系集合，不能用 AND 的书写顺序假设短路。权限查询负例应保持原范围和拒绝条件；须在真实 PostgreSQL 上执行原生查询。先同步代码并单独运行 docker:db:role:bootstrap:status，确认退出 0、rolesPrepared=false；再运行 test:docker（预计 86 项）、test:prisma8:fresh（29 项）、env/messages/docs、Vite+ 零警告、git diff --check。仅在质量检查及只读状态通过后，独立执行 docker:db:role:bootstrap --confirm-rehearse-docker-roles，确认真实混合目录查询和完整角色演练通过；无论结果如何，再独立运行 docker:db:role:bootstrap:status，确认角色仍不存在。失败保留现场，提供固定脱敏诊断；不执行正式创建，不自动重试、清理或调整权限。PR #259 保持 Draft。

> **2026-11-28 · E-167 真实复验关闭**：维护者 2026-11-28 Windows 于 HEAD b67c230a140d79664620962805fecffd2e18c1be 实测：演练前独立角色状态核查退出 0、rolesPrepared=false；Docker 九套件 86/86（角色事务 11/11）、Prisma 8 全新专项 29/29，合计 115/115；环境及 LF、中文文案 386 文件、Markdown 99 份、Vite+ 521 格式文件及 360 受检文件零警告、Lint 和类型错误、git diff --check 均通过，退出 0，工作区干净。随后真实 PostgreSQL 19.0 回滚演练返回 DOCKER_DB_ROLE_BOOTSTRAP_REHEARSED、catalogStatementsExecuted=true、rolledBack=true、committed=false、rolesPrepared=false、directoryReviewPassed=true、postVerificationPassed=true、admissionPassed=false、databaseWritten=false、businessDataWritten=false、serviceSwitched=false、publicConnectRetained=true，退出 0；演练后独立状态核查返回 DOCKER_DB_ROLE_BOOTSTRAP_STATUS_READY、rolesPrepared=false，退出 0。存储指纹始终为 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436。E-167 对象类型保护修复通过真实完整演练，关闭；无需再次改动已验收 SQL。 原始失败时具体先被求值的函数未从数据库错误正文或执行计划单独取证；关闭依据为修复后的真实完整演练，不把离线 SQL 结构测试当作真实数据库测试。正式持久化提交尚未执行。

### E-168 · 例程配置数组与角色报告形状不一致（PR #262，局部修复待真实复验）

- **源码审查现象**：基线 321646adcf73fd311929b6e7797fcc68deabf8e9 的例程目录 SQL 使用 jsonb_build_array(..., p.proconfig)，但统一 evidence 校验只接受 null、字符串、布尔值，故合法配置数组会被拒绝；其固定锁角色测试访问 report.roles，但输出未返回该字段，且角色属性未拒绝已有锁角色 LOGIN=true。另仅匹配 search_path=pg_catalog, public 未显式排除临时 Schema 的隐式优先搜索，不能标为安全例程。以上为源码与现有测试夹具对照确认，未执行旧版完整测试或真实数据库复现。
- **修复及防复发**：仅例程配置槽允许 null/有界字符串数组；固定运行及可选锁角色的七个高权限/登录/继承布尔值必须均为 false，输出固定名称和属性，不回显 OID。将安全计数改为精确配置匹配计数：pg_temp 显式置末尾、row_security=on 两项匹配，始终 definerSafetyVerified=false；还须验证 Schema 可写主体、函数体、所有者和 PUBLIC EXECUTE。不因目录形状修复而开放权限。依据 [PostgreSQL SECURITY DEFINER](https://www.postgresql.org/docs/current/sql-createfunction.html)。
- **复验**：修复后的远端对象评审模块/测试 Git Blob 71e1e6d2c7ce3edbb73d605057752fe3f8e4016b / 87502ea5630446595be0a7e34db7f87c91b43973 与本地完全一致；Node.js 22.16.0 语法检查退出 0、独立目录夹具 7/7 通过（外围连接依赖替身未调用）。真实 PostgreSQL 查询与完整质量链未执行，保留真实复验门禁。

### E-169 · 候选 Blob 创建与实际分支提交、测试证据混淆（PR #262）

- **现象**：上一轮协作中途报告新增锁例程测试 5/5，但当轮未取得实际 Node 运行记录，且仅创建两个 Git Blob、未生成提交或更新 Draft 分支。上一轮最终回复已纠正，未计入正式验收；这是协作交付记录问题，不是 PostgreSQL 实测故障。
- **复验与防复发**：本轮取回原 Blob，使用 Node.js 22.16.0 执行实际语法检查及独立 `node --test`，五项通过；按 E-142 预防规则补齐字符串排序比较器后再次运行五项通过。模块 SHA 8da25f8e87df69061c12a0d9e697908d857997b2，最终测试 SHA 8cb34e74c2ad3b8b7dd970a70cd7dfbaaef92be2。必须通过 Git Tree、Commit、非强制 ref 更新与 PR HEAD 回读，才能报告已提交；实际测试必须与最终 Blob 对应，不能将候选 SQL 文本或模拟结果视为真实数据库执行。全仓检查及真实 PostgreSQL 仍待验收。

### E-170 · 局部测试文件中文占位符替换误扫历史 PSL 对照测试（PR #262）

- **现象**：协作容器编写 B4 前置模块/测试时，临时生成脚本对局部目录所有 `.mjs` 用 `@@` 检查未替换占位符；已有真实 PSL 对照测试本来包含 `@@map`，导致转换中途 AssertionError。初次 Node 新专项 4/6，两项错误文案断言仍为占位符。并非 PostgreSQL、正式业务或真实授权故障。
- **修复与防复发**：将替换严格限定为本次新增测试文件及具体占位符，不扫描、替换既有协议标识，不删减错误文案精确断言。核对原三组代码、测试和 PSL 的 Git Blob 均未改变。临时文件生成脚本应使用固定目标路径并在失败时停止后续测试，不能以生成步骤失败后的部分测试结果声称全绿。
- **复验**：修复后新专项 6/6，补强检查及集成测试后的实际 Node 22.16.0 四组专项 23/23、零失败零跳过；最终新增模块/测试 SHA 7f17038c8c7107cd6b5a7a2b9805345afbb9ed99 / 3fb963c721c2bc3b752d4a25d4008ed99d07e597，与远端实际 Blob 一致。未执行全仓质量链或真实 PostgreSQL，B4 安装未验收。

### E-171 · 回滚演练测试文件压缩传输完整性失败

- **现象**：2026-11-28，本地七组 B4 Node 测试 48/48 后，上传新增测试文件时压缩传输解码报 `invalid match`；没有生成错误 Blob，也没有修改远端分支。
- **修复与防复发**：改用原始源码直接传输，核对远端 Blob SHA 与本地已实测文件完全一致（`1a885a31670c27d47fc90f0b5d6282628e287ad1`）。以后任何传输/解码失败必须先停止提交，复核原始字节与 Git Blob，不能用手工推测的内容替代已验证文件。
- **复验边界**：本次为协作交付链异常，不是 PostgreSQL 或业务故障；原 48 项本地回归证据不变，真实数据库与完整质量链仍未验收。

### E-172 · 只读 SQL 断言误把 GRANT OPTION 查询当成授权语句

- **现象**：2026-11-28，新 Keycloak 目录预览专项首次实际 Node 22.16.0 运行 6/7，唯一失败为只读 SQL 形状断言。查询含 `has_database_privilege` 的合法权限参数 `CONNECT WITH GRANT OPTION`，旧正则只查找 `GRANT ` 子串而误判存在写入授权。
- **修复与防复发**：测试按语句起始边界拒绝 ALTER TABLE、GRANT、REVOKE、REASSIGN OWNED 和 DROP OWNED，保留两条固定 WITH 目录查询、权限参数与所有安全断言；不删除权限查询或改写 SQL 以迁就测试。增加真实对象身份尚未审核的报告断言，复验 7/7，零失败零跳过；最终模块和测试 Blob 分别为 `9cd850423014786a6a4a39b63c6fce50c9e57299` / `83a8086204cddf44a9e61862b2b16488f44acabf`，与远端代码提交一致。测试 SQL 读写边界应检查语句命令及完整参数，不把权限名称或字符串常量当作 DDL。静态正则断言不是实际数据库语法或权限执行证明。
- **边界**：此为离线测试匹配缺陷，未在真实 PostgreSQL 执行任何语句；完整质量链、真实对象身份、权限和回滚仍待验收。

### E-173 · SCADA 回滚后原连接关闭失败仍尝试独立复核（PR #262，待组合实测）

- **源码审查现象**：原 runScadaB4RollbackRehearsal 只依据 rolledBack 开启独立连接；即使 client.end() 抛错也继续读取目录及宿主，虽然最终会失败，却违反原连接关闭明确后才允许独立核验的约束。未取得真实 PostgreSQL 故障记录。
- **最小修复**：记录 closed 仅在 end 成功后为 true；独立复核及成功返回均要求 rolledBack && closed，保留原回滚标签、禁止重试及脱敏诊断。新增 Node 回归要求关闭失败时只创建一条连接、仅一次宿主核验、无独立连接及 COMMIT；代码提交 cd4bbc47c5ab452d48fe20b3fc0bb9cda5805174，尚未实际执行该组合 Node 用例。
- **防复发**：独立连接前逐项核验原事务完成标签和原连接关闭证据，失败不得继续尝试或误报独立核验；模拟回归与真实数据库证据分开。全质量链及真实复验仍待集中验收。

### E-174 · 拼接英文首段触发中文异常检查，交互式验收未整体停止（PR #262）

- **维护者实测**：HEAD fc658f8336de1def3169746e151c8139a1c7d7e8，Windows Node 24.18.0、pnpm 12.23.0；冻结安装、依赖/配置/环境/LF 检查通过，ready 在 scripts/docker-db-role-keycloak-plan.mjs 第 183、306 行中文检查失败（2 处，退出码 1）。PowerShell 逐条粘贴在 throw 后仍执行后续 Write-Host，不能将其视为成功证据。Docker 七服务运行、PG 19.0 严格契约（12 表/85 列/36 检查/20 索引/13 外键/119 注释）及正式 Discovery/JWKS 只读检查通过；B3.3 状态 catalogIsolationPersisted=false、publicConnectRetained=true，两库计划按设计拒绝，SCADA 演练因无指纹未执行。
- **最小修复**：仅将两个 DockerKeycloakOwnershipError 的拼接字面量改为单个模板字符串，实际异常文案、固定阶段、脱敏及权限逻辑不变，不改扫描器或测试期望。使用一个完整 PowerShell 脚本块执行阶段，失败抛错后不得继续下一个阶段或打印成功。B3.3 未持久化是独立审批门禁，不放宽、不自动执行。
- **复验边界**：协作容器 Node 22.16.0 使用原检查器 Git Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在七文件最小夹具复现两处失败（退出码 1），替换两行后退出码 0，夹具语法检查退出码 0。对完整远端目标源码应用原异常匹配规则，前两处、后零处，确认仅 183/306 行变化。修复后完整 messages:check、ready、组合 Node 和原生仓储 Vitest 未执行；不宣称已通过。不写数据库，不切换角色或服务，不合并。

> **2026-11-28 · E-174 Windows 复验**：维护者在 HEAD 8e00b77d61b2a9cbe3e10b4f343e92398ae2f0fa 实测中文文案 428 文件、专项 2/2 通过；完整 ready 继续到 Prisma 8 专项 31/33 后退出 1（见 E-175）。本轮 PowerShell 整块在失败后停止，未进入数据库操作。E-174 的中文文案及脚本停止边界已有实测证据，完整质量链仍未通过。

### E-175 · B4 持久化入口新增后原 CLI 拒绝断言未同步（PR #262）

- **维护者实测**：HEAD 8e00b77d61b2a9cbe3e10b4f343e92398ae2f0fa，中文文案 428 文件、专项 2/2、原生契约生成通过（databaseAccessed=false）；test:prisma8:fresh 33 项中 31 通过、2 失败，ready 退出 1。scripts/prisma8-fresh-install.cases.mjs 第 325、339 行对不完整的 SCADA/Keycloak apply 仍要求旧通用诊断 /必须明确指定/u，新专用解析器正确拒绝并返回“B4 持久化或状态命令必须完整明确指定确认参数”。本轮未进入 Docker 与 B3.3 核验，无新增数据库写入证据。
- **最小修复**：仅修改该 CLI 测试文件，保留所有原非法参数拒绝用例；对两条不完整 apply 单独精确断言专用诊断，改正旧测试名称；新增顶层 freshAction 分派回归，覆盖两个独立持久化动作、两种明确安装阶段及双连接探针，逐项删除确认参数/指纹、附加 commit、非法阶段和无效指纹均拒绝。不修改生产解析器、数据库逻辑、门禁及测试脚本配置。
- **实际局部复验**：协作容器 Node.js 22.16.0 从当前仓库提取真实 freshAction 函数及其依赖的固定定义、原两项测试和最终三项测试；完整专用参数模块及五项测试 Git Blob 分别为 762e8ec97e9b3a77cf75242f6c558f25f4e486d1、45be64355f6b56bd30438c9a977a862b55cbf053，与远端一致。原两项真实 Node 复现 0/2、退出 1；修复后的三项片段与五项专用参数测试 8/8、零失败零跳过，退出 0；片段语法检查通过。该验证未运行完整原生契约测试文件或全仓；正式 test:prisma8:fresh 目标 34 项，完整 ready、Vite+、文档和实机仍待验收。最终完整测试候选 Blob a0ce694eec42ac832dd9841a4ac5da543f8d1b29；远端差异仅原两项及新增一项测试范围。增加 CLI 动作时同步审查所有顶层分派及旧拒绝断言，不能仅通过新专用解析器测试就宣称集成通过。保持 Draft，不实际授权或切换服务。

> **2026-11-28 · E-175 Windows 复验关闭**：维护者在 HEAD b67101a482df729ceb68f479178135bc3fb4dd75 实测 Prisma 8 34/34、B4 参数 5/5、Prisma CLI 4/4、中文文案 428 文件，Core Node 构建通过。完整 ready 在格式化门禁失败，随后正常 Hook 格式化提交 5b8ca25c7d76090f4f3e5d3080f4882eaf81d519 已推送；仍有七项 Lint 警告，见 E-176。E-175 两项原 CLI 回归关闭，不代表完整质量链通过。

### E-176 · B4 异构数组推断与夹具未使用绑定触发类型感知 Lint（PR #262）

- **维护者实测**：HEAD b67101a482df729ceb68f479178135bc3fb4dd75 的 ready 到 Vite+ 格式检查时失败，56 文件格式问题；vp check --fix 完成格式化后 402 个受检文件零错误、7 警告：隔离夹具三个故意丢弃的字段未使用、原生例程测试异构数组的 name 字符串化、权限目录检查异构数组的 step 三处字符串化。维护者推送格式化提交 5b8ca25c7d76090f4f3e5d3080f4882eaf81d519；再次运行旧 HEAD 验收脚本在版本门禁停止，未执行数据库阶段。
- **最小修复**：隔离夹具三个故意丢弃字段绑定为下划线开头的局部变量；原生例程九个测试项及安装后五个目录检查项分别由异构数组改为具名对象，明确字符串字段，保留顺序、SQL、参数、预期行、断言和诊断。不关闭规则、不调整权限范围。对三个完整候选文件逐一反向还原后与父提交原文完全相同，核实变更范围。
- **实际复验及防复发**：协作容器 Node.js 22.16.0 实际执行完整原生例程测试 5/5、零失败零跳过；测试、原生例程及文本事务端口本地 Git Blob 分别为 02cc205944b68213ec935c19d12df0e6beef6b07、3f0f00be7394ba6f1ad3c4fc9a1285eef78098b0、a85164e465f0a1fed66ea2494c42034b4744c638，与远端候选一致。容器无法解析 GitHub 域名，缺少 pnpm/vp，未执行完整隔离/目录测试或 Vite+。异构 JS 用例优先具名对象，故意丢弃的解构字段遵循 Lint 命名；格式化提交后验收固定实际远端 SHA，不能复用旧 SHA，也不删除版本门禁。维护者自动修复提交含排版及部分测试字符串判断改写，未完成全文件语义等价证明。全仓质量及 B3.3/B4 实机仍待验收，不实际授权、切换身份或合并。

> **2026-11-28 · E-176 Windows 复验关闭**：维护者在 HEAD c1b48b6ee80d109ab18945e0edb66db9736aa110 实测三组 B4 专项 26/26，Vite+ 564 格式文件、402 个受检文件零警告、Lint 或类型错误；完整 ready 继续通过中文、Prisma 8、Core 构建及双端与服务端类型检查，单测 962/969 后退出 1（见 E-177）。E-176 已关闭，完整质量链仍未通过。

### E-177 · B4 身份行锁替换遗漏既有会话 Guard 模拟查询（PR #262，E-047 同类复发）

- **维护者实测**：HEAD c1b48b6ee80d109ab18945e0edb66db9736aa110，B4 定向 26/26、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Prisma 8 34/34、CLI 4/4、Core 构建、双端/共享包/服务端类型检查通过。完整 ready 在全量单测 81/82 文件、962/969 用例处退出 1。七项失败集中于 apps/server/src/auth/scada-identity.spec.ts，依赖会话签发的测试报告脱敏 ServiceUnavailableException，未知租户测试期望 ForbiddenException。后续 Docker 专项、HTTP E2E、B3.3 与 B4 真实数据库阶段未执行。
- **根因和最小修复**：正式 Prisma8SessionOperations 已使用 lockB4Identity 的固定参数化 SELECT status FROM public.scada_lock_identity 例程；旧 makeSessionService 模拟仅识别 FROM public.scada_identities，触发未预期查询错误并由正式事务端口脱敏。仅修改该测试夹具，精确匹配新例程 SQL 及两项类型转换，原租户、主体、状态联合筛选不变；原拒绝用例追加未知主体与零会话写入断言。不修改生产仓储、SQL、异常语义、权限或其他测试。检查现有 auth spec 与 server test 共 15 个文件，未发现另一处同样的直接身份表查询匹配；正式 E2E 尚未实际执行。
- **实际局部验证**：协作容器 Node.js 22.16.0 使用真实签发逻辑、nativePort、模拟 query/execute 源码片段（FNV-1a 分别为 99b34979、6db4b27a、57e780fe、db75177d，与远端提取逐字校验一致），完整原生例程和文本事务端口本地 Blob 3f0f00be7394ba6f1ad3c4fc9a1285eef78098b0、a85164e465f0a1fed66ea2494c42034b4744c638 与远端一致；NestJS 异常采用最小替身，另组装模拟事务与 Node 测试。旧条件 1/5（退出 1），修复后 5/5（退出 0），覆盖签发仅保存摘要、跨租户/未知/非法/禁用主体拒绝且零写入。不是原完整 Vitest 文件实测。候选测试 Blob 88e4045442f5b83bc9ae23c870b297977df55399，经反向还原仅目标三处变更。完整身份 14 项、全量 969 项及后续 ready 仍待维护者复验。
- **防复发**：SQL 表访问替换为固定例程时，同步检索所有模拟查询路由、HTTP 装配及旧字符串断言；保留原拒绝和不写入断言。不能将新版专项通过替代所有复用旧夹具的全量测试；不得把 Mock 失败当作真实 PostgreSQL 或权限失效证据。保持 Draft，不实际授权或合并。

> **2026-11-28 · E-177 Windows 复验关闭**：维护者在 HEAD ac056982cf5a3d4221a25fdea8997bcd00086aa9 实测身份四组 49/49（其中原失败文件 14/14）、Vite+ 564 格式/402 受检零警告错误，完整单测 82/82 文件、969/969 用例通过。ready 继续至 Docker 专项 221/222 后退出 1，见 E-178。E-177 关闭；未执行后续真实数据库阶段。

### E-178 · 双库报告脱敏断言误匹配合法对象审阅标志（PR #262，E-172 同类）

- **维护者实测**：HEAD ac056982cf5a3d4221a25fdea8997bcd00086aa9，身份专项 49/49、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Prisma 8 34/34、CLI 4/4、Core 构建与双端/共享包/服务端类型检查、全量单测 82/82 文件及 969/969 用例通过；报警 5/5、SSE 客户端 8/8、故障代理 5/5、OIDC 代理 10/10、Lab 准备 6/6、身份预绑定 14/14 通过。Docker 专项 221/222，唯一失败为 scripts/docker-db-role-keycloak-plan.cases.mjs 第 928 行双库投影脱敏断言，ready 退出 1；其后 Docker DB、HTTP E2E、文档、构建与 B3.3/B4 实际数据库阶段未执行。
- **根因和最小修复**：原 doesNotMatch 对 JSON 整体查找 objectId 子串，合法安全状态键 objectIdentityReviewed 也被命中。报告实际返回该标志 false。只修改该断言，将 objectId 限定为完整单词边界，保持 kc_fixture、databasechangelog、ALTER TABLE 检查，增加 objectIdentityReviewed 必须为 false 的独立断言。保留双库独立查询、依赖数量、指纹、其他未准入标志、原 SQL 检查及所有负向用例，不修改生产报告、权限、数据库或审批门禁。
- **实际局部复验**：协作容器 Node.js 22.16.0 使用维护者日志中完整真实 JSON 与 node:assert/strict、node:test 复现原断言 0/1（退出 1）；修复后 7/7（退出 0）：原报告接受，注入嵌套 objectId 键、独立 objectId 文本、夹具名、内部表名、ALTER TABLE 语句，以及将审阅标志改为 true 的六个反例均拒绝。GitHub 目标文件反向还原与原文完全一致；这是实际报告样本的断言级复验，不是完整 Keycloak 专项或真实数据库实测。协作容器无法解析 GitHub 域名，缺少 pnpm/vp；完整 Docker 目标 222/222、Windows Vite+ 与 ready 仍待执行。
- **防复发**：脱敏断言必须区分完整敏感标识与合法报告状态字段；对禁止泄漏的实际键、文本与 SQL 分别保留负向验证，不删除安全标志或通过改生产报告绕过测试。不得将模拟目录成功视为实际权限或 Schema 演进验收。保持 Draft，未实际隔离、授权、切换服务或合并。

> **2026-11-28 · E-178 Windows 复验关闭**：维护者在 HEAD df3737688f49c6ad9102b6d6c13df29dc7eb6c61 两次实际通过 Docker 专项 222/222（零失败零跳过），Vite+ 564 个格式文件、402 个受检文件零警告错误，全量单测 82/82 文件、969/969 用例，HTTP E2E 7/7 文件、71/71 用例，Markdown 100 份及 React/Vue/NestJS 构建。完整 ready 通过：维护者的整块脚本继续完成 git diff --check、B3.3 状态与计划并打印结束标志，工作区无变更。React 构建存在 591.62 kB 分块体积提示，不等于 Lint 警告，不阻塞本轮构建。E-178 关闭。真实只读隔离计划通过不代表实际隔离，消费者审阅、真实回滚演练及独立持久化仍待执行。

### E-179 · Keycloak 对所有目录对象复用表名正则，误拒绝真实普通索引名称（PR #262）

- **维护者实测**：HEAD 29225762d5b2da872a6d354d1a8ecb58d184aa2e 的 SCADA B4 只读计划通过，Keycloak 逐对象候选失败。随后在 d02c834fc37426942a59773497da19af662fd5d8 实际通过文档检查 100 份及 B3.3 已持久化状态复验；在同一 PG19 集群、固定 Keycloak 库及管理角色的 REPEATABLE READ READ ONLY 事务复用原 inventorySql，六类共 687 个对象（101 表、252 索引、101 行类型、101 数组类型、66 TOAST、66 TOAST 索引）。仅普通索引 bad_name=4，其中 ascii_case_only=3；所有 bad_kind、bad_oid、bad_parent、bad_owner、bad_clean 均为 0。第四个具体名称未取得，不猜测字符；诊断 ROLLBACK 成功，未写入数据。
- **根因与修复**：normalizeInventory 将用于拼接普通表 SQL 的小写标识符白名单套用至只作为目录证据的普通索引名称。核对 buildKeycloakOwnershipPlan 和 tableLockSql 均只从 kind=table 生成 SQL；仅 kind=index 改用非空、无 NUL、UTF-8 可无损往返及最多 63 字节校验，原名不归一化、不截断，不插入 SQL、不输出至公开报告。其余五类名称白名单、101 表、完整对象图、OID、所有者、clean、ACL、计划 SHA-256 输入/算法、前后投影及所有独立批准和准入条件不变。不是扩大可执行 SQL 或可授权对象范围。
- **实际局部回归**：协作容器 Node.js 22.16.0 使用与候选源码一致的常量前缀/纯计划和投影函数片段（UTF-16 FNV-1a 分别 0c3027a5/aba47955）及真实测试文件夹具和四项测试片段（a1ce9aa3）；逆向还原原两源码片段核对 ef1705cb/fca363e7。修复前 2/4、退出 1，修复后 4/4、零失败零跳过、退出 0，局部两个文件 node --check 退出 0。新三项覆盖合成大小写、标点、注入样式目录名称及多字节长度边界、无损原名、指纹和投影、公开报告脱敏、非法名称与其他种类/所有者/clean/父依赖漂移拒绝。合成名称不是实际四个索引名。完整候选模块/测试 Blob 分别为 9ec1af5eef6c1bbcc42f1b56987bccf35bb4212e / 68d1bafa1f3e3894684f3f61cf8d849af7f56ecd；实际执行仅为已校验源码片段，不是全文件或真实 PostgreSQL。协作容器无法解析 GitHub 域名、无 pnpm/vp，完整 Keycloak/Docker 专项、中文、Vite+、文档及真实双库计划尚未复验。
- **防复发**：目录证据与可拼接 SQL 标识符必须区分；目录名原值保留在完整指纹和投影，不做通用大小写归一化。以真实第三方目录聚合诊断定位失败维度，再用正反例保护所有安全条件。不要把名称误拒绝当作权限错误，也不要以通过模拟用例代替实际对象身份审阅。B4 尚未安装，待 Windows 复验关闭 E-179；不执行 DDL、ACL、服务切换或合并。

> **2026-11-28 · E-179 Windows 真实复验关闭**：维护者在 d9f05cb411377eec639e24f467333b88035128f2 实测 Keycloak 28/28、Docker 225/225（零失败零跳过）、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份及 Git 差异通过。真实 SCADA 计划 S=aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0 不变，Keycloak 计划 K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb 首次生成，101 普通表、252 普通索引、66 TOAST、66 TOAST 索引、101 行类型、101 数组类型（687 对象），101 条表候选；B3.3 原隔离指纹 0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37 及严格契约、OIDC 只读和 Docker 七服务前后复验均通过。实际计划通过，不代表对象身份人工审阅或真实所有权转移。E-179 关闭。第四个索引具体名称仍待本机对象审阅，不执行 B4 安装。

### E-180 · E-179 新增测试的多参数调用未符合 Vite+ 格式（PR #262，已关闭）

- **维护者实测**：HEAD 1fd5231ca40ca28c8a1c7323eeea79a0a830c4ad 的 Keycloak 28/28、Docker 225/225 均通过，但 vp check 报 scripts/docker-db-role-keycloak-plan.cases.mjs 一处格式问题，整块脚本按设计停止。
- **修复与复验**：维护者运行 vp check --fix 并提交 d9f05cb411377eec639e24f467333b88035128f2；远端逐字比较确认唯一变更为新增 Object.assign 调用的参数换行、缩进及尾逗号（+4/-1），调用参数、断言及生产代码不变。固定新 HEAD 重新执行整块脚本，28/28、225/225、Vite+、中文、文档、Git 差异及实际双库计划和后置核验全部通过，E-180 关闭。
- **防复发**：生成测试代码应遵循仓库格式工具，无法运行 vp 时明确标记待格式复验，不能以 node --check 或逻辑测试代替格式门禁；自动格式化后核对实际差异、更新固定 SHA 并重新执行验收。既有完整 ready 仍绑定原验收版本，本次未重复完整 ready。

### E-181 · SCADA B4 安装后角色证据拒绝缺少字段级诊断（PR #262，E-166 同类复发）

- **维护者实测**：HEAD af5d57732284df753a9e62d6fd81cd67fc51c03b 的文档 100 份、Git 差异、Docker 七服务、严格原生契约、OIDC 只读、B3.3 持久化状态及原 I/S/K 计划通过；维护者输入 REHEARSE 后真实 SCADA 演练在安装后组合目录核验阶段报“B4 安装后专用角色属性及依赖不一致；目录事务已收到回滚标签”，退出非零。未取得 SC 指纹，未进入运行角色合成夹具探针，外部独立后置脚本未执行。实际哪一个角色及字段漂移未知，不能据此修改角色、ACL 或权限预期。
- **最小诊断修复**：scripts/docker-db-role-b4-permission-review.mjs 保留全部 SQL、期望矩阵、exactRows 精确比较、查询顺序、指纹算法、事务及审批边界；仅首组精确匹配失败时追加固定预期角色与失败预期字段名，缺失/重复、额外字段、未知/非法行和非数组结果仅报告固定中文类别。不输出实际角色名、目录值、未知字段名、原始异常或凭据，不改变其他四组失败文案。既有逐属性负例同步检查精确新提示，新增组合脱敏与非法结构回归。数据库目录拒绝的真实根因仍未知。
- **局部实测**：协作容器 Node.js 22.16.0 执行两局部文件 node --check 及五项 node:test，5/5、零失败零跳过；覆盖正常/逆序、全部 17 个属性逐项漂移、多角色混合异常、非数组/无效行、其他目录组原文案。原 exactRows/keyOf、新诊断函数及拒绝分支 FNV-1a 分别 766b1975、ca3f5ad8、dc68c0a7，与远端候选片段逐字校验一致；仅模拟片段，并非完整模块或真实 PostgreSQL。候选完整 Blob 53bb0dfc4f064334929a3a34565df57db9e04fb0 / 555eb57914c334810cee27dc92616e2e5c9d4808；Vite+、中文、文档、权限专项及全 Docker 专项未在协作容器运行。
- **防复发及恢复**：先独立只读确认 B3.3 原状态及原 I/S/K（包含三专用角色未持久化的原计划前置）、严格契约与 OIDC；失败保留现场，不删除角色或改 ACL。同步诊断修复并通过定向/全 Docker、Vite+、中文、文档及 Git 差异后，维护者重新明确批准一次回滚诊断演练，不自动重试；若仍失败提供新固定字段诊断并独立只读复核，不持久化、不执行 Keycloak 演练。E-181 诊断待实机确认，B4.2 未通过。

> **2026-11-28 · E-181 Windows 实机诊断复验关闭**：维护者在 1dcb9234e33234983eb4ccc55b9977c4921beee8 实测权限目录 10/10、Docker 226/226（零失败零跳过）、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份及 Git 差异通过。第二次真实 SCADA 回滚演练准确报告四个固定角色的 clusterFunctionExecute 差异并收到目录回滚标签；finally 独立复核原 I/S/K、严格契约、OIDC 只读和 Docker 七服务均通过。E-181 诊断缺陷关闭，不代表 B4.2 通过。

### E-182 · SCADA B4 集群控制函数有效权限与固定安装候选不一致（PR #262，待实际 ACL 溯源）

- **维护者实测**：1dcb9234e33234983eb4ccc55b9977c4921beee8 的第二次真实 B4 回滚演练只报告 adui_scada_keycloak_runtime、adui_scada_lock_owner、adui_scada_project_create_owner、adui_scada_oidc_cleanup_owner 四个角色的 clusterFunctionExecute 字段不一致；运行角色及其他属性没有报告差异。事务收到回滚标签，未进入 36/15 业务探针、未生成 SC。finally 独立 B3.3、两库原始计划、严格契约、OIDC 只读及七服务通过。
- **已核实代码事实与待证根因**：B2 固定候选仅显式授予 adui_scada_runtime 对 pg_catalog.pg_control_system() 的 EXECUTE；B4 92 条目录候选没有撤销该函数的 PUBLIC EXECUTE，但角色矩阵要求五角色中仅 SCADA 运行角色具有有效执行权限。PostgreSQL 19 [权限文档](https://www.postgresql.org/docs/19/ddl-priv.html) 与 [访问权限查询及控制数据函数](https://www.postgresql.org/docs/19/functions-info.html) 说明有效权限及函数公共授权语义；当前实测强烈指向 PUBLIC，但尚未直接读取此集群此库此函数的 ACL 来源，不能将通用默认权限等同于本机实测。
- **下一步与防复发**：仅在已确认的固定 SCADA 库、管理身份及 REPEATABLE READ READ ONLY 事务中核对该函数所有者、实际 ACL 的固定类别、PUBLIC/两个运行角色的有效 EXECUTE、授权选项及未知授权数量。不输出实际未知角色名称、ACL 原文、业务数据或凭据。若确认公共授权来源，再审阅该库监控/备份/维护及其他调用方，按原最小权限意图评估增加唯一固定的本库函数 PUBLIC EXECUTE 撤销候选；保持原 SCADA 显式授权、所有其他权限矩阵与失败关闭规则，不扩大至其他数据库或函数。若新增语句则旧 S 及 92 条验收预期失效，必须同步计划、定向和集成测试、文档、新指纹和独立批准，不能手工改 ACL 或复用旧批准。当前只记录证据，未修改代码、SQL 或数据库，不再执行旧演练，不持久化、不切换服务、不合并。E-182 未关闭。

> **2026-11-28 · E-182 实机根因确认与候选修复**：维护者在 daa1eb9bc0b237663fc4523fd7480e481d1f7517 实测 Markdown 100 份、Git 差异及固定集群 SCADA 库 REPEATABLE READ READ ONLY 查询通过。pg_control_system() 的所有者为 adui_scada、显式 ACL 非空，OWNER/PUBLIC/SCADA_RUNTIME 各一条所有者 EXECUTE 授权，均无显式 grant option；PUBLIC、SCADA 和 Keycloak 运行角色有效 EXECUTE 均为 true，SCADA 无 grant option，残留专用所有者为 0，ROLLBACK 成功。确证 PUBLIC 是四个角色有效执行权差异的来源。
>
> 修复仅在同库原固定事务的角色创建和未授权核验之后、业务授权之前加入一条 REVOKE EXECUTE ON FUNCTION pg_catalog.pg_control_system() FROM PUBLIC RESTRICT。前置用同一固定目录表达式核验精确三条显式 ACL（OWNER/PUBLIC/SCADA_RUNTIME），安装后核验精确两条（OWNER/SCADA_RUNTIME），均限定原管理所有者、授权来源、EXECUTE、无显式 grant option、无缺失重复或额外授权，保留五角色有效权限及其余矩阵。前置新字段参与前置指纹，计划版本 3、93 条目录语句，旧 S 无效，回滚后独立前置重新验证原三条 ACL；已安装态使用同一安装后门禁。不得手工执行撤销，不扩大至其他库或函数。真实消费者审阅及独立新计划演练批准仍由维护者完成。
>
> 实际协作容器 Node.js 22.16.0：远端候选 SQL helper 和固定计划函数片段与本地字符长度/FNV-1a 771/322f0589、3109/83c59dfa 一致；局部语法检查及 4/4 Node 测试通过，使用模拟候选依赖验证两阶段查询形状、仅增加一条 REVOKE、计划版本和指纹变化及候选漂移拒绝。该测试未执行真实 SQL 或完整文件套件，缺 pnpm/vp/PostgreSQL/Docker。七个代码/测试文件的完整 Windows 定向、Docker 226 项、Vite+、中文、文档、真实新计划及回滚演练待验收。E-182 尚未关闭，不执行正式持久化、服务切换或合并。

> **2026-11-28 · E-182 Windows 真实复验关闭**：维护者在 273d34b4715a4272b9c842e4917ca2d2966e9683 实测四组完整定向 37/37（8/10/12/7）、Docker 226/226（零失败零跳过）、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份及 Git 差异均通过。新 S=cbfc3852bc860a6e576c933b5247e028d5b8056d408b42bc426cc038324f3314，维护者明确输入 REHEARSE；真实 93 条目录语句及安装后组合目录、36 正向/15 拒绝业务探针全部通过，SC=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360，夹具及目录事务均回滚，无持久化、业务数据写入、服务切换或正式准入。外部独立复验 I/S/K、原始控制函数 ACL、三个专用角色无残留、严格契约、OIDC 只读及七服务全部通过，工作区干净。E-182 与 B4.2 回滚验收关闭，原版本 2 的 S 禁用。下一步 B4.3 Keycloak 所有权回滚需实际对象身份及镜像审阅和独立维护窗口确认；不执行双库持久化、LOGIN 或合并。

### E-183 · 工程查询未在事务内复核活动身份及锁定授权（源码审查，待 Windows 与真实数据库验收）

- 现象：B4.5b-1 审查确认旧原生列表仅检查授权行，四项锁内读取只锁工程后直接查询授权；如果上层可信主体已过期且原授权仍保留，仓储自身没有检查禁用身份。协作容器的去除新增身份复核对照片段在最小模拟下可返回修订号。未观察到真实 HTTP 越权或生产数据泄漏。
- 最小修复：列表同语句连接活动身份的租户和主体联合键；四项锁内读取复用已有 B4 身份与授权锁例程，锁顺序与版本追加一致；活动身份缺失、重复或非 active 拒绝，保留完整授权策略、快照及分页检查。仅使用已审阅列 ACL 和例程，不增加权限、不切换 Provider。
- 验证与防复发：仓储定向测试由 9 项增至 11 项，核对真实适配生成的固定例程调用、联合参数、读取顺序、活动身份拒绝且不查询授权/正文。协作容器真实 Node 7/7 片段模拟、转译语法诊断零项（校验值与候选一致，详见 VALIDATION）；完整 Windows Vitest、Vite+、真实低权限仓储及双会话撤权仍未执行。不得将可信主体的语法有效或外层 Guard 通过视为事务内活动身份仍有效；列表过滤与锁内授权复核分别验证。不以模拟结果关闭 B4.5b-1 或 B4.5b-2。

> **2026-11-28 · E-183 Windows 代码回归关闭**：维护者在 7577793bf9e9242887e6e6afea0c3042fd4633a6 实测查询 11/11、版本 12/12、授权 6/6，合计 29/29；全量 82 文件 971/971，Vite+ 566 格式/404 受检零警告错误，中文 430、文档 100、Core 构建及离线原生契约通过，原 NestJS/Keycloak 停止、工作区干净。实际低权限 PostgreSQL 仓储及双会话撤权仍未执行，不关闭 B4.5b-1 或 B4.5b-2。

### E-184 · 恢复宿主预检候选两处语法转义错误（协作环境修复并局部复验）

- 实际现象：本地 Node 22.16.0 首次 node --check 在模块中因文件生成替换残留字面换行转义失败；第二次在测试 Unicode 正则中未转义模板大括号失败。两次均停止后续测试，不是 Docker 或 PostgreSQL 故障。
- 修复及防复发：改为真实换行；模板固定字符串断言采用 includes，保持禁止读取完整配置及环境字段的原要求。逐文件语法检查后才运行测试；不以生成候选或语法检查代替真实 Node 测试。
- 实际局部复验：两文件 node --check 和 Node 测试 7/7 通过、零失败零跳过，最终 Blob 分别为 865e48506534e80f9ba8d0faf395b28beba0303b、8dbe3e2c3bdb667329d7f6feede4a47b9ef8dc87；Windows Vite+、中文、文档和真实 Docker 目录尚未验证。无数据库连接、DML、DDL、启停或权限改变。

### E-185 · 恢复容器宿主预检使用未核实的令牌、容器标签及卷命名（PR #262，已修正候选）

- **现象与证据**：上一轮新增的宿主预检 CLI 使用固定格式的恢复 Token 与 Container ID，并据 Token 推导容器名、数据卷名，同时要求 `adui.purpose=b4-backup-restore`。维护者 2026-11-30 Windows 日志在 Vite+ 阶段因格式问题停止，真实宿主预检没有执行。回查此前用户终端记录，未找到该恢复容器的真实 `docker create/run/inspect/volume inspect` 输出；这些令牌、完整 ID、标签及卷名来自此前助手计划文本，不是实机事实。不能声称恢复容器已创建、已停止或已经核验。
- **根因**：将助手生成的计划参数误当作用户实测资源身份；把未经证实的名称和标签写成硬性数据库安全边界。原脚本即使通过模拟测试，也不能证明真实目标存在或符合预期。
- **最小修复**：删除 Token、派生容器名/卷名及未经核实的自定义标签要求；只接受维护者从实际本机 Docker 输出提供的完整 64 位 Container ID。由实际原 PostgreSQL 容器的唯一 `/var/lib/postgresql` 命名卷挂载读取原卷名，再从目标恢复容器实际挂载读取恢复卷名；检查恢复卷本地驱动、独立挂载点，并用 `docker ps -a --no-trunc --filter volume=...` 确认只被目标容器引用。仍核对固定 Compose 原服务、目标停止状态、镜像 ID、无网络/端口及两次目录一致性。仅是宿主元数据核验，不连接数据库、不证明恢复内容。
- **防复发**：Docker Container ID、镜像 ID、标签、卷名和网络均须来自用户实际输出或本机受控 inspect；助手提出的计划值不得写成实测常量。缺少资源身份时停止并请求真实只读目录输出，不自动创建、启动、删除、重命名或替换容器/卷。
- **验证边界**：维护者本轮日志确认真实宿主预检命令未执行；恢复资源仍未取得完整 Docker 实测身份。新候选必须先通过 Node/Vite+、中文和文档门禁，再由维护者提供真实完整 ID 执行只读元数据核验。禁止把 Docker 元数据核验表述为 PostgreSQL 目录、ACL、数据恢复或 B4.5b 授权验收。

### E-186 · node:test 顶层测试 Promise 未显式处理触发 no-floating-promises（PR #262，已修正候选）

- **维护者实测**：在 0d6a3ff0b9e30985359787c8a821d3cba7344b32 执行 `test:docker` **246/246**、恢复宿主定向测试 **7/7**。首次 `vp check` 只报告两个新脚本的格式问题；随后 `vp check --fix` 完成格式化，但报告恢复宿主测试文件 7 条 `typescript(no-floating-promises)` 警告，分别来自七个顶层 `node:test` 调用。维护者随后提交 e9e2093a，日志没有修复后的普通 `vp check` 结果。
- **根因与最小修复**：仓库同类 Node 测试文件使用 `void test(...)` 显式标记由 Node 测试运行器接管的 Promise。新文件遗漏 `void`，不代表测试体内有未等待的异步 I/O。仅给七个顶层调用增加 `void`，保留所有测试内容和断言，不禁用规则、不改变测试执行顺序。
- **防复发**：新增 `node:test` 顶层用例先复用同目录既有 `void test` 写法；提交前执行 Node 测试和不带 `--fix` 的 `vp check`，必须零警告、零错误。
- **验证边界**：本条修复后的完整 Node、Vite+、中文文案、文档及真实 Docker 预检仍待 Windows 在最新 HEAD 实测。此前 246/246 及 7/7 仅是修复前候选的真实 Node 结果，不能移作修复后证据。

### E-187 · Docker inspect 读取失败被误报为 JSON 格式错误（PR #262，候选修正）

- **源码审查现象**：宿主预检的 `inspect()` 将子进程读取失败和 `JSON.parse` 格式错误放在同一 `try/catch`，目标容器不存在或 Docker inspect 非零退出时也会报告为“目录解析失败”。该问题来自控制流审查；此前 Windows 尚未执行真实宿主预检，没有实机错误日志。
- **最小修复**：先调用固定脱敏的 `checked()` 取得输出，再单独执行 `JSON.parse`；读取失败保留“Docker 只读目录读取失败”，只有实际 JSON 格式异常才报告“Docker 只读目录格式无效”。不输出 Docker 原始错误、命令输出、路径或凭据，不改变 Docker 调用范围。
- **防复发与验证**：对外部命令的执行失败与其输出解析失败分别测试，不能用一个宽泛 catch 覆盖不同阶段。新增 Node 用例分别验证空输出和畸形 JSON 的固定诊断；协作容器 Node 22.16.0 对最新候选完整测试 8/8 通过。Windows Vite+、中文、文档及实际 Docker 宿主核验仍待复验。

### E-188 · PowerShell 循环计数器覆盖大小写不同的隔离指纹变量（PR #262，候选修复）

- **维护者实测**：2026-11-30 在 HEAD bc179adcf3a95ae88e976f71c48f09bbd1253d3f 执行独立恢复库只读逻辑对照。启动前宿主与原双库六指纹、两侧空业务表、独立集群、存储标记、五个专用角色及控制函数权限通过；Keycloak 逻辑摘要相同，SCADA 与 Globals 摘要不同。恢复容器已停止，后置宿主指纹通过，但原双库状态命令报“B4 参数缺少独立确认指纹：isolation-fingerprint”，未完成原库后置安全复核。
- **确认根因**：交互式 PowerShell 使用 $I 保存隔离指纹，又在启动就绪轮询中使用 $i 作为计数器；PowerShell 变量名不区分大小写，轮询覆盖了原指纹。此错误不能证明原数据库实际漂移，也不能掩盖两类摘要不一致。
- **修复候选及防复发**：将验收固化为仓库 Node CLI，严格解析全部确认值并使用具名指纹映射、独立 attempt 计数器；真实容器 ID 与六指纹由维护者显式提供。始终保留原始摘要硬门禁、停止恢复实例、宿主复核及原双库状态复核的独立失败证据；增加仅计数的文本差异分类，不将行集合一致视为 SQL 语义等价。不输出 SQL 正文、角色密码或未知目录值，不自动修复授权或重新恢复。
- **实测及限制**：协作容器 Node 22.16.0 对两个完整候选文件执行 node --check 与 node --test，8/8 通过，零失败零跳过；模块 Blob a9a200652ed04dab67a98d058a84786ba2e16b6d、测试 Blob 322dabdafb5cd1accbd876cd0fe82a307d613429 与远端一致。使用模拟宿主及查询响应，Windows Vite+、全量 Docker 专项、文档与实际数据库对照仍待复验。E-188 未关闭，B4.5b-1 未通过；原服务继续停机，不启用 LOGIN、不执行 DML/DDL 或合并。

> **2026-11-30 · E-188 实机复验关闭**：维护者实际执行 183de7810222cb770423aff43d480b59af53eb13 的 Node 逻辑对照命令，返回 B4_RESTORE_LOGICAL_COMPARISON_DIFFERENT、退出码 1、failures=[]、originalCatalogUnchanged=true、restoreStopped=true、hostReverified=true。原双库后置六指纹复核成功，轮询覆盖错误不再发生。退出非零来自仍存在的逻辑目录差异，不是 E-188 复发。SCADA 2594/2594 行，仅一行 comment 替换（首差 1863）；Keycloak 4221/4221 行摘要完全一致；Globals 46/48 行，仅恢复侧额外两行 role（首差 28）。原行分类同时包含普通注释和实际 COMMENT ON 语句，不能仅据 comment 类别断言无害；两条角色语句也不能断言为两个不同角色。须通过固定脱敏对象头与实际角色、控制函数目录证据定位，不直接删角色、调整 ACL 或归一化摘要。E-188 的实机控制流问题关闭，Windows Vite+ 和完整质量链未提供通过日志，B4.5b-1 未关闭。

### E-189 · 恢复集群采用不同初始化超级用户导致系统目录所有权及授权来源漂移（PR #262，根因已确认）

- **维护者实测**：2026-11-30 在 e3b9cfbc86e471e97c85b12f0de37718a2b73064 的定向回归 16/16、Vite+ 572 格式文件/410 受检文件零警告错误、中文 436、Markdown 100 份及 Git 差异均通过。真实 DIFFERENT、退出码 1、failures=[]，原库后置六指纹、独立集群、双侧空基线、恢复停机及宿主复核通过。SCADA 一行 pg_catalog 的 ACL 对象头同名同类型同 Schema、不同所有者，具体对象名输出 OTHER；独立直接目录查询另证实 pg_control_system() 的所有者及 ACL 授权来源不一致。Globals 恢复侧多一条 CREATE ROLE、一条 ALTER ROLE，目录非 pg_ 角色 6/7，唯一新增角色是另一 OID 10 初始化超级用户（实际名称脱敏）。原 adui_scada 是初始化角色，恢复侧同名角色不是；其相关成员记录数 3/0、共享依赖数 0/19、拥有数据库数 5/2。不得把未知名称 OTHER 当成真实角色名，也不得根据共享依赖数量推断初始化角色没有依赖。
- **根因及防复发**：此前独立恢复环境为避免全局备份中的同名 CREATE ROLE 冲突，选择了不同初始化身份；逻辑恢复虽复制两库和五个专用角色，却不能使系统内置对象所有者及授权来源与原集群等价。备份恢复烟测不等同严格权限契约。禁止直接删除额外初始化角色、修改系统目录所有者、重新授权、归一化摘要或放宽验收门禁；保留旧恢复库及旧证据。
- **候选方案**：以原 PostgreSQL 实际镜像、新独立本地卷、无网络且不发布端口、同名 adui_scada 初始化新隔离恢复实例，另行确认后才允许新资源创建及恢复写入。未取得可核实的历史备份实际路径和 SHA-256 清单，不能复用助手计划值；拟从已确认原库另行只读获取新全局及双库逻辑导出，保留历史备份。PostgreSQL 19 的 [initdb](https://www.postgresql.org/docs/19/app-initdb.html) 与 [pg_dumpall](https://www.postgresql.org/docs/19/app-pg-dumpall.html) 说明同名 bootstrap 与重复 CREATE ROLE 的行为。仅当新随机限制键导出的规范比较投影与原实测 Globals 摘要相同，且确认目标初始化角色正确时，才可省略唯一固定 CREATE ROLE "adui_scada";，其他语句逐字保留，真实恢复继续 ON_ERROR_STOP，禁止忽略所有错误；固定比较键不得作为实际恢复限制键。纯准备模块已通过六项模拟回归，尚无实际恢复入口、真实 SQL 或新实例实测。E-189 尚未关闭。

> **2026-11-30 · E-189 准备模块 Windows 质量复验**：维护者先在 67045e07399df152de9ba5e6c1c2f0aa811d953a 实测六项通过，但普通 Vite+ 因新增两个脚本的格式问题停止（E-180 同类复发）；未执行当次中文与文档检查。维护者执行 vp check --fix，412 个受检文件零警告错误，提交并推送 d4321834ccfbd2395331c27e03b8320d517fc3d3。该提交后重新执行完整增量检查：6/6、零失败零跳过，574 文件格式正确、412 文件零警告错误、中文 438、Markdown 100、Git 差异及干净工作区均通过。远端核实仅两个准备模块文件发生变化。格式问题已关闭，E-189 的真实恢复修复仍未验收。后续不再重复旧实例诊断，等待明确的新独立资源及恢复写入授权；不将代码质量通过解释为写入许可。

> **2026-11-30 · E-189 修复编排候选**：维护者明确批准原库只读新导出、新独立容器及卷创建和仅新实例的恢复写入。新增恢复编排，原库和旧恢复实例身份、宿主指纹及三类历史摘要仍为硬门禁；新卷随机生成且不得复用，先取得原实际模板 locale/编码，再按同名 adui_scada 初始化。实际恢复前核对 OID 10、镜像、独占卷、独立集群身份；全局仅省略已存在的唯一角色创建，其他 SQL 和随机限制键保留，两库以完整自定义档案恢复。局部 Node 8/8 编排回归及 2/2 宿主阶段补充测试实测通过；完整仓库宿主测试、Vite+ 和真实 Docker/SQL 尚待 Windows 验收。E-171 同类的宿主测试文件向协作容器压缩传输失败已停止采用该副本，不将局部测试写成完整宿主套件。E-189 尚未关闭。

### E-190 · 新恢复实例初始化目录比较未输出字段差异（PR #262，待实机诊断）

- **维护者实测**：在 45ddcd3a66a25f5aff6059495011f900aec62bf8（格式修复提交）完成 39/39 定向回归、Vite+ 576 个格式文件和 414 个受检文件零警告错误、中文 440、Markdown 100、Git 差异及工作区检查。真实恢复返回 B4_SAME_BOOTSTRAP_RESTORE_FAILED、退出码 1，initialize 阶段“新实例初始数据库目录与原库模板不一致”。sourceArchivesVerified=true，已新建独立容器和卷，targetWriteAttempted=true（包含初始化），restoreStepsCompleted=[]，newRestoreStopped、oldRestoreUnchanged、originalCatalogUnchanged=true。未完成全局角色或双库恢复。首次两文件格式问题已由维护者格式修复并复验（E-180 同类）。
- **确认的问题**：初始化门禁把三座初始库 14 个目录字段整体比较，失败未保留具体字段证据；不是已确认的 locale 或 ACL 根因。不得通过忽略 ACL、排序规则版本或关闭严格比较取得通过。E-189 尚未关闭。
- **候选修复**：新增仓库只读诊断入口，显式绑定实际原库、旧恢复及已创建新目标完整 ID、两个宿主指纹、原双库六指纹和实际 Git HEAD；仅临时启停指定已停止新目标，不创建、删除、恢复或修改权限。固定三库 14 字段差异，ACL 原文及 ICU 规则脱敏，默认展开 ACL 按实际授权来源、授权对象、权限和授权选项比较，未知角色只在内部比较。默认展开条目不等于继承后的有效权限。停机、旧宿主和原库后置独立复核，原库初始三库目录及展开 ACL 再次核对。
- **验证边界**：协作环境 Node.js 22.16.0 实际执行新增两文件语法检查及 7/7 模拟回归，零失败零跳过；模块 Blob 8414a493c33250219ce6f6963ed0b69f58641a0b、测试 Blob a64f76c4d0b221fef4cc5f4c5c9cf5d0481c16ce 与本地一致，宿主模块 cdc35f235e4a1436d6a83921ee8e0d821b87d9c0 与仓库一致。Vite+ 不可用，获取格式工具 DNS 失败；未执行真实 Docker、PostgreSQL、Windows 质量门禁。保留新旧实例、卷及备份，不重复 rebuild。

> **2026-11-30 · E-190 实机诊断关闭**：维护者在 3640c1291b2792589f31a9f4f33980f33ac27f58 完成 7/7 定向、578/416 个 Vite+ 文件零警告错误、中文 442、Markdown 100、Git 差异及干净工作区。首次两个文件格式问题已复验关闭。B4_INITIAL_CATALOG_DIAGNOSED、退出 0、failures=[]；仅 postgres、template0、template1 的 datacl 不一致，初始化身份、独立集群、原库及旧恢复后置和新实例停止均确认；诊断未写入。初始目录仍不匹配，不代表恢复验收通过。

### E-191 · 新恢复初始化遗漏原库初始三库 PUBLIC 权限收紧（PR #262，候选待实机）

- **确认根因**：原库三库显式 ACL 均仅有 adui_scada 的 CREATE、TEMPORARY、CONNECT（授权来源同名、无授权选项）；新目标 postgres 默认 ACL 额外 PUBLIC CONNECT/TEMPORARY，template0/template1 显式 ACL 额外 PUBLIC CONNECT。无其他 13 字段差异。按诊断原始文本 JSON 摘要复算确认原库 owner-only ACL 及新模板默认 ACL；未见 Locale 或所有权漂移。E-189 完整恢复仍未验收。
- **候选最小修复**：新增已创建目标的显式续作模式，固定三个不同容器 ID、旧和新停止宿主指纹、原六指纹及三个历史摘要；通过目标创建标签、实际容器名称及独占卷门禁，只复用当前新实例，不创建资源。严格要求源三库 ACL 为实测 owner-only、目标三库为实测默认 ACL、其余 13 字段完全一致、目标仍为一非 pg_ 角色及三库。仅在独立目标事务内核对集群、管理身份、无其他客户端、角色/库/表空间数量及 ACL，执行固定 REVOKE CONNECT/TEMPORARY ON DATABASE，事务内核对最终 ACL；随后重新读取全部 14 字段，匹配后才执行原有全局及双库恢复。拒绝其他 ACL、已收紧目标及任何漂移，禁止重试或删除现场。原库和旧实例绝不写入。
- **验证边界**：协作环境 Node 22.16.0 对本地上一候选完整代码副本应用相同逻辑修改后语法检查及 14/14 模拟回归通过（原 8 + 新 6）。新增 ACL 模块 Blob 96bbc24b8bbf28c9ce89bfab0bab80f7c4b3a53e 与实测本地一致；远端编排及用例基于维护者格式化版本独立应用相同改动，不能将本地副本测试声称为最终提交完整文件复验。协作环境 DNS 无法直取仓库、无 Vite+ 或 Docker，Windows 最终文件、真实 SQL 和恢复待验收。E-191 未关闭。

### E-189 / E-191 · 真实同名初始化续作闭环（2026-11-30）

维护者 0e5f053d54f3aa256eecdad52b0befde49d5dfb2 实测 14/14、Vite+ 579/417 零警告错误、中文 443、Markdown 100、Git 差异及干净工作区通过。首次 Vite+ 两个文件格式问题由维护者修正后完整复验通过（E-180 同类格式问题）。续作退出 0，B4_SAME_BOOTSTRAP_RESTORE_LOGICAL_MATCHED，failures=[]，目标初始 ACL 修复完成、Globals/SCADA/Keycloak 三步恢复完成、三个历史原始 SHA-256 完全一致、五库与角色目录及空基线/标记匹配。复用当前已创建目标，新卷未创建，目标停止，原库及旧恢复后置复核均通过。E-189 与 E-191 的逻辑恢复问题关闭。restoreCatalogVerified、rowAuthorizationVerified、admissionPassed、serviceSwitched 仍为 false，不能将本次证据扩展为完整权限或业务验收。

### E-192 · 恢复库 Keycloak 逻辑对象图不匹配缺少脱敏差异证据（PR #262，候选待实机）

- **维护者实测**：e6d149184b919385104deeb9e88f9171ae9b4de6 首次定向 47/47，但 Vite+ 五个文件格式不通过；维护者完成格式修复并推送 6ca16022e4068034a5e5b6d39de2b66b1ef6115e 后，定向 47/47、Vite+ 581 格式文件及 419 受检文件零警告错误、中文 445、Markdown 100、Git 差异与干净工作区通过。实际权限目录验收退出 1，B4_RESTORE_LOGICAL_COMPARISON_FAILED；SCADA 2594 行、Keycloak 4221 行、Globals 46 行的三类历史摘要全部精确一致。唯一失败为 permissionCatalog 阶段的目标 Keycloak 逻辑对象图不一致。独立集群、十二表空基线、存储标记、五角色及控制函数权限、原库后置、目标停机和宿主复核均通过。restoreCatalogVerified、rowAuthorizationVerified、admissionPassed、serviceSwitched 均为 false。
- **已确认缺陷与未证根因**：现有逻辑对象图已排除跨集群 OID 及 TOAST 物理名称，但保留六类对象数量、其余名称、所有者、clean 及父依赖。错误仅输出整体不一致，实际差异属于何类对象、名称还是依赖尚无证据。三份逻辑导出摘要一致不等同全部物理从属对象图一致；禁止猜测 TOAST 或类型名称根因并放宽门禁。
- **最小诊断候选**：保持原严格逻辑图比较和成功路径、原审批指纹、SQL、权限矩阵及后置门禁不变。仅在对象图不匹配时分别复验原/目标 Keycloak 已收集的目录查询计划；两侧均一致才在既有失败消息附加六类固定对象的源/目标数量及完整图、名称、父依赖多重集合差异计数。TOAST 两类不比较物理名称，普通表无父依赖；对应诊断字段为 null。未复验通过不输出差异计数，两侧复验均独立尝试。任何差异仍退出非零，不进入后续权限契约，不回显目录名称、OID、SQL、未知角色或凭据。
- **实际局部验证与防复发**：协作环境 Node.js 22.16.0 先复跑原完整契约模块 6/6，再对最终候选完整模块和测试执行 node --check 及 node --test，9/9、零失败零跳过。新增三项覆盖 TOAST 数量差异、等数量的名称/父依赖差异和任一侧复验漂移拒绝；均使用合成夹具，不是实际差异根因。实测模块 Blob e3ea10d5fd0173e8a841a0d9749058a81bc7bab4、测试 Blob ee77e617330cc803d536d5745fdcbf5e9121db61 与 GitHub Blob 一致。协作环境无法解析 GitHub 域名且无 Vite+/pnpm/Docker，最终全量定向、Windows 质量和真实目录待执行。失败报告须先提供可复验的固定类别证据，不自动重试、重建、恢复、调整 ACL 或启用 LOGIN；E-192 待实机诊断关闭。

> **2026-11-30 · E-192 实际差异证据取得**：维护者在 ea68df7916b7fb766ad5feca4d60ac4e8a8facfe 实测 50/50、Vite+ 581/419 零警告错误、中文 445、Markdown 100；上一提交一文件排版问题经维护者提交格式修复后复验（E-180 同类）。三历史摘要一致，仅 Keycloak TOAST/TOAST 索引各源 66、目标 65，源侧多一组父依赖，其余四类完全一致；严格恢复目录仍未通过，实际 TOAST 生成原因未知。E-192 诊断缺失已闭环，生产灾备物理目录差异保留为后续专项。维护者要求集中验收，停止无关重复手工质量检查，不把未通过事项改为成功。

### E-193 · 本机运行角色准备在空闲检查前落盘且失败后无安全续作（PR #262，待实机）

维护者 2026-12-01 于 bff1b0ac9e8017ac1493faadbfbc5810fbf2e3e7 完整 ready 通过：971/971 单测、317/317 Docker 模拟、71/71 HTTP E2E、Vite+ 589/425 零警告错误、中文 453、Markdown 100、三端构建成功；数据库 status 首次宿主核验失败、再次实际 FRESH_DATABASE_VERIFIED。角色准备首次因 Keycloak 未停止拒绝；第二次进入运行角色事务失败，第三次独立秘密文件准备失败。随后 docker ps 显示 NestJS 仍运行、Keycloak 已停止。其他连接为高度可疑原因，第二次具体 SQL 断言未证；第三次可能因既有凭据拒绝覆盖，实际文件未直接读取。没有提交成功或提交未知报告，不据此冒称实际回滚已确认。

最小修复：两角色 NOLOGIN/无密码及既有安装权限核验保留；同一管理事务先锁定、核对身份、刷新统计快照确认双库空闲、核对两角色安全属性及 CONNECT，再准备秘密文件。显式续作确认 --confirm-resume-local-runtime-logins 仅接受两份完整固定普通文件、当前集群和存储哈希、三份互异凭据；不生成缺失文件或覆盖旧文件。提交前再次刷新统计并核对双库空闲。错误分离启动、锁、身份、空闲、未登录角色、文件、登录属性、提交等固定阶段，明确回滚是否确认；提交结果未知不再主动发回滚或重试。维护者须先停止当前 NestJS 与 Keycloak，保留 PostgreSQL 和所有恢复实例。未改变数据库授权或业务数据。协作环境 Node.js 22.16.0 实测最终登录模块及测试 6/6；Blob fba2da92bf60d42a843747247fdd17aef369b4c8、f2f37bfb698fe93e1858db889a794e90a15ef952 与实测文件逐字一致。参数接线及实际 PostgreSQL 尚未运行，不宣称 E-193 关闭。

### E-194 · Prisma 8 首次查询的标记读取超出低权限列授权（PR #262，候选待实机）

维护者 2026-12-01 实际在 e98bf41206baef35abe03d28fb4517057fe92f2d 使用原凭据续作，返回 LOCAL_RUNTIME_LOGINS_READY；两角色真实登录核验成功，未写业务数据，E-193 续作阻塞已解除。随后业务 Compose 创建 Keycloak、NestJS 和双端 Web；Keycloak 运行，NestJS 重启退出 1，双端 Web 保持 Created。NestJS 已完成模块和路由注册，但顶层启动日志只报告 Error；PostgreSQL 自 08:55:21 UTC 连续报告 permission denied for table marker（不是 11 月历史工程权限拒绝）。现有 B4 列级 ACL 只允许运行角色 SELECT marker.space 和 marker.core_hash，独立登录准备已实测使用这两列成功。固定 @prisma/orm-postgres 8.0.0-rc.25 默认首次使用还执行 SDK 的 marker 校验；官方运行时参考明确支持 verifyMarker: false，官方后续修复说明 rc.25 标记读取失败会阻断查询。尚未直接取得失败 SQL 的 STATEMENT 或运行固定 SDK 复现，因此具体多读列名仍未确认；现有证据高度指向 SDK 重复标记读取。

最小修复：仅 local-business 和 docker-business 通过 verifyMarker: false 关闭 SDK 自带首次查询校验，其他模式显式保留 onFirstUse 默认行为。保留提供方启动前后及业务事务前后的真实数据库、角色、集群、存储哈希与读写模式强制验证，不扩大权限、不修改 marker、合同、Schema、登录属性或依赖版本。新增现有提供方测试中的低权限标记模式及错误标记/角色拒绝用例；协作环境 Node.js 22.16.0 独立执行与实现相同的标记模式及身份核验核心函数三组定向检查 3/3，未执行完整仓库测试、固定 SDK 编译或真实 Docker。后续只同步修复并重新业务启动，不再次准备已成功的 LOGIN。

> **2026-12-01 · E-194 本机业务启动复验通过**：维护者同步 bf42376c45d4b3fc0df26efac0a55a4ccb4e27d4 后实际执行 `pnpm run docker:business:up --confirm-start-local-business`，终端报告“ADui SCADA 本机业务服务启动、OIDC 发现与双端未登录接口验证通过；真实用户登录与工程互通待验收”。原 marker 权限拒绝不再阻塞本机启动，启动兼容问题闭环；此前未取得的 SDK 具体失败 SQL 仍不作确定推断。此为维护者实机日志，不是本轮协作环境重复执行的证据。继续保留低权限列 ACL、独立运行凭据和强制契约校验，不重新准备 LOGIN、不扩大权限。真实登录、业务行级授权和工程写入尚待验收。

### E-195 · Studio 工程管理首页页码选择器过宽且断言缺少脱敏类别（PR #262，候选待实机）

- **维护者实测**：本机 `docker:business:browser --confirm-lab adui_scada` 完成真实 OIDC 会话、React 创建工程、Vue 追加第二版、React 回读两版及摘要核对；随后 React Studio 在“工程管理菜单与首页摘要”阶段返回“浏览器安全回归断言失败，检查终端测试条件及真实页面状态”，退出码 1。已创建的一份专用测试工程保留，不重复创建。用户先前已在现有 Keycloak 客户端配置固定 HTTPS 回调；真实登录成功，不再将回调 401 当作当前阻塞。
- **确认的代码缺陷与候选根因**：React/Vue 的分页文案均位于分页容器的直接子节点 `span[role="status"]`，旧探针查找任意后代 span，可能先读取 TDesign 按钮内部文字而得到无效页码。旧五项首页断言缺少可区分的安全错误类别，实机未取得具体失败断言，因此不声称页码是唯一实际根因。
- **最小修复**：仅测试脚本选择分页容器直接状态节点，首页错误、工程标识与顺序、修订号、页码、上一页禁用五项断言保持不变并各自输出固定中文诊断。严格白名单限定 React/Vue 和固定类别，已有 TDesign 按钮缺失错误同样仅允许精确文本；未知异常继续脱敏，不输出工程 ID、Cookie、Token、异常正文或堆栈。不改应用、OIDC、数据库权限、工程数据或发布安全门禁。
- **验证边界**：协作环境从候选 Git Blob 提取真实相关函数及两个新增用例，使用 V8 和模拟断言执行两项局部回归通过，覆盖按钮内 span 误读、首页五类拒绝和附加敏感文本回退；不是 Node 完整仓库测试、真实 DOM 或实机复验。容器无法解析 GitHub 域名，缺少 pnpm/Vite+。后续只运行不带工程创建确认参数的 `docker:business:browser`，复用现有专用工程。真实 UI 载入及保存、多主体/租户与生产准入仍待验收。

> **2026-12-01 · E-195 实机复验通过**：维护者使用无创建参数的业务浏览器复用既有授权工程，真实登录、React 工程管理菜单与首页摘要均通过，继续进入授权工程分页、临时 IndexedDB 草稿保存与自动保存。首页阻塞已解除；未取得前轮具体失败断言，仍不将候选页码原因描述为唯一实际根因。

### E-196 · OIDC Studio 载入保护探针未同步视口网格和 Dialog 隔离修复（PR #262，候选待实机）

- **维护者实测**：再次运行 `docker:business:browser`，真实登录、React 首页、BFF、授权工程列表与首页摘要均通过，进入分页与临时草稿保存、自动保存阶段后，在“取消载入与画布保护”返回通用脱敏断言失败，退出码 1。既有专用工程复用，没有再次确认创建；Vue 完整流程尚未执行。日志不能确定具体失败断言。
- **源码确认的测试缺陷**：共用 `stateInPage` 仍使用完整 SVG innerHTML，包含随视口变化的辅助网格几何（E-044 同类）。开启自动保存及打开工程仍查询全局首个 Dialog 按钮，可能误点退出动画中的旧弹窗（E-114/E-115 同类）；文件弹层收起仍使用切换触发器（E-116 同类）。旧打开工程弹层等待超时后还可能继续查找旧节点，且取消返回没有明确等待本轮弹窗关闭。上述问题均可从源码确认，但不是已取得实际 DOM 证据的唯一根因。
- **最小修复**：仅修改共享浏览器测试：克隆 SVG 后只规范化顶层唯一视口网格的 x/y/width/height 属性，保留网格存在性、其他属性及全部实际渲染内容；缺失画布或重复网格失败。开启自动保存与打开工程记录已有 Dialog 节点、只操作本轮新增弹窗，单次确认；取消等待本轮弹窗关闭及非忙碌状态，工程 Popup 未就绪时拒绝继续。文件菜单使用既有外部 mousedown 收起方式。取消、模拟冲突、确认后水位变化、确认载入均提供固定阶段断言，仍严格保护草稿数量和整记录摘要、自动保存、确认与拦截计数、工程关联、CAS 及真实画布内容；不回显页面内容、工程 ID、Cookie、Token 或原始异常。
- **验证边界**：最终两个候选 Blob 858da374f5cd46d31625bca678b31ded1a454a8f / 222d2c280c6815494b0c6cd3757d14685efb19e7，抽取实际相关函数和新旧八项用例在 V8 使用模拟断言执行，8/8 通过（四项适配原有模拟 Dialog 测试，四项新增专项）；去除 ESM 声明并替换 import.meta 后的两份完整源码 V8 语法解析通过。协作 Node.js 为 22.16.0，但无法解析 GitHub 域名，缺 pnpm/Vite+，本轮没有执行实际 Node 完整仓库测试、Windows 质量链、真实 DOM 或双端浏览器。不修改正式 Vue/React 代码、权限、业务数据或发布门禁，复验继续不带工程创建参数。

> **2026-12-01 · E-196 双端实机复验通过**：维护者实际 fast-forward 至 8d467be3 后运行 `pnpm run docker:business:browser`，React/Vue 均完成真实 BFF、授权工程首页、临时 IndexedDB 草稿与自动保存、取消保护、模拟确认前/后水位冲突、确认载入与 CAS 基线，终端最终明确报告“双框架 OIDC 工程管理专项通过；服务端工程未新增、未覆盖、未发布”。E-196 实机阻塞解除；未记录前轮失败断言或逐帧 DOM 差异，不能确定唯一原始根因。两端授权工程均不足十一项，有效下一页未覆盖；日志未独立打印退出码，完整 Node/Vite+ 与最新 ready 亦未重新提供。真实 HTTP 工程往返已有通过证据，但 Studio 实际内容编辑保存、真实并发及不同主体/租户拒绝尚待验收。

### E-197 · 原生 Node 断言自动附加差异导致固定脱敏诊断失配（PR #262，候选待本机复验）

- **维护者实测（2026-12-02）**：同步 d5da2f98 后，`test:projects:oidc:config` 共 50 项通过 48 项、失败 2 项、零跳过；新增真实编辑保存模块 7/7 已通过。失败均为 E-195/E-196 新增的固定诊断回归，首个分别是首页列表错误、取消载入画布变化。Node 原生 AssertionError 将实际值与预期值的比较结果附加到字符串 message 后，导致精确白名单拒绝；不是实际 Studio 保存、数据库或权限故障。由于命令使用 &&，本轮真实写入专项未启动。维护者随后执行 vp check --fix，427 受检文件零警告/Lint/类型错误，并推送 dca812b3，本轮以其为父提交保留全部格式化变更。
- **根因及防复发**：此前在 V8 模拟执行时以简化断言替代 node:assert/strict，未覆盖原生错误构造语义。禁止将模拟断言通过视为 Node 脱敏验证通过。对于需要固定错误消息的严格断言，传入 new Error(固定消息)，不可通过放宽白名单、截断异常首行或返回 actual/expected 来规避。保留所有原比较操作数及严格比较方法，固定错误对象不携带原始画布、草稿或工程差异；未知消息仍走原脱敏回退。
- **最小修复**：工程首页、载入保护、已有固定阶段断言与新增真实 Studio 保存/快照断言改传 Error 对象，分类器和白名单不变；原四个测试文件中的相关离线断言加强为精确消息与错误类型/无实际值差异检查，不删减测试及业务条件。协作环境 Node.js 22.16.0 实际运行从最终候选 Blob 提取并核对文本指纹的五个函数及依赖，另编五项定向 node --test，5/5 通过（包含原生字符串失败复现、首页五类双端、载入保护及快照/保存不一致拒绝）。该结果不是完整仓库 50 项复验。完整候选源码去除 ESM 声明后 V8 解析通过；本轮未执行全仓 Vite+、完整离线套件、真实浏览器或数据库。继续复用已有两版专用工程，在离线测试全部通过后才运行原明确确认的真实保存命令。

> **2026-12-02 · E-197 实机复验通过**：维护者实际 fast-forward dca812b3..a3134903 后执行 `pnpm run test:projects:oidc:config`，完整 50/50、零失败零跳过；两项原生断言脱敏回归通过。串联执行的真实 Studio 保存随后通过，React HTTP 201 追加版本 3、Vue HTTP 201 追加版本 4，双端 CAS、内容及四版快照均核对成功，未新建或发布工程。原生断言固定 Error 修复闭环。此前 dca812b3 的 Vite+ 通过证据仍绑定当时版本，不声称最新完整 ready 已重新通过。

### E-198 · 双主体租户门禁先于跨端会话一致性诊断（PR #262，候选待实机）

- **维护者实测（2026-12-02）**：364c0cc3 的双主体离线 21/21；真实两次登录后报“两次登录所属租户不一致，请核对第二位测试用户的本机身份预绑定”，退出 1。按当时源码尚未查询原工程或创建 CAS 夹具，未进入 ACL 事务。原错误无法区分第二主体 React/Vue 的会话漂移与两人真实跨租户；未取得实际两主体租户值，不断言绑定错误。
- **候选与防复发**：Docker 先验证三次可信身份格式及第二主体跨端一致，再将不同租户强制分流至仅三条正式 GET 404、原四版摘要/水位和会话复核的只读专项。即使已确认 CAS 也不得进入写入；意外跨租户仍非零退出，明确同租户 CAS 未执行。新增显式 `--verify-cross-tenant`，同租户不能冒充通过；同租户 CAS、开发 Lab 门禁、授权事务与已有映射不变。错误白名单使用固定 Error，不输出实际身份、Cookie、Token 或异常差异。不自动覆盖或重绑既有身份。
- **验证边界**：完整新增离线专项、Vite+、真实跨租户及同租户 CAS 仍须维护者实机复验；未修改真实数据库、业务数据或部署。

> **2026-12-02 · E-198 实机复验通过**：维护者 fast-forward 至 6f9aa29e 后，完整 `test:oidc:dual:config` 24/24、零失败零跳过，随后 `docker:business:dual --verify-cross-tenant` 实际取得两个不同租户的真实 BFF 会话，第二主体跨端一致，原四版工程三条正式 GET 均返回 404，前后历史完整，最终输出明确未创建工程或修改 ACL。真实跨租户读取隔离通过，E-198 诊断阻塞闭环；日志未独立打印数值退出码，不据此宣称完整 ready 或同租户 CAS、跨租户写入拒绝、正式发布通过。保留两位现有用户映射，另准备第一主体同租户的活动普通测试用户。

### E-199 · 集中验收前累计七个脚本未经过实际 Vite+ 格式检查（PR #262，实机已修复）

- **维护者实测（2026-12-02）**：1b9a6c56 首次 ready 在 vp check 报七个 Node 脚本格式错误并退出 1，包括业务 Studio、双主体 CAS、发布预检及已发布 Runtime 专项。候选语法解析和局部 Node 用例不能替代仓库真实格式器。
- **修复**：维护者执行 vp check --fix，推送 b687fe46；七文件 GitHub 差异仅调用换行、缩进及格式整理。第二次完整 ready 通过 591 文件格式、427 文件零警告/Lint/类型错误，971 项单元、720 项 Node 专项、71 项 E2E；其后 Docker 双端综合浏览器通过。React 分包大小提示独立记录，不视为 Lint 或构建失败。
- **防复发**：能够运行完整工具链时，在代码候选提交前执行真实 vp check，按实际格式器输出修复，不凭手写换行或普通语法解析声称格式通过。协作环境缺少 Vite+ 时明确标注待实机，并在集中验收保留格式门禁；本次无需再修改代码或重跑已通过的测试。

### E-200 · 将饱和输出管道的安全拒绝误限定为超时（PR #263，协作局部复验通过）

- **现象**：A4 实际 Linux 管道探针预填充 65536 字节后，最初仅断言 OUTPUT_TIMEOUT，实际独立网关进程约 0.191 秒即以 1 退出并报告 OUTPUT_FAILED。此为探针期望不符合宿主 I/O 行为，不是成功输出或生产协议缺陷；当时没有进一步取得 Node 内部具体错误码，不能断言唯一系统调用原因。
- **防复发**：饱和管道可能立即返回写入错误，也可能在截止后才返回。真实管道探针同时核对固定诊断类别、非零退出及原管道字节完整不变；必须另用确定性挂起故障夹具专门验证 OUTPUT_TIMEOUT、取消宽限及隔离，不用宽泛断言掩盖超时分支。
- **复验**：协作环境 Node 22.16.0 实际饱和与无读取端两种管道探针退出码均为 1，前者约 0.211 秒且原 65536 字节不变，均报告 OUTPUT_FAILED；31/31 原生网关用例通过，包含独立输出挂起及超时用例。无需更改已执行正确的安全拒绝逻辑。Windows、正式 Vite+ 及真实工业传输仍待验证。

### E-201 · 网关代理遗漏 MJS 类型声明及集合快照触发 Lint（PR #263，已关闭）

- **维护者实测（2026-12-02）**：同步 25dd78b1 后，冻结锁文件安装成功，依赖目录 13 个清单/54 项 Catalog、共享配置 11 个 TSConfig、环境/LF、中文文案 479 文件、离线原生回归 2/2、37/37、4/4 及 Core 构建已通过；ready 首次在 vp check 的 22 个格式文件处退出 1（E-199 同类复发）。维护者随后运行 vp check --fix，格式化完成，但两端 Vite 配置导入 gateway-lab-dev-proxy.mjs 均报 TS7016；接收器和 HTTP 关闭的集合展开各触发 unicorn(no-useless-spread)。结果为 451 个受检文件、2 错误/2 警告，后续 ready 未执行。
- **根因及修复**：新增 MJS 代理时遗漏既有 oidc-https-dev-proxy.d.mts 模式的配套声明。新增同名 gateway-lab-dev-proxy.d.mts，精确声明固定端口、回环主机、关闭 CORS/WS 的代理配置及 Node ClientRequest 回调，不使用 any、不更改 MJS 实现、TSConfig 或 Lint 规则。两个集合遍历改为显式 Array.from 的具名快照，保留当前成员资格检查、回调异常隔离及关闭时删除成员的原语义。禁止为消除告警而无条件改用可能改变通知语义的实时集合遍历。
- **防复发**：新增被严格 TypeScript 配置导入的 MJS helper 时，同时核对同名 d.mts、两个模块解析模式和既有 Vite 约定；格式器可用时必须实际运行。协作环境没有仓库固定 Vite+，不得把局部类型通过等同正式格式/Lint 通过。维护者已执行真实 Vite+ 格式化，并以提交 8d0d6969 推送 22 个格式文件；随后正式 vp check 实测 619 文件格式正确、452 受检文件零警告/Lint/TypeScript 错误，关闭格式及类型问题。
- **实际局部验证**：Node 22.16.0 / TypeScript 5.8.3；原代理源码 Git Blob 6d3ab39b3fbaa13989b032f1678f5803b8b884c9 一致，未配声明的隔离严格 NodeNext 导入复现 TS7016（退出 2）；加入声明 Blob b6bd8f18dbf92a04550b98db69fd468910bafc5e 后，NodeNext 和 Bundler 两种解析均退出 0（使用结构化代理类型夹具，非真实 Vite 类型）。原代理实际运行及集合快照语义的三个定向探针 3/3、退出 0，其中集合使用独立夹具，不是完整接收器/HTTP 类实测。维护者 Windows 后续实际执行完整 ready 退出码 0，单测 999/999、网关 65 通过/2 个 Windows 平台跳过/0 失败、服务端 E2E 71/71、文档 102 份；React/Vue/Server 构建通过。另执行 test:gateway:browser 退出码 0，React/Vue 真实 SSE、TCP 静默、采样时间保护、快照恢复及卸载均通过。E-201 已关闭；两个 Windows 平台跳过、人工 Ctrl+C/端口回收与真实工业/生产安全专项仍按 A8 独立验收，不属于 E-201。

### E-202 · OPC UA Gateway Driver 的 Core 相对路径少回退一级，且新增工作区 importer 尚未生成（PR #267）

- **维护者 Windows 实测**：维护者在 git pull --ff-only 将 feat/a9-opcua-simulator 快进至 66701e5a00b85917d7aaa2a3dccb6340146a943c 后执行 vp check --fix，463 个受检文件报告 **9 个错误、2 条警告**。其中 apps/gateway/src/drivers/opcua/opcua-driver.ts 无法解析 node-opcua-client 和 packages/core/src/gateway-acquisition.ts；随后 Namespace、权限、读取数组回调出现隐式 any，Session/Client 类型联合出现冗余类型告警。该日志证明的是候选类型检查失败，不是 OPC UA TCP 专项回归。
- **已确认根因**：
  1. 当前分支的 apps/gateway/package.json 新增 node-opcua-client: catalog:，但该 HEAD 的 pnpm-lock.yaml importer 列表尚无 apps/gateway。锁文件中已有的 node-opcua-client@2.189.0 来自 apps/opcua-simulator，不能代替 Gateway 自己的 workspace importer/依赖链接。根 pnpm-workspace.yaml 已包含 apps/*，因此应在包含新增 Manifest 的最新 HEAD 上重新生成锁文件。
  2. 驱动文件位于 apps/gateway/src/drivers/opcua，原 Core 相对导入只回退四级，实际落在 apps/packages/core；从该目录回到仓库根需要五级。相邻的 apps/gateway/src/readonly-driver.ts 位于较浅目录，不能照搬它的三层路径。
  3. 固定上游 node-opcua-client@2.189.0 的入口确实重新导出 ClientSession、DataValue 和 OPCUAClient。因此先修复模块解析，再观察隐式 any 与类型联合告警；不得在依赖缺失时用手工参数注解、any 或类型断言掩盖级联诊断。
- **最小修复**：本提交仅把驱动中的 Core 类型导入改为 ../../../../../packages/core/src/gateway-acquisition.ts，不修改协议逻辑、SDK 版本、类型严格度、NodeId/端点白名单、只读权限或 A8 合成驱动。锁文件不手工编造；须在最新分支执行仓库规定的 pnpm install --lockfile-only --ignore-scripts，核对新增的 apps/gateway importer 与预期依赖后，再执行 pnpm install --frozen-lockfile、pnpm run deps:check 和 pnpm run typecheck:gateway。
- **防复发**：新增 workspace Manifest 后，锁文件生成必须发生在该 Manifest 已进入工作树的最新提交上；仅看到同版本包已被其他 workspace 使用，不代表新 workspace 已安装其依赖。深层目录的相对路径应按当前文件真实目录计算，并与同模块已有导入逐一核对。模块解析错误出现时先修复依赖/路径，再判断下游类型诊断是否独立存在。
- **验证边界**：当前 Windows 日志属于修复前失败结果。此提交修正了已确认的 Core 相对路径；协作容器无法解析 GitHub/npm Registry，且未安装仓库固定 pnpm 12.23.0/Vite+，所以没有声称锁文件生成、冻结安装、Gateway 类型检查、协议 Driver 测试或 Docker 验收通过。上述命令必须由维护者在最新 PR HEAD 的 Windows 工作区实测；PR #267 继续 Draft，不合并、不连接真实 PLC/DCS、不开放设备写入。
- **证据**：维护者 2026-12-03 Windows git pull --ff-only 与 vp check --fix 原始日志；PR #267；apps/gateway/package.json、apps/gateway/src/drivers/opcua/opcua-driver.ts、apps/gateway/src/readonly-driver.ts、pnpm-workspace.yaml、pnpm-lock.yaml；固定上游 node-opcua-client@2.189.0 的 packages/node-opcua-client/source/index.ts 和 client_session.ts。

> **2026-12-03 · Windows 复验关闭**：维护者在 PR #267 HEAD `4f23b0ea` 重新运行 `pnpm run typecheck:gateway`（实际执行 `tsc -p apps/gateway/tsconfig.json`）通过，`pnpm run test:opcua:protocol` 真实协议专项 1/1 通过；此前 Gateway importer 已进入锁文件并通过冻结安装及依赖目录检查。Core 相对路径与 workspace importer 阻塞关闭。

### E-203 · OPC UA Docker 静态测试与实际启动契约漂移（PR #267）

- **维护者 Windows 实测**：在 PR #267 拉取 Core 导入路径修正后，执行 `pnpm install --lockfile-only --ignore-scripts`，pnpm 12.23.0 对 15 个工作区解析锁文件，供应链策略 888/888 通过；`pnpm install --frozen-lockfile` 通过；`pnpm run deps:check` 显示 15 个清单、56 项 Catalog 依赖通过；`pnpm run typecheck:gateway` 通过；`pnpm run test:opcua:protocol` 真实 Server/Client 1/1 通过。随后 `node --test scripts/docker-opcua-lab.cases.mjs` 为 4/6，失败均在 Docker 静态配置断言；命令链短路，后续 Vite+、中文和文档检查未执行。
- **根因与代码审查**：
  1. Docker Runner 将 `--abort-on-container-exit`、`--exit-code-from`、`gateway` 作为独立 argv 数组元素传给 spawnSync；旧测试却用正则查找连续的 `--exit-code-from gateway` 字符串，误把 argv 数组表示当成命令行拼接文本。
  2. 当前 Dockerfile 是固定摘要的两阶段 build/runtime 结构：build 阶段用 pnpm 12.23.0 执行 `pnpm install --prod`，只筛选 Gateway 与 OPC UA Simulator 两个 workspace；runtime 阶段复制该生产依赖树及两个程序的源码。旧测试仍要求已不存在的 `production-dependencies` 第三阶段，并且锁定了不同的命令行选项顺序。
  3. 旧 Dockerfile 的 `ENV OPCUA_LAB_TRANSPORT=docker` 与项目 README/Server 入口实际契约不一致：`server-main.mjs` 已显式调用 `startOpcUaLabServer("docker")`，本机测试入口显式调用 `"local"`，但 `server.mjs` 忽略函数参数并读取环境变量。环境变量因而实际决定绑定范围；这不是仅有测试误报，必须恢复显式固定 profile 契约。
- **最小修复**：Server 只接受 `local` / `docker` 两个固定 profile，默认 `local`；按 profile 选择固定 host、hostname 和 port，未知值抛出固定中文 TypeError，不读取环境变量。删除 Dockerfile 中的 `OPCUA_LAB_TRANSPORT` 注入。本机协议测试故意向子进程环境注入同名 `docker` 值，但入口仍显式选择 `local`，以真实连接验证监听仍为 127.0.0.1:14840；同时拒绝未知 profile。Docker 静态测试改为验证实际 argv 数组顺序、当前两阶段镜像结构、`--prod` 及两个 workspace 过滤器、依赖复制和显式 transport profile；不降低 Compose internal 网络、无端口/卷、非 root、只读根文件系统、最小权限、镜像摘要或失败保留现场断言。
- **防复发**：包装子进程时测试真实参数数组，不把数组元素误当成拼接命令字符串；Dockerfile 结构测试必须对应当前真实构建阶段与依赖筛选，不沿用已删除的中间阶段；监听地址等安全敏感配置应由受控代码入口传入固定枚举，不由可继承环境变量改变。若环境变量可能改变网络绑定，需用故意注入相反值的真实子进程测试证明入口配置优先。
- **验证边界**：维护者本轮 Windows 已通过锁文件解析/冻结安装、依赖目录、Gateway TypeScript 与本机真实 OPC UA 1/1；Docker 静态 4/6 是修复前失败证据。代码修复后尚未取得 Windows 最新 `test:opcua:protocol`、Docker 静态六项、Vite+ 零警告、中文、文档及真实 Docker Engine/Compose 构建/容器互通结果。不得将本机 OPC UA 回环通过推导为 Docker internal 网络或生产安全通过。
- **证据**：维护者 2026-12-03 Windows 日志；PR #267；`apps/opcua-simulator/src/server.mjs`、`src/server-main.mjs`、`test/server-process.mjs`、`test/protocol.cases.mjs`、`deploy/docker/Dockerfile.opcua-lab`、`scripts/docker-opcua-lab.mjs`、`scripts/docker-opcua-lab.cases.mjs`、`docs/adr/0076-docker-protocol-simulator-lab.md`。

> **2026-12-03 · Windows 复验关闭**：维护者在 HEAD `4f23b0ea` 运行 Docker Runner 静态/证据专项 16/16；随后真实 Docker 双镜像构建、internal 网络、Gateway OPC UA 连接、18 次/72 样本证据核验和资源回收均通过。argv、Dockerfile 阶段及固定 profile 契约与实际启动一致。

### E-204 · Docker 本机 Context 覆盖被一概拒绝且预检异常被统一吞掉（PR #267）

- **维护者 Windows 实测**：在 `31bc70a3` 上，Gateway importer、冻结安装、`deps:check`（15 个清单/56 项 Catalog）、Gateway 类型检查、OPC UA 真实协议 1/1、Docker 静态测试 6/6、Vite+ 463 个受检文件零警告/错误、中文 492 文件、Markdown 105 份和 `git diff --check` 均通过。首次 `vp check` 仅发现格式问题；维护者执行 `vp check --fix` 并提交推送 `31bc70a3`，随后在该提交重新执行完整增量门禁通过。之后 `docker:opcua:lab`、`status`、`logs` 均只输出同一条通用错误；`docker ps -a` 能正常工作，列出的现有业务容器没有显示 `adui-scada-opcua-lab` 实验容器。该日志证明三个入口在共享预检或其后共同路径失败，但没有提供 Docker Context、命名管道、Compose 插件或实际环境变量值，不能断言 DOCKER_CONTEXT 是这次失败的实际原因。
- **源码审查确认的缺陷**：旧 `requireLocalDocker()` 将 `DOCKER_CONTEXT` 和 `DOCKER_CONFIG` 与远程连接覆盖变量一并拒绝；旧 `docker()` 又无条件剥离所有 `DOCKER_*`，使合法本机 Context/自定义 CLI 配置无法参与 Context 选择。更严重的是最外层 `catch` 丢弃所有异常细节，导致 Context 解析、端点校验、Linux Engine、Compose V2、版本查询或资源查询的失败均显示同一句提示。`docker ps` 成功不能证明 Runner 使用的 Context、端点或 Compose 插件检查也成功。
- **最小修复**：按 Docker CLI 选择顺序优先解析 `DOCKER_CONTEXT`；否则仅接受两个固定 Windows 本机 Docker Desktop Linux 命名管道的 `DOCKER_HOST`；没有覆盖时读取默认 Context。`DOCKER_CONFIG` 可用于读取用户 Context/凭据配置，但不输出路径；所有 Context 最终仍须解析到精确本机命名管道端点，远程 TCP/SSH 端点 fail-closed。Context 读取阶段保留 `DOCKER_CONTEXT`/`DOCKER_CONFIG`，剥离直接 Host/TLS 覆盖；后续 Docker 操作显式传入已核验的 `--host`，剥离连接覆盖变量并保留 CLI 配置目录。新增固定阶段错误、退出码及白名单系统错误码；不输出原始 stdout/stderr、Context 路径、凭据或环境变量值。Compose 项目名、internal 网络、无宿主端口/卷/秘密、非 root、只读根文件系统、资源限制和失败保留现场均不改变。
- **新增回归与防复发**：增加默认 Context、`DOCKER_CONTEXT`/`DOCKER_CONFIG`、Context 优先级、本机 `DOCKER_HOST`、远程 Host 拒绝、Context 名称校验和脱敏阶段诊断用例。Docker Context 名称不是安全边界，必须检查解析后的实际 Engine endpoint；连接覆盖配置可用于选择，但不能扩大端点白名单。所有外部命令错误必须区分阶段，不能用统一 catch 吞掉唯一诊断，也不能把原始 Docker stderr 直接写入日志。
- **验证边界**：本次只修改 Runner、静态测试和文档；尚未在协作环境或维护者 Windows 执行新增 Node 测试、Vite+、中文/文档门禁或真实 Docker。此前 6/6 静态测试及 31bc70a3 的质量门禁是本次修改前的证据，不能移作新 HEAD 验收。当前未创建或清理任何 Docker 资源；PR #267 继续 Draft，不连接真实 PLC/DCS、不开放设备写入或生产上行。
- **证据**：维护者 2026-12-03 Windows 原始日志；PR #267；`scripts/docker-opcua-lab.mjs`、`scripts/docker-opcua-lab.cases.mjs`、`deploy/docker/compose.opcua-lab.yaml`、`deploy/docker/Dockerfile.opcua-lab`、`docs/HARNESS.md`、`docs/adr/0076-docker-protocol-simulator-lab.md`。

> **2026-12-03 · Windows 复验关闭**：维护者在 HEAD `4f23b0ea` 执行 `docker:opcua:lab:status` 成功，输出空实验服务列表；随后 `docker:opcua:lab` 通过本机 Docker Desktop 预检并完成真实构建/运行/回收。16 项 Runner 回归通过，Context 阶段不再出现原通用错误；本次实际日志证明正常本机路径，不额外声称远程端点曾被实际连接。

### E-205 · Docker Compose V5 被严格限定为 V2 文本格式拒绝（PR #267）

- **维护者 Windows 实测**：在 PR #267 的 `4ab4caa1` 上，Docker Runner Node 专项 10/10、Vite+ 637 个文件格式正确、463 个受检文件零警告/Lint/TypeScript 错误、中文文案 492 文件、Markdown 105 份及 `git diff --check` 均通过。随后 `docker:opcua:lab:status` 输出“Docker Compose 版本检查失败：需要 Docker Compose V2”。按 Runner 控制流，`docker compose version` 已通过 `checked()` 的退出码检查，失败发生在版本字符串匹配；旧逻辑只匹配 `Docker Compose version v?2.`。维护者没有提供原始版本输出，故不能断言本机实际安装的是 Compose V5。
- **根因与官方依据**：版本检查把 Compose CLI 主版本硬编码为 2，并依赖完整展示文本。Docker 官方 Compose 历史说明 Compose V5 于 2025 年发布，使用相同 `docker compose` CLI 和 Compose Specification，功能上与 V2 等价；Docker 官方 `docker compose version --short` 说明该选项只输出版本号。参见 https://docs.docker.com/compose/intro/history/ 与 https://docs.docker.com/reference/cli/docker/compose/version/ 。
- **最小修复**：使用 `docker compose version --short` 获取稳定版本字段；只接受 `2.x.y` 与 `5.x.y`（含可选 `v`、预发布/构建元数据），拒绝 V1、V3、V4、V6、缺失或非 SemVer 输出。错误提示明确 V2/V5 兼容范围。Docker Engine Linux 类型、固定本机命名管道、Compose 项目、internal 网络、无宿主端口/卷/秘密、非 root、只读根文件系统、资源限制及失败保留现场不变。
- **新增回归与验证边界**：增加 V2/V5 正向版本、无前缀、Desktop/预发布/构建元数据，以及 V1/V3/V4/V6/畸形文本负例；断言实际命令使用 `--short`。协作容器 Node.js 22.16.0 对版本解析函数执行独立回归 17/17 通过。该结果不是仓库完整 Node 测试、Windows Vite+ 或实际 Docker Engine 验收；维护者原始 Compose 版本仍未取得，修复后的完整 11 项 Node 专项和 Windows 门禁待复验。未创建或清理 Docker 资源。
- **防复发**：不要将 CLI 主版本与旧 Compose 文件格式 2.x/3.x 混淆；对官方功能等价的主版本应以正式版本策略和可机读短输出判断，不依赖面向人的完整输出句式。实际兼容性仍由真实 `compose config`、构建与容器运行专项验证。

> **2026-12-03 · Windows 复验关闭**：维护者在 HEAD `4f23b0ea` 的真实 Docker 运行结果记录 Engine 29.10.1、Compose 5.8.1，Compose 版本预检通过，双镜像构建和容器运行成功；16 项版本/Runner 回归全部通过。V2/V5 版本策略在本机实际运行链关闭。

### E-206 · Compose 版本正则在候选生成时被重复转义（PR #267，维护者验收前修正）

- **现象**：生成 `isSupportedComposeVersion` 的第一版候选源码中，正则字面量的点号、数字和加号被多转义一层，实际正则将无法按预期识别 SemVer。该问题在远端源码回读时发现，发生在维护者执行新增版本测试之前；没有把该错误版本报告为通过，也没有证据表明维护者运行过它。
- **最小修复与验证**：将正则字面量恢复为单层转义，并回读确认文件中的实际源码；协作容器 Node.js 22.16.0 使用与最终候选一致的表达式执行 17 个正向/反向输入，17/17 通过。该隔离测试不代替仓库测试文件、Windows Vite+ 或 Docker 实测。
- **防复发**：生成包含正则的源码后必须回读实际文件字节并运行真实 Node 断言；不能只检查生成脚本中的模板文本或依赖视觉判断转义层级。

> **2026-12-03 · Windows 复验关闭**：维护者在 HEAD `4f23b0ea` 执行 Docker Runner 专项 16/16，包含 Compose SemVer 正反向回归；实际 Compose 5.8.1 通过版本预检并完成双镜像构建及真实容器运行。重复转义问题关闭。

### E-207 · Docker OPC UA 实验只凭 Gateway 退出码判断成功，未核验实际采样证据（PR #267）

- **维护者 Windows 实测（HEAD `782a2f34`）**：Docker Engine 29.10.1、Compose 5.8.1；两个镜像构建成功，internal 网络和模拟器/Gateway 容器启动，Gateway 使用固定 Docker OPC UA Driver 连接服务端并以退出码 0 结束，Runner 随后清理本实验容器/网络。日志实际只有 batchSequence 1/2/3 三批，且三批样本相同；未执行计划中的 18 次读取，也未证明服务器数据帧推进和 GOOD/UNCERTAIN/BAD 覆盖。
- **根因**：Runner 只检查 `docker compose up` 的退出码，随后直接取镜像 ID 并清理，没有读取 Gateway 容器日志，也没有验证读取数量、批次连续性、固定 Tag、质量、源时间或资源关闭后的汇总。
- **最小修复**：Gateway 执行 18 次 OPC UA Read，每次间隔 1100ms；每批四个固定 Tag，共 72 个样本；液位 Tag 必须实际覆盖 GOOD/UNCERTAIN/BAD。Runner 在清理前读取 Gateway 日志，校验唯一会话、连续序列、snapshot/delta、固定 Tag 顺序、质量/类型、GOOD/UNCERTAIN 源时间、BAD/null 规则、源时间递增和关闭后的 PASS 汇总。任何证据缺失都失败并保留本实验容器/网络。
- **防复发**：协议实验成功条件必须由可机读的端到端证据定义；不得把进程退出码、端口连通或容器健康等同于读取数量、数据变化、质量映射和资源回收。清理操作必须发生在全部证据核验之后。
- **验证边界**：本轮新增 18 次采样、证据校验和 5 项 Node 回归仍待维护者 Windows 实测；不得将静态测试或代码审查描述为真实 Docker 18 次采样通过。

> **2026-12-03 · Windows 复验关闭**：维护者 Windows 在 HEAD `4f23b0ea` 实际运行 Docker Engine 29.10.1 / Compose 5.8.1：Gateway 输出 batchSequence 1–18 的连续批次和最终 PASS 汇总，18 次只读读取、72 个 Tag 样本；液位 GOOD/UNCERTAIN/BAD 覆盖、BAD/null、源时间递增均通过。Runner 在清理前读取并验证日志，之后才移除两个实验容器和网络，保留镜像且无持久化卷。E-207 端到端证据门禁关闭。

### E-208 · OPC UA Docker 固定服务名未纳入自签名证书 SAN（PR #267）

- **维护者 Windows 实测（HEAD `782a2f34`）**：模拟器健康检查通过，Gateway 可连接固定端点 `opc.tcp://opcua-simulator:4840/UA/ADuiLab`，但 NodeOPCUA 输出 W27，提示 `opcua-simulator` 不在服务器证书 SAN。该警告未阻止本轮 None/匿名连接，但不能忽略为无影响日志。
- **根因**：Server 配置了固定 `hostname`，却没有显式把 Compose 服务名加入自签名证书的备用主机名集合。
- **最小修复**：Docker profile 增加 `alternateHostname: ["opcua-simulator"]`，初始化后检查 `checkCertificateSAN()` 是否仍返回该服务名；若缺失则停止 Server 启动。local profile 不改变回环绑定与既有本机协议测试。
- **防复发**：OPC UA endpoint URL 的主机名必须与服务端证书 SAN 对齐；容器服务名、广告端点和证书 SAN 应作为同一固定配置审查。
- **验证边界**：SAN 覆盖检查只证明主机名条目存在，不证明客户端信任链、客户端证书认证或生产安全。修复后的 Docker 启动和日志仍待 Windows 实测。

> **2026-12-03 · Windows 复验关闭**：维护者 Windows 在 HEAD `4f23b0ea` 实际启动 Docker Simulator，健康检查通过并正常退出；Server 的 Docker profile SAN 启动校验通过，Gateway 成功通过 `opcua-simulator:4840` 连接。提供的完整采集日志未出现 W27 固定服务名 SAN 警告。该证据只关闭主机名 SAN 覆盖问题，不扩大为证书链信任或客户端身份认证。

### E-209 · OPC UA 质量缺口测试只修改循环中的一个样本，且字符串排序缺少比较器（PR #267）

- **维护者 Windows 实测（HEAD `bd87393b`）**：执行 `vp check --fix` 后格式化完成，但仍报告两条 `typescript(require-array-sort-compare)` 警告，分别位于 `scripts/docker-opcua-lab.mjs` 的实际质量集合与汇总质量集合排序。随后执行 `node --test scripts/docker-opcua-lab.cases.mjs`，16 项中 15 项通过、1 项失败；失败断言期望“液位样本未覆盖 GOOD、UNCERTAIN、BAD”，实际收到“Gateway 汇总证据与实际采样记录不一致”。PowerShell 在首项失败后抛出异常，后续 OPC UA 协议、Gateway 类型、正式 Vite+、中文、文档和 Git 检查均未执行。
- **根因**：测试夹具每六批循环一次，液位质量序列为 GOOD、GOOD、UNCERTAIN、BAD、GOOD、GOOD；18 批中第 3、9、15 批（数组索引 2、8、14）均为 UNCERTAIN。失败测试只把索引 2 改为 GOOD，却把汇总质量数组改为不含 UNCERTAIN 的两项。其余两批仍真实包含 UNCERTAIN，因此生产验证器正确通过质量覆盖检查，并在后续汇总一致性检查处拒绝；错误在测试夹具未完整移除循环质量，不在已证明的生产采集逻辑。
- **最小修复**：测试先证明只替换一个 UNCERTAIN 样本时其余样本仍能通过；负向夹具随后遍历全部 18 批，将每一个 UNCERTAIN 液位样本改为 GOOD，并断言恰好替换 3 个，再验证质量覆盖门禁拒绝。增加汇总质量包含非字符串元素的拒绝断言。Runner 和 Gateway 对字符串集合/字段统一使用显式 UTF-16 码元比较器，保持 JavaScript 默认字典序；Runner 先验证汇总质量数组元素均为字符串，再排序比较，不通过隐式类型转换接受非法值。
- **防复发**：循环型协议夹具修改某种周期状态时，必须遍历完整采样窗口并断言实际修改数量；仅修改第一次出现不能证明状态已从完整窗口移除。测试应分别覆盖“部分替换仍保留状态”和“全部替换后状态缺失”。字符串集合、对象字段键排序使用显式比较器，且对外部/JSON 数组先验证元素类型。
- **验证边界**：上述 15/16 和两条 Vite+ 警告是修复前 Windows 证据。当前补丁新增完整周期替换、部分替换正向回归、非法汇总元素拒绝及排序修复；尚未在 Windows 重新运行 16 项 Node 测试、OPC UA 真实协议、Gateway 类型检查、Vite+ 零警告、中文、文档或 Git 差异检查。没有运行 Docker，也没有创建或清理任何容器、网络或卷。PR #267 保持 Draft、Assignee `adui-dev`，不连接真实 PLC/DCS、不开放设备写入或生产上行。

> **2026-12-03 · Windows 复验关闭**：维护者 Windows 在 HEAD `4f23b0ea` 重新执行 Docker Runner 测试 16/16；`vp check --fix` 后正式 `vp check` 为 637 个文件格式正确、463 个受检文件零警告/Lint/TypeScript 错误；Gateway TypeScript、OPC UA 真实协议 1/1、中文 492 文件、Markdown 105 份及 `git diff --check` 全部通过。完整周期质量缺口夹具和显式字符串比较器问题关闭。

### E-210 · 多来源 Host 预分配结果数组触发 no-new-array（A9-04，待 Windows 复验）

- **维护者 Windows 实测**：A9-04 首轮日志中，pnpm run test:gateway 为 82 项、80 通过、0 失败、2 跳过；Gateway 类型检查通过；OPC UA 真实协议 1/1、Docker Runner 静态测试 16/16、中文 498 文件、Markdown 105 份及 Git 差异检查通过。vp check --fix 完成格式化后仍报告 unicorn(no-new-array) 一条警告，定位 apps/gateway/src/acquisition-host.ts 的 new Array<GatewayAcquisitionHostResult>(this.runners.length)；随后普通 vp check 再次确认 643 个文件格式正确、469 个受检文件零错误但一条警告。真实 Docker Engine 29.10.1 / Compose 5.8.1 专项完成 18 次 OPC UA 只读读取、72 个 Tag 样本、质量覆盖、两个容器退出码 0 及容器/网络清理。该日志未单独打印本机 git rev-parse HEAD；推送记录显示分支由 e6d33c1f 更新至 a4282d84，故不把它描述为显式 SHA 绑定的本机 HEAD 证明。
- **根因**：多来源 Host 为按来源索引收集并发结果，使用单参数 new Array(length) 预分配数组；仓库 unicorn(no-new-array) 规则禁止这种写法。这里不需要稀疏数组，也不需要预先设置长度；所有 worker 完成后才冻结并返回结果。
- **最小修复**：使用 const results: GatewayAcquisitionHostResult[] = []，继续按原来源索引写入 results[index]。不改变 worker 数量、并发预算、运行顺序、来源隔离或返回排序；在现有并发预算测试中增加长度及 Object.keys 连续索引断言，证明返回数组稠密且顺序稳定。不禁用 Lint，不改变业务逻辑。
- **防复发**：普通结果收集优先使用数组字面量和受控索引写入；仅在确实需要稀疏数组语义时才显式构造空位，并遵守 E-129 的稀疏数组测试约束。新增 Array 构造器时必须执行实际 Vite+，不能把 vp check --fix 的格式化完成当成零警告通过。
- **验证边界**：上述 Windows 测试与 Docker 证据均为修复前记录。修复提交后的 Gateway 回归、Gateway 类型检查、Vite+ 零警告、文档与 Git 差异门禁仍待维护者在最新 HEAD 执行；未将旧 Docker 日志冒充修复后复验。
- **证据**：维护者 2026-12-03 上传的 Windows 日志、A9-04 分支 feat/a9-multiprotocol-runner、apps/gateway/src/acquisition-host.ts、apps/gateway/test/acquisition-host.cases.mjs、docs/VALIDATION.md。

> 2026-12-03 · E-210 Windows 复验关闭：维护者在 5909d499 对应的 Windows 工作区实际运行 Gateway 82 项（80 通过、2 跳过、0 失败）、Gateway TypeScript 检查、Vite+（643 个文件格式正确、469 个受检文件零警告/Lint/类型错误）、docs:check（105 份 Markdown）及 git diff --check，全部退出码为 0。此前 unicorn(no-new-array) 警告已关闭；两个跳过项分别为 Windows 信号退出与周期 freshness，不能计入通过。格式化未产生工作区差异，工作区干净，无需额外格式提交。此前 Docker 18 次读取/72 样本证据仍来自数组初始化修复前的 Windows 运行记录，本轮未在 5909d499 重跑 Docker；E-210 仅为 Lint 警告修复，不将历史 Docker 证据冒充最新提交复验。

### E-211 · Gateway 测试入口扩展后共享配置断言未同步（PR #269，待 Windows 复验）

- **维护者 Windows 实测（2026-12-05）**：首次仅 fetch，实际 HEAD 为 526445d3，不能视为 A9-05 复验。随后 git pull --ff-only 快进至 73b5dbb4；pnpm 12.23.0 正式生成锁文件及 frozen install 均成功，供应链检查通过，安装新增 1 个包、移除 19 个包，依赖目录检查为 16 个清单、57 项 Catalog。ready 在 scripts/check-shared-config.mjs:74 的 test:gateway 精确比较处失败，退出码 1；git diff --check 通过。后续真实 TCP、Gateway、Vite+、文档、Docker 均未执行。
- **根因**：A9-04 增加 acquisition-runner、acquisition-host、adapter-registry 三个测试文件，A9-05 再加入 modbus-driver 测试文件，根 package.json 已更新，但共享配置检查器仍要求旧的五个测试文件，导致受检入口与断言漂移。
- **最小修复（b9cb7b5d）**：同步 test:gateway 的九个测试文件及原 Core 构建前置命令，保持严格全字符串比较；新增 Modbus fixture/protocol 命令精确断言，以及 ready 内两项专项、Docker 测试入口和 ready 内 Docker 测试的存在断言。Docker 测试文件按完整参数检查，避免仅匹配相似路径。未改变协议实现、业务逻辑、实际执行脚本、依赖或安全边界。
- **局部验证**：协作容器 Node.js 22.16.0 使用实际 Gateway 命令、Modbus 命令和相关 ready/Docker 子链夹具执行旧断言及新断言片段，17/17 通过，零失败、零跳过；覆盖旧断言拒绝、完整入口通过、逐个删除九个 Gateway 测试文件、删除两项 Modbus 入口或 ready 调用、Docker 路径遗漏/相似路径、ready 遗漏 Docker。独立探针语法检查通过。另按远端 package.json 核对所有实际断言目标。容器无法解析 GitHub 域名，未安装固定 pnpm/Vite+，未执行完整 config:check 或 Windows ready。
- **防复发**：修改 package.json 测试脚本时必须同步搜索 scripts/check-shared-config.mjs 中的精确断言及 ready 专项调用，先执行 config:check，再执行完整质量链；新增测试不得通过删减原有断言绕过。锁文件须审阅本地正式生成的差异并提交，不得将包数量变化直接当作串口依赖图已核验。E-211 尚待最新提交 Windows 复验关闭。

> 2026-12-05 · E-211 共享配置专项复验：维护者 Windows 从 73b5dbb4 快进到 0a577882 后，独立 config:check 和 ready 内 config:check 均通过，11 个 TSConfig 消费端，依赖目录仍为 16 个清单、57 项 Catalog。E-211 的旧断言阻塞已关闭；完整 ready 因后续格式和类型问题未通过，详见 E-212。

### E-212 · Modbus CommonJS 导入与 NodeNext 类型不匹配、测试原型方法警告及累计格式问题（PR #269）

- **Windows 实测**：0a577882 上共享配置、依赖、环境、中文（512 个文件）、中文检查回归 2/2、Prisma 8 离线生成、专项 37/37、CLI 4/4 以及 Core Node 构建均通过；ready 在 Vite+ 格式检查处退出 1，共 11 个文件。随后 vp check --fix 完成格式化，481 个受检文件出现 TS2709、TS2351 两个错误，以及 no-redundant-type-constituents、unbound-method 两个警告。后续 Gateway 类型检查、真实协议、Docker 及完整 ready 未执行完成。
- **根因**：固定 modbus-serial@8.0.25 的 CommonJS 入口实际同时设置 module.exports 构造器和 default 别名，但声明入口为 export default ModbusRTU；NodeNext 将 ESM 默认导入解析为模块命名空间类型，直接作为类类型或 new 表达式产生错误。异常隔离测试直接提取 Runner.prototype.run 触发 unbound-method。累计候选未经过正式 Vite+ 格式检查。
- **最小修复**：使用固定上游声明及运行时共同提供的 default 构造器，并使用 InstanceType 推导实例，不使用 any、双重断言或调整 TSConfig。通过类型化属性描述符保存原型方法，以实际接收者调用并保留 finally 恢复；额外断言两个来源均被执行。保留所有只读、资源回收及负向测试门禁。
- **局部验证边界**：协作容器 Node 22.16.0 与 TypeScript 5.8.3 使用等价最小 CommonJS 导出和声明夹具复现旧 TS2709/TS2351，新构造类型通过 NodeNext 类型检查及真实 Node 构造探针；独立原型描述符、接收者及恢复探针 2/2 通过。未使用项目固定 TypeScript 6、pnpm 12.23.0 或 Vite+，未运行完整 Gateway 或真实 Modbus TCP。远端仅整理直接修改文件的明显格式，余下格式以维护者实际 vp check --fix 结果为准；不得宣称全仓格式通过。
- **防复发**：新增 CommonJS 包前同时核对固定发布版本 package.json、运行时导出、声明及项目 NodeNext 配置；使用真实固定版本进行类型和运行时探针，不以其他模块解析方式替代。原型方法测试需显式保留接收者及恢复。阶段验收前必须执行实际 Vite+ 格式与零警告检查，不把格式化完成等同于检查通过。E-212 待 Windows 复验。

> 2026-12-05 · E-212 Windows 复验关闭：维护者从 0a577882 快进至 b04c22ae，vp check --fix 和 ready 中的正式 vp check 均报告 481 个受检文件零警告、Lint、TypeScript 错误；正式检查 658 个文件格式正确，Web、Server、Gateway TypeScript 均通过。维护者随后在 8db99f21 提交并推送 10 个文件的格式及正式锁文件更新。远端核验两个 Modbus importer 均为 8.0.25，serialport optional override 存在，串口依赖图已经移除。E-212 的格式及类型检查阻塞关闭，不代表真实协议或完整 ready 通过。

### E-213 · 隔离网关 NestJS 装配单测超时（PR #269，原因待诊断）

- **维护者 Windows 实测**：b04c22ae 对应本地格式化及锁文件工作区中，Vitest 5.1.1 全量 84 个测试文件、999 项测试，83 文件及 998 项通过；apps/server/src/gateway-lab/local-gateway-lab.module.spec.ts 唯一用例超出默认 5000ms 限制，日志显示用例耗时 11244ms，全量耗时 23.91s。ready 因此退出 1，后续 Gateway、Modbus、Docker 等专项未执行。
- **事实边界**：远端 8db99f21 与 PR #269 基准 fb3b18de 的该测试、模块、接收器以及根 Vitest 配置 Blob 完全一致。模块仅注册固定接收器，不启动采集进程或外部连接。现有超时堆栈指向测试入口，没有 compile、init、close 各阶段耗时，不能确定并行资源争用、生命周期等待或其他原因；不能认定为 Modbus Driver 缺陷，也不能认定为偶发而关闭。
- **诊断与防复发**：保留原 5000ms 默认超时、所有断言和全量 ready 门禁；先使用 vp test run apps/server/src/gateway-lab/local-gateway-lab.module.spec.ts 独立复验。若独立仍失败，保留完整日志并定位 compile/init/close；若独立通过，仍须执行完整 ready 检查并行条件下是否复现。不得先行提高超时、加入重试、跳过测试或修改接收器安全语义。本轮仅补录证据，不宣告修复；E-213 待复验。

> 2026-12-05 · E-213 验收阻塞关闭：维护者快进至 bc56e960 后，隔离网关模块定向测试 1/1、193ms；完整 Vitest 84/84 文件、999/999 测试通过，同一用例 437ms，未放宽 5000ms 超时或修改模块代码。原超时在本轮未复现，不能断言具体根因已确定。

### E-214 · Modbus 协议负向测试报文过短及清理顺序导致挂起（PR #269，待 Windows 复验）

- **Windows 实测**：bc56e960 的 ready 已通过 Vite+（658 个格式文件、481 个受检文件零警告错误）、各端类型检查、Vitest 999/999、报警 Lab 5/5、Gateway 原生测试 85 通过/2 跳过/0 失败（含 Modbus Driver 3/3）、OPC UA fixture 7/7、真实协议 1/1、Modbus fixture 2/2。Modbus 独立协议首项报 TCP Connection Timed Out，第二项报模拟器启动失败；文件持续约 858 秒后由维护者中断，报告两项失败、一项取消。未取得后续 ready 或 Docker 实测。
- **已确认源码缺陷**：固定上游 v8.0.25 的 index.js 以 2 + data.length 构造自定义 RTU 请求，再附加两个 CRC 字节；servers/servertcp.js 拒绝小于六字节的内部请求。原 customFunction(8, []) 仅四字节，不能取得预期异常码 01。apis/connection.js 会将提前设置的事务超时复制到 TcpPort 的 Socket 超时；ports/tcpport.js 的 close 等待 Socket close 或 timeout 回调。测试 finally 若先等待 client.close 并失败或挂起，simulator.close 将被跳过。固定 index.js 的 destroy 会取消事务计时器、调用底层 destroy 并同步完成回调；ServerTCP.close 会销毁所有已接受的 Socket。未取得原失败的逐功能码日志，不能证明 FC08 或清理竞态是所有失败的唯一原因，第二项启动失败也未取得 EADDRINUSE 证据。
- **最小修复**：仅修改独立协议测试，FC08 使用完整子功能 0 请求，增加 FC43 未授权设备标识读取的异常码 01 断言；原六项写入、四项非法地址和状态不变断言全部保留，逐项标注功能码。连接前仅设置 TCP 1500ms，连接后再设置原事务 500ms 或 150ms，避免两种超时竞争；统一 finally 嵌套 client.destroy 与 simulator.close，每个原生测试增加 10000ms 超时门禁（非全局 Vitest 超时修改）。错误 Unit ID 后同连接恢复正确 ID 并读成功；新增故意异常后的固定端口重新监听测试。不修改生产 Driver、模拟器、依赖、固定端口或安全契约。
- **局部验证**：协作容器 Node 22.16.0 对候选协议文件 node --check 通过；抽取相同生命周期辅助函数，使用真实本机 TCP Server/Socket 及替身客户端的四项独立探针（正常、业务异常、销毁异常、连接异常后重新监听）4/4。容器无法解析 npm Registry，未安装 modbus-serial@8.0.25，未执行真实 Modbus 协议或正式 Vite+；四项探针不等同于仓库三项协议测试。待 Windows 定向、完整 ready 和真实 Docker 验收。
- **防复发**：按固定上游版本检查报文最小长度、异常码、事务超时与 Socket 超时和关闭回调语义；测试失败后仍须确认每个资源回收，不得让先前清理失败阻断后续清理。不能接受超时替代异常码 01，也不能将测试超时门禁视为所有底层资源一定关闭的证明。

> 2026-12-05 · E-214 Windows 复验关闭：a08af853 的真实 Modbus 协议定向与 ready 内均 3/3（612.0363ms、634.8103ms），无失败、取消或跳过；写入及未授权功能码拒绝、错误 Unit ID 恢复、异常后端口重用通过。完整 ready 与真实 Docker 18 批/72 样本、双容器退出 0、无资源残留通过。原挂起未复现，唯一根因未证实。

### E-215 · MQTT 新增传递依赖命中 ws 高危漏洞（PR #270，待 Windows 复验）

- **维护者实测**：维护者 Windows 使用 pnpm 12.23.0 正式生成锁文件，供应链策略检查 889/889，冻结安装成功；新增 32 个包，保留两项既有废弃依赖警告。随后 `pnpm audit --prod` 报告 1 个高危漏洞 GHSA-37g9-w4hg-h9qr（CVE-2026-140009），两条生产路径为 Gateway / MQTT Simulator → mqtt → ws，命令链中断。维护者另行执行 `vp check --fix`，481 个受检文件零警告、Lint、类型错误，将正式锁文件和 REQUIREMENTS 格式化提交并推送至 `4295c7857c6a1abba29773f47e7dce8b8122dca8`。本次日志未证明独立 deps:check、config:check、docs:check 或 git diff --check 已完成。
- **根因**：MQTT.js 自身固定为 5.17.0 不代表整个生产依赖图安全；其 ws 范围仍允许锁文件既有 8.22.1。GitHub 公告确认该版本存在自动 Pong 响应积累导致的内存耗尽风险。供应链策略通过、冻结安装成功与安全审计通过是不同门禁。
- **最小修复候选**：远端锁文件确认 mqtt@5.17.0 及其他工具链路径解析为 ws@8.22.1。上游 MQTT.js 固定 Manifest 声明 ws 为 ^8.18.3；官方安全公告确认 8.x 修复下限为 8.23.0，ws 8.23.1 已于 2026-11-27 发布并包含后续补丁。根 workspace 新增 `"ws@8": "8.23.1"` 精确覆盖，范围限 8.x，不改变 MQTT Catalog、消费端 Manifest 或其他主版本；不新增审计忽略、不调整发布年龄、信任策略、构建许可。原锁文件保留，必须由维护者使用固定 pnpm 12.23.0 正式重生并审阅所有 ws 路径，确认旧受影响版本不再解析，再执行冻结安装、生产及全量审计、依赖与共享配置、Vite+、文档及 Git 差异门禁。覆盖项待上游安全依赖及锁文件收敛后再评估移除。
- **防复发**：引入依赖时须检查实际解析后的生产及完整依赖图；新增版本覆盖必须限定范围、核对上游兼容性及固定版本公告，不以放宽审计或仅测试未触发的协议路径替代修补；锁文件只由固定 pnpm 生成。保留失败日志，复验后再关闭。
- **证据与边界**：[官方公告](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)、[MQTT.js 固定 Manifest](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/package.json)、[ws 8.23.1](https://github.com/websockets/ws/releases/tag/8.23.1)、维护者 Windows 日志及 PR #270。当前仅修复候选配置，未执行修复后真实安装、审计或正式 Vite+，E-215 待 Windows 复验；PR #270 保持 Draft、Assignee adui-dev，未授权合并。未实现 Broker、发布端或 Driver，暂不推进 A9-06b；不修改 main、不连接真实 PLC/DCS、不开放设备写入或生产可信上行。

> 2026-12-05 · E-215 Windows 复验关闭：维护者 Windows 从 687039c3 快进后，pnpm 12.23.0 正式更新锁文件（23 行新增、22 行删除），供应链策略和冻结安装通过；pnpm -r why ws 显示仅 ws@8.23.1，生产依赖审计未发现已知漏洞。全量审计报告 24 项（1 critical、21 high、1 moderate、1 low），中断后续检查；维护者独立执行 vp check --fix，481 个受检文件零警告、Lint、类型错误，并推送仅含正式锁文件的 3086a75ab87726e30451e843393b2bad97b8a1d5。远端锁文件确认 ws@8.22.1 不再解析，E-215 的原 ws 漏洞关闭；A9-06a 全量门禁未通过，deps:check、config:check、docs:check 和 git diff --check 未取得本轮证据。

### E-216 · 全量依赖审计发现既有工具链传递漏洞（PR #270，待复验）

- **维护者实测**：全量审计实际 24 项，生产依赖审计无已知漏洞。E-216：全量审计集中于 cross-spawn@7.0.6（3 项，修复下限 7.1.1）、minimatch@11.0.9（1 项，修复下限 11.0.10）及 tar@7.5.23（20 项，全部修复下限至少 8.0.2）。根 workspace 仅新增 `"cross-spawn@7": "7.1.2"` 与 `"minimatch@11": "11.0.10"` 固定同主版本覆盖，保留 ws 覆盖。cross-spawn 7.1.2 包含 7.1.1 安全修复及 Windows PATH 批处理回归修复，符合 execa 的 ^7.0.6；minimatch 11.0.10 为补丁版本，Nest CLI 原精确 11.0.9 也会受覆盖影响，须实际验证 CLI。正式锁文件保留由固定 pnpm 重生，不降低发布年龄、安装许可、审计或信任策略。
- **风险与根因**：tar 独立阻塞：远端解析链为 prisma@8.0.0-rc.35 → @prisma/compute-sdk@0.43.0 → @vercel/nft@1.11.12 → @mapbox/node-pre-gyp@2.0.3 → tar@7.5.23。已核对固定上游 node-pre-gyp Manifest（tar ^7.4.0）、install.js 的 Node 流 pipe/close/error 和 package.js 的 tar.create 回调；tar 8.1.2 的 CHANGELOG 明确移除 Node 流、回调，改用 Promise 与 Web Stream。已核查 node-pre-gyp 最新稳定 GitHub 发行仍为 2.0.3、其 master 2.0.4-pre.0 仍声明 tar 7，nft 最新 1.11.20 及主分支仍引用 node-pre-gyp 2.x（主分支 Manifest）。因此不得将 tar 7 强制覆盖为 8，不删除必要依赖或伪造安全审计结果。后续独立评审可兼容的上游版本或经过真实安装/归档回归的受控补丁，并验证 Prisma 离线生成、CLI、服务端构建与全量审计；本轮未解决 tar 风险。
- **防复发**：逐项核对实际解析链和上游版本范围；精确覆盖同主版本也须复验；跨主版本先检查 API、Node 版本、流和回调契约，不能只看审计结果。不得以仅生产审计通过作为全量审计通过，不添加忽略或禁用安全门禁。
- **证据**：[cross-spawn 7.1.2](https://github.com/moxystudio/node-cross-spawn/releases/tag/v7.1.2)、[minimatch 公告](https://github.com/isaacs/minimatch/security/advisories/GHSA-3924-r96c-gp9w)、[tar 8 变更](https://github.com/isaacs/node-tar/blob/v8.1.2/CHANGELOG.md)、[node-pre-gyp 固定 Manifest](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/package.json)、[安装实现](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/lib/install.js)、[打包实现](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/lib/package.js)、[tar 安全公告](https://github.com/advisories/GHSA-7c32-79xj-j3jp)。
- **验收边界**：E-216 保持开放；两项覆盖仅为候选，未执行修复后实际安装或审计，不推断剩余漏洞数为实测。PR #270 保持 Draft、Assignee adui-dev，暂不进入 A9-06b，不修改 main、数据库、工业写入、真实设备或生产可信上行。

> 2026-12-05 · E-216 Windows 第三轮复验：维护者 Windows 从 b467b62a 快进，pnpm 12.23.0 正式重生锁文件（12 行新增、10 行删除），供应链策略和冻结安装通过。递归依赖路径各仅一个版本：ws 8.23.1、cross-spawn 7.1.2、minimatch 11.0.10、tar 7.5.23；生产审计无已知漏洞。依赖目录 17 个清单/58 项 Catalog、共享配置 11 个消费端、Prisma 离线契约生成（存储指纹不变，databaseAccessed=false）、CLI 4/4、Vite+ 481 个受检文件零警告错误、NestJS 构建、107 份 Markdown、Git 差异均通过。全量审计仍有 tar 20 项（19 high、1 moderate），cross-spawn 与 minimatch 公告不再出现；维护者推送仅含正式锁文件的 490afb4050c920238e4273afe288c67fd78d12ae，远端解析图核对一致。

**tar 最小兼容补丁候选**：在未找到兼容 tar 8 的 node-pre-gyp 正式版本时，选择受控临时补丁，而非无条件跨主版本覆盖。固定仅 @mapbox/node-pre-gyp@2.0.3 的 tar 边为 8.1.2（官方 2026-12-03 发行，Node >=22，项目固定 Node 24.18.0），不改变 Prisma、NestJS、MQTT 或数据库依赖版本。根 patchedDependencies 绑定精确 node-pre-gyp 2.0.3，补丁只迁移 lib/install.js、lib/package.js：本地/HTTP/认证 S3 输入流改用 tar 8 input 与 Promise，保留 strip:1、启用严格提取、finally 销毁输入，等待解包完成后回调；本地 file URL 使用 fileURLToPath，支持 Windows 路径及空格；打包移除旧回调参数，等待 tar.create Promise。原 testpackage.js 的 file 形式和 onentry 别名符合 tar 8 文档，保持不变。不修改默认路径安全规则，不启用 preservePaths、构建回退、依赖审计忽略或发布年龄豁免；补丁源代码许可证 BSD-3-Clause，随官方兼容版本到来重新审查并移除。

**防复发与验证**：新增 test:deps:archive，沿实际 Prisma/compute/nft/node-pre-gyp/tar 依赖解析路径核对精确版本，使用临时目录、文本占位 .node 文件（不加载或执行）、本地 file URL 与仅 127.0.0.1 动态端口 HTTP，验证实际 package/install、内容一致、坏归档拒绝与资源回收；子进程仅继承基础环境，不继承代理、数据库或凭据。并入 ready 及共享配置检查。Docker 现有安装阶段均 COPY . .，dockerignore 未排除该补丁，仍须在阶段集成时实际核对过滤安装和镜像构建。

**证据**：[tar 8.1.2](https://github.com/isaacs/node-tar/releases/tag/v8.1.2)、[迁移文档](https://github.com/isaacs/node-tar/blob/v8.1.2/README.md#migration-from-version-7)、[node-pre-gyp 2.0.3 安装源码](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/lib/install.js)、[打包源码](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/lib/package.js)、[pnpm 补丁规范](https://pnpm.io/cli/patch)。

**边界**：当前补丁基于固定上游 Git Blob 51839cc88eb07eaf57b484f52032f65abe0a50f9 / 5a8a759affc327d8aa3db9bdbe2a19b004e14939 的精确行锚点生成，6 个修改块重建一致；协作容器无法解析 npm Registry 且无固定 pnpm，不声称已应用实际 npm 包补丁、完成真实归档、审计或 Vite+。保留维护者正式锁文件，由 pnpm 12.23.0 重新生成；新版本和补丁必须共同通过实际安装。S3 认证分支及真实原生二进制加载未实测。E-216 待完整安全复验，PR #270 Draft、Assignee adui-dev，暂不进入 A9-06b，不合并、不修改 main、不连接真实设备、不开放设备写入或生产可信上行。

> 2026-12-05 · E-216 Windows 正式复验关闭：维护者 Windows 在 108af302 基础上使用 pnpm 12.23.0 正式重生锁文件（11 行新增、41 行删除）、通过供应链策略与冻结安装；`pnpm -r why tar` 仅解析 tar 8.1.2，真实归档专项 2/2（1119.3938ms），生产及全量审计均无已知漏洞。依赖目录 17 个清单/58 项 Catalog、共享配置 11 个消费端、中文文案 513 个文件、Prisma 8 离线契约生成（存储指纹不变，databaseAccessed=false）、CLI 4/4、Vite+ 482 个受检文件零警告错误、NestJS 构建、107 份 Markdown 与 Git 差异检查通过。维护者提交 70e74dfb3db8d6289592756ef732abf20e2636c9；按维护者授权，PR #270 已 Squash 合入 `feat/a9-multiprotocol-runner`（282aa65f815471f85d1f21efaf7a53ca3ccf08b8），合并树与验收 HEAD 一致。E-216 在上述范围内关闭；认证 S3、真实原生二进制加载和 Docker 过滤安装仍未实测，精确补丁继续保留并跟踪上游。

后续镜像构建须单独检查基础镜像声明的 VOLUME；MQTT Broker 启动候选强制临时目录及数据/日志目录为 tmpfs。禁止将 npm audit 通过推断为镜像漏洞已关闭或真实协议已验收。

### E-217 · MQTT 模拟发布端 finally 中抛出关闭异常（PR #271，E-087/E-107/E-152 同类复发，待 Windows 复验）

- **维护者实测**：维护者 Windows 在 PR #271 初始 HEAD e06fed32 执行 MQTT fixture 4/4（78.0713ms）、共享配置 11 个 TSConfig 消费端、中文文案 518 个文件、文档 107 份及 Git 差异检查均通过；Vite+ 486 个受检文件，0 错误但 1 条 eslint(no-unsafe-finally) 警告，格式化完成，提交 2f119b25d01764de2a92dad826ab965b33c119b3 包含两份 MQTT fixture 与 REQUIREMENTS 格式修改。命令退出码 0 不能视为零警告验收通过。
- **根因与最小修复**：E-217（E-087/E-107/E-152 同类复发）：原 publisher.mjs 在 finally 内抛出关闭异常，可能覆盖原始发布故障。保留原公开入口、固定 profile、MQTT 配置、遥测帧、序号与三秒门限，分离内部 publisher-session.mjs 以便在无网络环境测试实际生命周期；分别记录运行、关闭、强制释放的固定中文脱敏故障，先尝试关闭和必要的强制销毁，finally 只移除事件与取消监听，最后在普通控制流抛出单项故障或按发生顺序聚合为 AggregateError；主动停止且关闭正常时不报错。不得通过关闭 Lint 规则消除警告，不回显第三方原始异常。
- **防复发**：异步运行与清理失败分别记录，最终普通控制流统一传播；新增或修改生命周期必须验证主故障与清理故障同时发生、关闭超时及监听回收。不能仅执行成功路径或依据退出码判断 Vite+ 零警告。
- **实测与边界**：协作容器 Node.js 22.16.0：候选 publisher.mjs、publisher-session.mjs、publisher.cases.mjs 与既有 fixture.mjs 的本地 Git Blob SHA 分别为 8ea4ac03a50aa317857cdc192b6a1cc365a592fe、d594e81428f9b1fe24bdc7415ac0f7db96ef7331、11083847b00f0c3675c0c993587135e495a82bb1、f45797c63d226f6db8b7670ec8e4957a5be963f3，与远端候选一致。三份修改或新增代码 node --check 通过；实际执行 node --test apps/mqtt-simulator/test/publisher.cases.mjs，8/8、0 失败/取消/跳过，总计 3064.129316ms，包含等待连接取消、发布取消、断开、发布失败、单独关闭失败、双重失败、三重失败及关闭挂起 3000ms 门限，逐项检查关闭调用和监听移除。新增 test:mqtt:publisher 接入 ready 与共享配置。替身不建立真实 MQTT 连接，未运行固定 pnpm/Vite+ 或真实 Broker，E-217 待维护者 Windows 复验；不修改依赖或锁文件，不合并 PR #271，不接入真实设备及生产。

> 2026-12-05 · E-217 Windows 复验关闭：维护者 Windows 从 2f119b25 快进至 41d74350，MQTT fixture 4/4（75.3783ms）、发布端生命周期 8/8（3083.7367ms，其中关闭挂起门限 3001.9776ms）、共享配置 11 个 TSConfig 消费端、中文文案 520 个文件、Vite+ 488 个受检文件零警告错误、107 份 Markdown 与 Git 差异检查均通过。维护者最终提交 e07a8ad233cbfc9390abc2e6fd0a1c2b09dcef5f，仅发布端测试文件格式变化；按明确授权，PR #271 已 Squash 合入 feat/a9-multiprotocol-runner，提交 4ae4e2ca58ace37adacfe659142c7860ace67fe6，验收与合并文件树一致。E-217 关闭，A9-06b1 静态及替身生命周期验收完成；真实 MQTT、Broker 镜像风险、ACL 与容器尚未验收，PR #268 仍 Draft，main 未修改。

后续 MQTT 安全证据须区分协议订阅确认和消息读授权，不能用 SUBACK 证明 ACL 已实施；镜像扫描器退出成功也不能代替扫描报告审阅或实际隔离运行证据。

### E-218 · MQTT.js 发布与订阅回调形状不能代替实际协议确认（A9-06d2a，协作局部回归通过）

- **候选阶段发现**：ACL 探针本地第一版把成功 publish 回调的第二参数直接当成 PUBACK，并把订阅拒绝的错误对象 code 当作必备字段；早期 SDK 替身也采用这两个未经核对的假设。未提交该第一版，未声称真实 Broker 验收。
- **固定源码根因**：MQTT.js v5.17.0 的 [ACK 处理](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/handlers/ack.ts) 成功发布经 client 的 _removeOutgoingAndStoreMessage 调用 [Store.del](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/store.ts)，回调第二参数是被删除的原始存储报文（PUBLISH）；拒绝订阅由 [client.ts](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/client.ts) 包装为 [ErrorWithSubackPacket](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/shared.ts)，提供 packet 而不保证 code。
- **修正**：只在实验探针内捕获实际 packetsend/packetreceive 的 PUBLISH 与 PUBACK，核对消息 ID、固定 Topic、载荷和 QoS，确认拒绝码与回调一致；SUBACK 拒绝使用原始确认及 error.packet，不把 SDK 错误或超时视为 Broker 拒绝。替身模拟成功回调原 PUBLISH、订阅错误含 packet 无 code，并覆盖缺少实际 PUBACK、错消息 ID、错误口令被接受等负例。不修改生产 Driver、SDK 或锁文件。
- **防复发**：协议验收应先查固定版本实际调用链、回调错误类型和报文事件顺序，而非依赖方法名或替身的理想化返回值；网络权限必须有对应 Broker 响应及实际授权/未授权数据交付证据。
- **局部实测与边界**：最终源码 Blob 28eaa24cda66fb7e67a8614a22b78c40e21d9800、测试 5d1500656b6efc829b752a82fc0f565332af29f1 与实际本地文件一致。Node.js 22.16.0 执行 ACL 替身及外部日志复核共 13/13（5097.470433ms），无失败、取消或跳过；四份 MJS 语法检查通过。未实际加载 MQTT.js、建立 Broker 网络连接、运行 Docker 或正式 Windows Vite+；E-218 的真实 SDK 复验仍待受控实验。

### E-219 · MQTT Compose 默认秘密目标规范化遗漏及测试未绑定方法（PR #272，待 Windows 复验）

- **维护者实测**：维护者 Windows 从 `7e133c52` 快进至 `88443317`：本机预检 8/8（83.3295ms）、隔离编排 6/6（72.038ms）、共享配置 11 个 TSConfig 消费端、中文文案 543 个文件、109 份 Markdown、Git 差异检查通过；Vite+ 509 个受检文件零错误但三条 typescript(unbound-method) 警告，位置为预检测试中直接传递 fixture.run 的三处。实际 `docker:mqtt:lab:preflight` 到达 mqtt-broker 服务模型校验后报告固定契约不一致并退出 1。格式化提交 `9996af61d59afe51f37d7531edb555a2231bfa3c` 已推送，远端 PR #272 HEAD 核对一致。A9-06d2c1 尚未通过，不以脚本链最终退出码 0 或格式提交说明替代零警告和真实 Docker 证据。
- **根因与证据**：源码复核确认 Docker Compose v5.8.1 使用 compose-go v2.17.0；其 `transform/secrets.go` 的 defaultSecretMount 将短格式 secret 补全为 `{ source, target: "/run/secrets/" + source }`，`transform/defaults.go` 注册该转换，`loader/loader.go` 默认执行 SetDefaultValues。旧预检仅接受 `{ source }`，旧夹具亦缺少明确的默认 target。协作环境以与 9996af61 远端源码一致的旧校验器及基于既有实际 YAML 的规范化夹具复现：四服务加入该默认 target 即首先拒绝 mqtt-broker。该缺陷已确认并与维护者错误吻合，但维护者未提供原始 Compose 模型，不断言它是现场失败的唯一原因。三条未绑定方法警告的原因则由实际 Lint 日志及对象方法声明直接确认。
- **最小修复**：最小修复：fixtureRunner 的 run 改为闭包箭头函数，保留现有三处调用、五项命令断言及全部旧测试。规范化服务秘密时仅将恰好具有 source 与对应 `/run/secrets/<source>` 默认 target 的对象转换为旧等价表示，之后仍进行完整服务深比较；不接受其他路径、跨角色 source、额外 uid/gid/mode、重复或缺失秘密。新增脱敏差异诊断，列出固定期望字段名，对所有未知键仅报告“额外字段”，不回显未知键名、任何配置值、路径、口令、原始 Docker 输出。未改变 Compose、CLI 参数、Broker 拒绝入口、固定隔离门禁、依赖或锁文件。
- **防复发**：规范化模型夹具必须覆盖固定上游实际默认值，而非只复制预期模型；等价转换后继续完整严格比较；诊断只输出可信固定字段名。测试回调无 this 时用箭头函数，避免 E-212 同类警告；必须读取正式 Lint 报告及真实 Compose 结果，不依据替身或退出码推断零警告。
- **实测与边界**：协作环境 Node.js 22.16.0：复制维护者格式化后两份远端源码并用 Git Blob SHA 核对完全一致（旧预检 `457f83ff87bc1b91062fc89699d52f24ffd9b6c9`、旧测试 `d02f3520cb83a55cbe86f871fd2a622c932addb5`），旧测试 8/8 通过，独立补全默认 target 的旧校验器复现 mqtt-broker 拒绝；修复后实际执行 `node --test scripts/docker-mqtt-lab-preflight.cases.mjs` 11/11、0 失败/取消/跳过（68.659498ms）。新增三项覆盖四服务明确默认 target 及混合旧表示、十二组非法秘密配置、仅允许固定字段名的诊断。两份 MJS 语法检查通过；基于既有 YAML 规范化夹具再次验证默认目标通过、错误目标拒绝且诊断 secrets；CLI 额外参数实际退出 1，无 stdout、固定中文 stderr。修复后实际测试字节与 Git Blob 一致：源码 `0de921f2df294b5552ed65328519741adbd2e4d4`、测试 `394c7ee1f99d335e9b2bd316fbe5885df7d83097`。无 Docker、正式 pnpm/Vite+，尚未运行真实 Compose 或正式质量链，不能宣告现场故障已关闭。
- **来源及后续**：固定上游依据：[Compose go.mod](https://github.com/docker/compose/blob/v5.8.1/go.mod)、[compose-go secret 规范化](https://github.com/compose-spec/compose-go/blob/v2.17.0/transform/secrets.go)、[默认值注册](https://github.com/compose-spec/compose-go/blob/v2.17.0/transform/defaults.go)、[加载流程](https://github.com/compose-spec/compose-go/blob/v2.17.0/loader/loader.go)。 仍须维护者 Windows 复验 11/11、编排 6/6、正式 Vite+ 零警告零错误及真实只读 Docker 预检。若仍失败，保留脱敏差异字段诊断，不自动放宽契约或启动容器。E-219 保持待复验；实验 Broker 22 项风险登记、固定启动拒绝、生产安全准入不变，不重复扫描、不生成凭据、不连接现场设备。PR #272 保持 Draft、Assignee adui-dev，不合并。

> **2026-12-05 · E-219 Windows 复验关闭**：维护者 Windows 从 `9996af61` 快进至 `be6c9e76`，MQTT 预检 11/11（81.2527ms）、编排 6/6（73.9537ms）、共享配置 11 个 TSConfig 消费端、中文文案 543 个文件、Vite+ 509 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异检查均通过；实际 Docker 只读预检输出 `PREFLIGHT_PASS`、serviceCount=4、residualResources=false、brokerStarted=false、startupAdmitted=false，退出码 0。单文件纯格式提交 `4868ed468b2f3d5f3b193804302e39e372b15e7f` 已推送，远端 PR #272 HEAD 核对一致。E-219 和 A9-06d2c1 关闭；真实预检证明当时实际 Compose 规范化及项目标签资源查询通过，不代表实际容器隔离、Broker 启动许可或协议验收。

### E-220 · MQTT 会话测试异构元组隐式字符串化（PR #272，待 Windows 复验）

- **现象**：维护者 Windows 在 d96b7e6e 基础上通过会话 10/10、外部日志 9/9、共享配置、中文 545 文件、Markdown 109 份及 Git 差异；Vite+ 511 个受检文件 0 错误、1 条 typescript(no-base-to-string) 警告，随后格式化提交 c9afcb35 已推送。E-220 待零警告复验，不关闭会话质量门禁。
- **根因与修正**：测试数组的异构元组解构可能使 stage 被推断为对象或字符串联合类型；直接与诊断前缀拼接触发 no-base-to-string（同 E-052/E-109）。在进入断言前显式 `assert.ok(typeof stage === "string")` 收窄并验证类型，保留所有已有负向断言；不调用 String(object)、不关闭规则。
- **验证与边界**：维护者旧会话测试 10/10；本次类型收窄修改尚未获得 Windows Vite+ 或会话回归实测，E-220 保持待复验。新增运行时替身测试证据独立记录于 VALIDATION。

> 2026-12-05 · E-220 Windows 复验关闭：维护者从 c9afcb35 快进至 89a0d36b，实际会话 11/11（133.2547ms），Vite+ 两轮均不再报告 no-base-to-string，仅剩 E-221 的四条排序比较器警告；E-220 关闭，整体零警告门禁仍未通过。随后维护者格式化提交 a04818299c9d1c5789fbe2adca7f606043fab6e9 已推送，远端 PR #272 核对一致。

### E-221 · MQTT Docker 资源 ID 集合排序遗漏显式比较器（PR #272，待 Windows 复验）

- **现象**：维护者在 89a0d36b 对应工作区实际执行 vp check --fix 及 vp check，699 个文件格式正确、517 个受检文件零错误但四条 typescript(require-array-sort-compare) 警告。全部位于 scripts/docker-mqtt-lab-runtime.mjs 的 verifyPrepared 与 runningServices 中（格式化后 274、275、395 两处）。最终脚本链退出成功和格式化提交说明不能代替零警告。
- **根因与最小修复**：已验证的字符串 ID 数组调用无参 sort，未遵守显式比较器约束。新增按 UTF-16 码元比较的 compareStringCodeUnits（与现有 OPC UA 实验比较方式一致），本模块六处字符串排序全部显式传入比较器，保持原默认字典序。既有 ID 格式、唯一性、集合深比较、角色白名单、隔离与回收门禁不变，不使用 localeCompare 或关闭 Lint 规则。
- **防复发**：资源清单排序显式使用确定性比较器；比较前保留元素类型与格式校验；同时验证列表顺序变化仍通过、同数量陌生 ID 替换仍拒绝。读取正式 vp check 的警告数而非仅检查退出码。
- **局部实测**：协作容器 Node.js 22.16.0，恢复维护者格式化基准源码 Blob 5285de7ac70c14c2f8489eee75c9a3479214795d 与测试 Blob 68e1b105a2735576675f07493b3d5f42ca918ec4，与远端完全一致，旧测试 12/12。修复后两份 MJS node --check 通过，实际运行 node --test scripts/docker-mqtt-lab-runtime.cases.mjs 13/13（70.358691ms），0 失败、取消、跳过；新测试覆盖逆序资源枚举、正常运行角色核验及相同数量身份漂移拒绝。最终源码 Blob 47970d78754ae0279483f75857ea9ee6379df83c、测试 Blob 2273a0c97f95a1d0999902742d70761fae6b5a53 与本地实测一致。协作环境没有固定 pnpm/Vite+ 或 Docker，正式 Windows 零警告复验及实际停止态验收尚未执行，不关闭 E-221，不启动 Broker，不合并 PR。

> 2026-12-05 · E-221 Windows 复验关闭：维护者在 090497b5 实测运行时 13/13（88.1915ms），Vite+ 699 文件格式通过、517 个受检文件零警告/Lint/类型错误，中文 551 文件、文档 109 份与 Git 差异检查通过；关闭 E-221。实际停止态验收因镜像准备前置条件未满足而未通过，原输出为通用失败，未确认唯一失败阶段。停止态入口补充固定阶段诊断，既有安全门禁不变，详见 VALIDATION；不重复运行已通过的其他专项。

### E-222 · MQTT 停止态回收诊断不充分及前次随机项目具名残留未阻断（PR #272，待实机复验）

- **现象**：维护者在 0a8f14a0 实测停止态相关 14/14、Vite+ 699/517 零警告错误、中文 551、文档 109 及 Git 差异通过，固定四镜像真实构建成功；停止态实验仅报告资源回收未确认、退出 1。
- **已确认代码缺口与边界**：旧清理将各阶段异常压缩为布尔值，不能定位实际容器、网络、残留查询或临时环境文件失败；新的随机项目只查询自身标签和名称，前次随机项目的具名残留可能绕过。原始实机错误及残留数量未获得，不能断言此次失败根因。
- **修正及防复发**：创建前按固定实验名称范围检查容器、网络、卷；发现具名残留立即拒绝，不接管旧项目。当前会话回收的精确 ID、归属、停止状态、删除及删除后确认独立记录固定阶段，继续独立残留与环境文件回收；未知对象保留，禁止强制删除。失败信息仅由固定阶段及固定角色组成，未知诊断不回显。任何回收未确认仍失败。先查询残留，存在残留时不得重复创建实验。
- **验证**：协作 Node 22.16.0 实际四份候选 MJS node --check 通过，准备及停止态测试合计 18/18（111.139451ms），最终 Git Blob 与实测字节一致，详见 VALIDATION。Windows 最新正式质量检查及真实 Docker 回收待复验；E-222 不关闭，不启动 Broker、不合并。

> **2026-12-05 · E-222 Windows 复验关闭**：维护者在 d9f0ca10 格式化工作区实测准备 10/10（91.5607ms）、停止态入口 8/8（75.7775ms）、Vite+ 699 格式文件/517 受检零警告错误、中文 551、文档 109 份及 Git 差异通过；纯格式提交 cdaae5c471b6421433b4a11adf9d9e0f61aa2f56 已推送，远端核对一致。该提交真实实验前具名容器、网络、卷均零残留，停止态运行输出 STOPPED_PREPARATION_PASS、四服务、brokerStarted=false、startupAdmitted=false、resourcesReclaimed=true、placeholdersReclaimed=true，退出码 0。关闭 E-222 的真实停止态回收阻塞，原失败的唯一根因仍未知；不将该证据视为 Windows NTFS 权限、实际容器文件读取、MQTT ACL 或启动准入通过。

### E-223 · MQTT 准备可选参数重复赋值触发 Vite+ 警告（PR #272，待 Windows 复验）

- **现象**：维护者在 45d7318b 上六组专项 64/64 通过；Vite+ 530 个受检文件零错误，但 `scripts/docker-mqtt-lab-prepare.mjs` 第 90 行有 typescript(no-useless-default-assignment) 一条警告，格式提交 5ba457db 已推送。实机 MQTT SESSION_PASS 退出 0 不代表零警告。
- **原因与最小修复**：可选 JSDoc 参数 overridePath 本已允许 undefined，重复默认赋值无效；与 E-149、E-158 同类。只删除 `= undefined`，保留可选 JSDoc、所有调用及运行分支。不改安全门禁、不关闭规则。
- **防复发**：编写或修改 JavaScript 可选参数时以现有 JSDoc 与签名为准，禁止添加冗余 undefined 默认值；Vite+ 输出须核对警告数而非仅退出码。
- **验证状态**：本轮候选修复待维护者运行 prepare 10 项回归和 Windows Vite+ 零警告复验。真实 MQTT 会话验收已通过，不要求仅为此单行等价修改重复启动。

> 2026-12-05 · E-223 Windows 复验关闭：维护者在 77edf4b1 工作区实测 prepare 10/10、Gateway 94 通过/2 跳过/0 失败（联合装配 8/8）、Gateway 类型检查通过；Vite+ 715 个格式文件/533 个受检文件零警告错误、中文 567、Markdown 109、共享配置及 Git 差异通过，格式提交 43c14c5a60e73a5903c9fff86e9d68f9e7f6da20 已推送。关闭冗余默认值警告，不重复已通过的真实 MQTT 会话。

### E-224 · 三协议真实采集日志复核吞掉具体失败类别（PR #272，诊断候选待实机）

- **维护者实测**：维护者 Windows 从 c26cb9f8 快进：外部联合证据 8/8（122.4038ms）、联合生命周期 24/24（312.7897ms）、原 MQTT live 5/5（101.3451ms），无失败、取消或跳过；共享配置 11 个 TSConfig 消费端、中文 577 文件、Vite+ 725 个格式文件与 542 个受检文件零警告/Lint/类型错误、109 份 Markdown、Git 差异检查通过。纯格式提交 7b608ab46dbce7191b91d452c4268378353381a4 第二次推送成功，远端 HEAD 核对一致。实际 `docker:multiprotocol:lab:run --confirm-multiprotocol-session` 输出“三协议联合采集：联合采集日志复核”，进程退出 1。按当时脚本控制流，同次 ACL、探针移除、模拟器及 Gateway 启动、运行中网络成员和转发快照、Gateway 正常退出证据已经到达通过路径；但没有取得完整外部采集证据或最终成功输出。未报告额外回收故障不等于取得独立成功报告，下一次仍须保留残留门禁。A9-06e3b 未关闭，A9-06e3c 不提前启动。
- **已确认缺陷及未证根因**：已确认诊断缺陷：宿主机将 Docker 日志读取、联合校验器拒绝与后置资源快照都归入相同阶段，外层吞掉固定子校验错误，无法区分日志命令失败、额外或缺少日志、JSON 格式、单协议样本、联合汇总或资源漂移。尚无上一次真实日志，不能断言实际根因是第三方 SDK stdout、采样值或 Docker 输出。本轮最小修改仅将日志读取、日志复核、日志后资源复核拆分；联合校验器增加私有错误类型、日志总行数/对象前缀行/空行/其他行分类计数及行号，三协议子错误只传递从固定现有校验器源码审核的精确白名单文本，未知错误统一脱敏；不回显原始日志、实际样本值、未知字段名、命令输出、口令、路径或堆栈。保持原 58 行、54 批、216 样本、12 Tag、3 会话、JSON 紧凑编码、顺序、质量及生命周期严格拒绝；不跳过额外日志、不放宽 ACL、镜像、网络、正常退出及回收门禁，不修改容器镜像或依赖。本轮为诊断修复，不宣告实际采集根因已修复。
- **验证与防复发**：协作容器 Linux Node.js 22.16.0：实际还原新联合校验器，git hash-object 确认为 b389786c6138682b7c8f473e8e410811bd3f0780，与候选 Blob 一致，node --check 通过。使用三个单协议验证函数的独立替身实际执行六项临时诊断探针，6/6（114.950646ms），零失败、取消、跳过，覆盖额外/空行、缺行、畸形 JSON 行号、三协议固定错误、未知异常及冒充诊断脱敏、额外字段与错误汇总仍拒绝。该探针不是完整仓库回归，不具备真实协议或 Docker；仓库新增三项外部证据诊断和一项生命周期诊断候选（累计 11 项及 25 项）尚待维护者 Windows 实测。协作容器不能解析 github.com，不能直接克隆完整仓库，无 Docker 和固定 Vite+ 环境。未运行正式质量链、真实联合实验或本轮真实根因复验。 分离外部命令失败、解析失败、业务证据失败与后置资源失败；以精确白名单、内部错误类型和固定计数传递诊断，未知异常一律脱敏。现场根因仍需下一次实机证据，不以通过替身测试代替。E-224 保持待复验。

> **2026-12-05 · E-224 诊断复验关闭**：维护者 Windows 外部证据 11/11、生命周期 25/25、Vite+ 零警告错误通过，格式提交 e69d9ea8 已核实；真实联合采集明确返回预期 58 行、实际 59 行、对象前缀 58、空行 0、其他 1。E-224 诊断缺陷关闭，实际采集仍失败，详见 E-225。

### E-225 · 联合 Gateway 普通 stdout 与结构化采集证据共享通道（PR #272，候选待实机复验）

- **维护者实测及边界**：维护者 Windows 从 7b608ab4 快进至 67fb32a7 后，外部联合证据 11/11（119.841ms）、联合生命周期 25/25（341.7295ms），均无失败、取消、跳过；中文 577 文件、Vite+ 725 格式文件/542 受检文件零警告及错误、Markdown 109 份、Git 差异检查通过。三文件纯格式提交 e69d9ea8fcf1769c3d4a805da73f1f0f31e65709 已推送且远端核实。再次真实联合采集在日志复核明确拒绝：预期 58 行、实际 59 行、对象前缀 58、空行 0、其他 1；进程退出 1。E-224 脱敏诊断可关闭；尚未解析并独立复核这 58 个对象前缀记录，不能认定三协议已取得完整采样证据。未取得额外一行原始内容，不能确认它具体来自 NodeOPCUA 或其他 SDK。
- **最小修复与防复发**：E-225 候选修复已确认的输出通道设计缺陷：联合 Gateway 原先使用 fd 1 写入结构化证据，同一进程普通 stdout（含第三方诊断及直接写 fd 1）也进入 Docker 证据流，严格行数校验因此存在真实污染路径。本轮仅修改联合镜像 CMD 为固定 `/bin/sh apps/gateway/src/multiprotocol-lab-entry.sh --confirm-multiprotocol-lab`。脚本要求唯一固定确认参数，不接收任意命令或用户输入，按 POSIX 顺序 `3>&1 1>&2` 先将原始容器 stdout 复制为专用证据 fd 3，再将普通 stdout 重定向至 stderr；`exec` 保持进程、退出码和信号传递，不增加常驻监督进程。联合 Gateway 的完整记录写入仅由 fd 1 改为 fd 3，保留全部原有采样、输出及退出语义；其他协议镜像、SDK、依赖、锁文件、原 Compose 和 Broker 22 项固定风险范围不变。预检镜像 Cmd 与实际覆盖入口使用新固定命令，旧直启 Node 的联合 Gateway 镜像拒绝；实际资源快照进一步要求每个容器 Config.Tty=false，防止 stdout/stderr 合流。Docker CLI 官方 logs.go 非 TTY 分流实现（https://github.com/docker/cli/blob/master/cli/command/container/logs.go）与现有宿主 run 的独立 stdout/stderr 管道一致；当前未确认本机 Docker CLI 固定版本实现，必须以新镜像实机验收为准。宿主证据校验器不变，仍要求恰有 58 行、54 批、216 样本、12 Tag、3 会话，不跳过未知行或放宽任何安全、正常退出、回收门禁。
- **局部实际验证**：协作 Linux Node.js 22.16.0 实测：固定 shell 启动脚本 Git Blob 56ed74284e5d141a740871bb568c969b05be7d4f 字节一致，`/bin/sh -n` 通过。实际启动同一脚本和模拟 Node 入口，三种非法参数拒绝且无 stdout，58 条模拟结构化记录全部进入独立 stdout，普通 console.log、process.stdout.write、直接写 fd 1、console.error 四种诊断全部进入 stderr，非零退出码 19 保持、SIGTERM 到达 Node 并按夹具退出 23；六项进程场景均通过。该探针不连接协议模拟器、不运行 Docker、不证明真实 SDK 或采样通过。实际还原预检模块，Git Blob 0174b5fe631aa8ac6c6001fd16640803bbf1072c 一致，node --check 通过；独立 Node 局部替身探针 4/4（92.807377ms），验证新固定命令预检通过且仍拒绝启动、旧 Node 入口拒绝、任意或缺失参数拒绝、Compose TTY 漂移拒绝。完整仓库文件还原受限，新增静态入口回归及生命周期 TTY/旧入口回归未在协作环境完整执行，正式 Windows 预检 11 项、生命周期 26 项、外部证据 11 项、Gateway 类型、Vite+ 与真实联合采集待维护者验收。 真实额外日志来源及新镜像联合采集仍待核实，不改变严格证据契约。

> **2026-12-07 · E-225 实机复验关闭**：维护者提供的 Windows 验收日志：从 e69d9ea8 快进至 05cf1f2c，联合预检 11/11（90.8019ms）、生命周期 26/26（380.0461ms）、外部证据 11/11（124.3864ms），累计 48/48，零失败、取消、跳过；Gateway TypeScript、中文 577 文件、Vite+ 725 个格式文件与 542 个受检文件零警告/Lint/类型错误、Markdown 109 份、Git 差异检查通过。六文件格式提交 f05fd92e25da7963918bccffe75f422193a42fbe 已推送且远端核实。联合 Gateway 镜像按固定 linux/amd64 目标重新构建，22/22，构建 59.6 秒；镜像构建配置摘要 sha256:52ee6931626c700c9c85e1de66722a1c57aa55fc75b4e3ba605c95dfe3ed9411，原五镜像复用。实际联合采集输出 MULTIPROTOCOL_SESSION_PASS：6 服务、3 网络、3 份 Broker 文件验证、同会话 ACL PASS、授权交付 1、越权交付 0、探针移除、运行态网络成员及双栈转发禁用核验通过。三个来源各 18 批/72 样本，合计 54 批/216 样本/12 Tag/3 会话，三种液位质量 BAD/GOOD/UNCERTAIN，所有来源 COMPLETED/CLOSED、未隔离、零重试；Gateway、Broker 及三模拟角色退出码均为 0，资源与秘密回收成功，非生产限定为 true，命令退出 0。E-225 和 A9-06e3b 按实际证据关闭，额外日志原具体来源仍未知；不以该正常运行证明故障隔离或生产准入。

### E-226 · 联合连接故障配置门禁误插入既有断言（候选阶段修正，待正式复验）

- **现象与原因**：候选 Git Tree ca525116 的 `scripts/check-shared-config.mjs` 将新增入口名称及布尔检查误插入既有 `assert.ok` 的额外参数。Node 的该断言只检查第一参数，导致新增故障入口缺失、错误或被放入 ready 时没有被独立拒绝；不能将配置文本包含检查式当作实际门禁。
- **最小修复**：保留原正常采集断言，分别新增精确脚本值的 `assert.equal` 与真实故障入口不得进入 ready 的独立 `assert.ok`。不修改真实执行入口的风险准入。候选阶段原子提交前发现，未曾进入活动分支。
- **局部实测**：Node.js 22.16.0 使用原、新断言片段和独立配置夹具实测 4/4（57.688775ms），覆盖原缺陷复现、正确配置、入口缺失/错误、正常或故障实际实验误入质量链；零失败、取消、跳过。正式 `config:check` 和 Vite+ 仍待 Windows 复验。
- **防复发**：新增检查须拥有独立断言调用、正确参数数量、精确期望值和中文错误；至少复现缺失/漂移/误接入三类负向输入。不得用候选树、片段探针或脚本退出码代替正式仓库验收。

> **2026-12-07 · E-226 Windows 正式配置复验关闭**：维护者 Windows 从 b9a8a020 快进至 37bc8299：联合预检 11/11、生命周期 30/30、外部证据 16/16，累计 57/57，零失败、取消、跳过；Core 构建、Gateway 类型、共享配置 11 个 TSConfig 消费端、中文 578 文件、Vite+ 726 个格式文件/543 个受检文件零警告错误、Markdown 109 份、Git 差异检查通过。四文件格式提交 d6e433189d89eed524ade137fc0633393ff68b2b 已推送并核对远端。固定目标联合 Gateway 镜像实际重新构建成功（22/22，59.7 秒），其余镜像复用。OPC UA、Modbus TCP、MQTT 三次连接故障实验分别返回 MULTIPROTOCOL_CONNECT_FAULT_PASS，宿主退出 0、Gateway 退出 1、故障来源 CONNECT_FAILED 且零批，其余两来源各 18 批/72 样本；每次 36 批/144 样本/8 Tag/2 会话，同次 ACL、探针移除、运行时隔离及转发、故障服务正常停止、资源/秘密回收均确认。MQTT 发布端未启动、退出码 null。A9-06e3c2 与 E-226 的正式配置检查待复验项按证据关闭；未独立重跑 E-226 非法配置变体，不将配置正常通过等同于新的负向测试。 本次无新增已确认编码事故；A9-06e3c3a 继续区分候选、局部实测与远端正式验收。

### E-227 · 运行中证据测试夹具共享批次对象掩盖篡改（候选阶段已局部修复）

- **现象**：协作 Node 22.16.0 宿主时序探针初次 4/5，拒绝实时记录篡改用例报 Missing expected exception。不是实际网络或校验器已确认故障。
- **根因**：实时记录通过原终态批次对象直接引用构建，随后对整个夹具 structuredClone 仍保留内部共享引用；篡改实时样本同步改变终态，负向断言不再具有独立证据。
- **修正**：生成每个实时记录时对原批次单独 structuredClone，确保实时与终态数据互不别名；再分别篡改实时记录与动作前快照，保留严格逐字核对。未修改已有协议或终态安全校验。
- **验证与防复发**：原生 Node 宿主时序探针复跑 5/5（93.446284ms），零失败、取消、跳过，使用既有单协议及终态校验替身。仓库外部证据 26 项及正式 Vite+ 待维护者复验。实时与终态夹具必须各自独立构造或逐记录深拷贝，不能用共享对象证明防篡改。

> **2026-12-07 · E-227 正式 Windows 复验关闭**：维护者 Windows 从 ecce8dc1 快进至 e14a4e94：Gateway 联合装配 21/21（180.5267ms）、联合外部证据 26/26（194.2821ms）、联合预检 11/11（82.7411ms），累计 58/58，零失败、取消、跳过；Core 构建、Gateway 正式 TypeScript、中文 580 个文件、Vite+ 728 个格式文件及 545 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。三文件纯格式提交 fa9ff5b0695edfb3a3c119cc6c6ca534d659d858 已推送并核对远端。A9-06e3c3b1 与 E-227 按实际增量证据关闭，不代表真实中途断线已通过。

### E-228 · 联合中途故障候选使用未返回的 Docker stderr（候选阶段已局部修复）

- **现象与根因**：复审候选树 fe593bb148b03f68d7c73beb1c6c0cf6fdd76d3c 时发现 MQTT 发布端固定 stderr 诊断门禁读取 output.stderr，但既有 `scripts/docker-opcua-lab.mjs` 的 spawnDocker 虽设置独立 stdout/stderr 管道，却只返回 status/stdout/error，导致该新增门禁必然拒绝。尚未进入分支或运行真实 MQTT，不记录为已发生的实机故障。
- **修复**：返回 stderr: result.stderr ?? ""，保留原调用方式、命名管道、spawnSync 超时及脱敏错误处理；固定发布端诊断只用于内部精确匹配，不回显原文或放宽正常退出/网络隔离。既有 Runner 静态回归补充返回字段断言。
- **实际验证与防复发**：协作 Node 22.16.0 从候选精确恢复 spawnDocker（FNV-1a 1b452167），实际 spawnSync 调用独立临时假 Docker 进程，stdout 与 stderr 独立返回；与候选动作接线探针累计 4/4（87.541219ms）。正式 Windows Runner 及 MQTT 实机仍待验收。扩展调用契约前须检查底层返回字段而非只检查子进程选项；测试须覆盖真实进程返回形状，不以替身自行提供的字段代替。

> **2026-12-07 · E-228 正式 Windows 与 MQTT 实机复验关闭**：维护者 Windows 从 fa9ff5b0 快进至 5ec7df02：联合生命周期 36/36、外部证据 26/26、预检 11/11、OPC UA 与 Modbus Runner 共 25/25，累计 98/98，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 582 文件、Vite+ 730 个格式文件及 547 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。三文件纯格式提交 5e1534126d41ac1a2ed39af091b30cfd199ccba9 已推送并核对远端。联合 Gateway 镜像实际重建 22/22、62.5 秒。三次真实中途断线均 MULTIPROTOCOL_READ_FAULT_PASS，故障来源分别 OPC UA、Modbus TCP、MQTT 各 2 批/8 样本、READ_FAILED、CLOSED、零重试，另外两个健康来源各 18 批/72 样本；每次 38 批/152 样本/12 Tag/3 会话，健康来源各保守确认动作后继续读取 14、14、13 批（按三个实验顺序）。Gateway 退出 1、Broker 退出 0、MQTT 故障场景发布端自行退出 1 且诊断验证通过，其余发布端退出 0；同会话 ACL、探针移除、运行转发及网络隔离、资源与秘密回收均确认。三场景链最终退出 0。A9-06e3c3b2 与 E-228 正式关闭，不等于生产准入。 本轮复审移除测试夹具重构后的废弃全局网络 ID；没有新的已确认实机或正式质量门禁失败。

### E-229 · 新增共享 Core 导出后先检查再构建导致 TS2724（PR #272，已关闭）

- **现象**：维护者 Windows 快进至 721965ef，按 Agent 给出的增量命令先执行 vp check --fix；Server 的 evaluateGatewayAcquisitionBatch 导入报 TS2724，552 个受检文件 1 错误、0 警告，退出 1，后续命令未执行。
- **根因与修复**：Core Node 条件导出解析 dist/index.d.ts 与 dist/index.js，新函数已在 src/index.ts 正确导出；原命令把 build:core 放在跨工作区类型检查之后，旧构建产物未包含新增导出。改为先 build:core，再 vp check --fix，格式化后再次 build:core，然后正式定向测试、Server 类型、中文、Vite+、文档和 Git 差异检查。不修改 exports、业务函数、依赖或类型规则。
- **实际复验**：正式 Vitest 5.1.1 共 57/57（Core 27、Server 30），Server 类型及原生离线发射通过，databaseAccessed=false，原指纹不变；中文 587 个文件、735 个格式文件/552 个受检文件零警告错误、109 份 Markdown、Git 差异检查均通过，退出码 0。维护者正常 Hook 提交五文件格式调整 82e334b9289abc5aad9e6e716d0a14ec6a496c56 并推送，已核实远端父提交与范围。
- **防复发**：共享 Core 公共导出、类型或 Node 条件导出消费者变更时，核对 package.json 实际路径；跨工作区 vp check、Server/Gateway typecheck 或 Node 测试前先构建 Core，遵循 ready 顺序。格式化改变共享源码时再更新构建产物。命令链失败即停止，不能报告未执行测试通过。修正 HARNESS，保留失败证据。

### E-230 · 可信采集离线发射丢失失败阶段及新增 Lint 警告（PR #272，待复验）

- **现象**：维护者 Windows 从 2b5be452 快进至 9af6d352，Core 构建、原正式 Prisma 8 发射及 15/15 专项（94.024ms）、共享配置 11 个消费端、中文 591 个文件、Markdown 110 份和 Git 差异检查通过。Vite+ 格式 741 文件通过，但 556 个受检文件有两条警告：eslint(no-useless-escape) 与 typescript(require-array-sort-compare)。独立候选发射仅输出通用失败提示，退出 1；实际增量验收失败。维护者五文件格式提交 5ad02c1c228158840e8b426557524a152436e110 已推送且核实。
- **已确认原因**：关系正则字符类内多余转义及数组默认排序触发上述两条规则；候选发射总 catch 丢弃错误阶段、受控错误原因及系统码。后者是诊断缺陷，不是已确认的原生发射根因。协作重新计算远端正式 PSL 与初始注释 SHA-256 均与原固定指纹一致，不能据此断言 Windows 文件系统、原生发射或生成物形状无异常。
- **修正**：移除多余转义；统一显式确定性字符串比较器，保持原审核顺序。离线 CLI 按固定版本 Skill 已记录的全局 --json 标志获取结构化诊断，仅记录 20 个固定阶段、受控原因码、白名单系统码及去重官方诊断码；拒绝输出外部原始异常、路径、凭据、环境或子进程原文。复用已有原生 CLI 的 16MiB 输出上限与信号检查。不改变 PSL、SQL、正式存储指纹、真实角色或数据库权限，不将失败转为成功。
- **验证与防复发**：从最终候选 Git Blob 原文运行 19/19 协作 JS 适配断言（15 项原有回归、4 项诊断专项），实际源阶段枚举 20/20 可识别；Node assert、深比较、克隆与文件读取为适配替身，未运行正式 Node/Vite+/Prisma。后续外部工具链入口必须区分命令、输入、文件生成、结构核验与报告阶段，失败输出固定脱敏证据；不得仅捕获所有异常返回一条通用文案。等待维护者正式零警告与实际候选发射日志，若失败按阶段和原因码排查，禁止盲目修改存储门禁。E-230 和 A9-07c2 未关闭。

> **2026-12-07 · E-230 第二次正式复验**：维护者从 5ad02c1c 快进至 e58187bb，Vite+ 741 个格式文件、556 个受检文件零警告/Lint/类型错误，正式 Node 专项 19/19（92.6433ms，零失败、取消、跳过）、共享配置 11、中文 591、Markdown 110、Git 差异检查通过。两条 Lint 警告已正式消除，新增阶段诊断正常定位到 CANDIDATE_REVIEW；reasonCode/systemCode 为 null，官方诊断码为空，databaseAccessed=false、databaseWriteAdmitted=false，最终退出 1。基准与候选 CLI 发射、原文及声明哈希检查已经通过，真正失败发生在候选存储审核。E-230 的诊断改进及 Lint 子项通过；整批尚未关闭，后续根因见 E-231。

### E-231 · 固定 Prisma 8 RC25 零 CHECK 表省略 checks，审核器直接读取 length（PR #272，待正式复验）

- **根因证据**：核对上游固定 tag v8.0.0-rc.25（提交 e023771490d318a8586017871db80d4cc9f618d5）的 [StorageTable](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/2-sql-family/1-core/contract/src/ir/storage-table.ts)、[StorageTableSchema](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/2-sql-family/1-core/contract/src/ir/storage-entry-schemas.ts) 与序列化 CHECK 结构：checks 是可选属性，构造器仅在非空时设置；indexes、foreignKeys 为必需数组。原十二表均有 CHECK，新增 scada_gateway_ownership 的审核清单为零 CHECK。旧候选夹具错误地总是生成 checks: []，旧审核器直接 table.checks.length，未覆盖真实省略形态。按上游规则构造省略夹具，实际旧 Blob 运行复现 TypeError: Cannot read properties of undefined (reading 'length')，脱敏原因码为 null，与维护者阶段证据一致。未直接读取维护者该轮本地 JSON，正式根因闭环仍待复验。
- **最小修正**：仅在 checks 自有属性缺失时按空数组比较，仍必须与固定审核清单一致；显式 null、非数组、空值成员、缺失必需约束或同数量不同名称均拒绝。主键、字段、索引、外键保留严格门禁；补充对象形状检查，必需索引及外键清单不可省略。未改变正式或候选 PSL、中文注释、原生指纹、依赖、权限、角色或发射命令。
- **验证与防复发**：新夹具按 RC25 真实序列化规则省略空 CHECK，原十九项继续覆盖，新增三项共 22/22 协作 JS 适配断言通过；旧代码同一夹具复现 TypeError，新代码返回完整十表候选报告。使用候选 Git Blob 原文，Node assert、深比较、克隆及文件读取为适配替身，非正式 Node/Vite+/Prisma 发射。以后核对固定版本 IR/序列化源码而非假定必选属性；仅按已证实的语义兼容可选字段，保留缺失必需对象的反例。Windows 22 项、零警告及候选原生审核仍待正式复验，完整生成物语义审查仍未完成。不得进入真实数据库操作。

> **2026-12-07 · E-230 / E-231 正式复验关闭**：维护者从 e58187bb 快进至 cd2ab85a，Vite+ 741 个格式文件、556 个受检文件零警告/Lint/类型错误，正式 Node 22/22（106.1688ms，零失败、取消、跳过），共享配置 11、中文 591、Markdown 110 及 Git 差异检查通过。真实固定 Prisma 8 独立候选发射返回 GATEWAY_TRUST_CONTRACT_EMITTED；基准指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，候选指纹 2d92a256136a7a5eba77d08a936fe85e66c1d1632d43bbb759f00b5ddf3d41de，新增十表，原表完整结构比较通过，databaseAccessed=false、databaseWriteAdmitted=false，最终退出 0。维护者三文件纯格式提交 46b62b9aec29eaf1b66a5ea55b9179f5d48ec540 已推送，远端核对一致。E-230 与 E-231 按实际证据关闭；报告仍为 nativeSemanticReviewRequired=true，实际两份 JSON 的键列、类型、关系及表达式语义须独立核对，不等同于真实数据库对象或工业安全通过。

> **2026-12-07 · E-231 实际生成物补证**：维护者已提供正式成功发射同次三份实际 JSON。实际 scada_gateway_ownership 表确实省略 checks，非人工替身；独立核对十表完整定义、46 个 CHECK 原文与批准源完全一致，原十二表存储不变。原生可选字段兼容的实际证据闭环完成，详见 [验收](VALIDATION.md) 和 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 第十一节。保持未来实际生成物独立语义审核及真实数据库准入门禁。

### E-232 · SNMPv3 负向夹具篡改偏移未对应认证字段（A9-10，局部已修复）

- **现象**：协作 Node.js 22.16.0 首轮离线专项 31/32，认证字段篡改用例期望“认证失败”，实际返回“身份或安全头无效”。
- **根因**：固定独立响应金样的第 57 字节是 OCTET STRING 长度，第 58 字节才是首个 MAC 内容字节。旧测试把长度字段误当认证内容，生产候选拒绝安全头是正确行为。
- **最小修复**：仅将负向夹具偏移改为实际金样的 58，保留最后一字节密文篡改及明确认证失败断言，不放宽任何验证。同时序号耗尽用例直接核对消息标识和八字节盐字段的 128 项独立性，不以整个报文不同替代 IV 盐唯一性。
- **防复发**：协议负向夹具先从独立编码金样核实字段边界，再分别断言头部、认证及解密后业务语义拒绝；不要以通用拒绝掩盖未命中目标分支。密码学会话测试独立验证实际盐字段，不只比较密文。
- **验证边界**：最终实际离线 Node 32/32，0 失败、取消、跳过（157.218435ms）；正式 Windows Vite+、Gateway、Host 和真实外部互操作尚待验收。未降低安全门禁，不宣称真实设备认证。

> **2026-12-07 · E-232 Windows 正式复验关闭**：维护者 PR #275 的 Gateway 192 项中 190 通过、2 个既有平台跳过、0 失败/取消；离线专项 32/32，包含认证字段篡改和 128 项盐字段独立性断言；新增 Registry/Host 两项通过。Gateway 类型、共享配置、中文 609 文件、Vite+ 759 格式/574 受检零警告错误、110 份 Markdown 及 Git 差异检查通过。格式提交 1a765105 已推送，仅五文件格式调整；经授权 Squash 合入 main 6acb584f，文件树一致。E-232 在固定离线范围关闭，不代表真实 SNMPv3 网络认证或完整 USM。

### E-233 · Sparkplug B 出生负向夹具偏移命中字段标识而非目标值（候选已局部修复）

- **现象**：初版 Node 22.16.0 专项 22/22，但审查发现 bdSeq 负向夹具修改偏移 27，实际为 long_value 字段标识，偏移 28 才是原值。成功拒绝不能证明命中目标业务值校验，与 E-232 同类风险。
- **最小修复与防复发**：用独立 Python google.protobuf 动态 proto2 描述符直接生成 bdSeq=256、重复别名、重生标志 true、缺失 bdSeq、错误数据类型的五种合法编码异常金样；逐项断言拒绝及终态关闭，不靠手猜字段偏移或只比较整体字节。原正向、时间/序号、死亡、异常及资源门禁均保留。
- **实测**：最终 22/22、零失败/取消/跳过（139.382658ms），局部严格 TypeScript 5.8.3 退出 0。最终测试 Blob 000cf004d8a8c2094268b32df295393bd5315c1c。正式 Gateway、Vite+ 与真实 Broker 仍待验收。

> **2026-12-07 · E-233 Windows 正式复验关闭**：维护者 PR #277 Gateway 252/254、2 个既有平台跳过、0 失败，Sparkplug B 22/22 与四项装配全部通过；Vite+ 767 格式/582 受检零警告错误，六文件格式提交 f448aafa 合入 main b5a437a4，文件树一致。仅固定离线实验关闭。

### E-234 · 局部 Node 测试负向名称过滤未排除完整仓库 Host 用例（本地已纠正，正式集成待验收）

- **现象**：协作环境不具备完整仓库模块，首次以负向名称正则试图排除 Host 用例，实际运行 16 项，10 个局部用例通过、6 个 Host 用例因模块缺失失败。
- **根因与防复发**：未先验证 Node 测试名称匹配实际行为及局部文件依赖边界。定向局部测试必须正向选择预期用例、核对真实执行名称和数量，并保留完整仓库用例，不通过删改断言或冒称完整验收绕过失败。测试入口涉及固定网络端口时先核查原 Node 并行执行策略，采用串行追加完整独立专项。
- **纠正与验证**：正向 ^扩展协议 过滤，新增拒绝预算回归后最终 11/11、0 失败/取消/跳过（1386.651009ms）；两个 MJS 语法通过。启动/运行失败与资源清理结果分别记录，TCP/UDP 冲突实际重新绑定通过。六项完整 Host 回归仍需正式 Windows 测试，不计入局部通过。

> **2026-12-07 · E-234 Windows 正式复验关闭**：维护者 PR #278 原 Gateway 252/254 与新增扩展实验 17/17（含六项实际共享 Host 集成），合计 269/271，0 失败/取消，2 个既有平台专项跳过；Vite+ 769 格式/584 受检零警告错误、110 文档、类型与其他增量门禁通过。格式提交 1bebc299 合入 main b199f0c9，验收与合并文件树一致。仅固定本机实验关闭，不代表真实第三方设备、Broker 或生产准入。

### E-235 · Docker 本地镜像 ID 随镜像存储后端变化，固定配置摘要假设拒绝 containerd 镜像（PR #284，代码候选已修复，Windows 实际构建待复验）

- **维护者实测**：PR #284 在 Windows 完成原 Sparkplug 构建专项 8/8、共享配置、中文、Vite+ 和 112 份 Markdown 检查后，实际 `pnpm run sparkplug:broker:build --confirm-build-sparkplug-lab` 在固定基础镜像身份阶段退出 1，提示“Sparkplug 固定基础镜像身份不匹配”。该错误发生在正式候选镜像构建之前；本轮没有实际 `docker image inspect` JSON，因此尚未取得本机 `Id`、`Descriptor` 和 RootFS 层数原始值。
- **源码根因**：核对固定 Moby 实现，传统镜像存储的 `daemon/images/image_inspect.go` 通过 `img.ID()` 返回配置内容身份；containerd 存储的 `daemon/containerd/image_inspect.go` 则将 `target.Digest` 返回为 `Id`，并同时返回 `Descriptor`，平台配置及 RootFS 由所选平台 manifest 读取。因此原脚本把固定 JRE 配置摘要 `c0354c31…` 硬编码为所有存储后端的 `Id`，在 containerd 镜像存储下会与固定平台 manifest 描述符 `540a2213…` 冲突。Buildx `--metadata-file` 同次提供 `containerimage.config.digest`、`containerimage.digest` 与 `containerimage.descriptor`，必须区分配置摘要和目标描述符，不能互换。
- **最小修复**：新增 `sparkplug-broker-build-identity.mjs`，传统存储仅接受固定配置摘要且不允许伪造 Descriptor；containerd 存储仅接受固定平台 manifest 摘要及同摘要、合法媒体类型和正长度 Descriptor。候选镜像查询 ID 按已核验基础存储模式选择：传统存储使用 Buildx 配置摘要，containerd 使用 Buildx 目标摘要；再将同次 Buildx 描述符与本地 inspect 描述符的摘要、媒体类型、长度绑定。保留 Linux AMD64、五个基础 DiffID、候选独立层、非 root、固定工作目录、/bin/false 入口、无 CMD/卷/端口及临时上下文回收门禁。错误只输出经过格式校验的摘要与层数，不回显 Docker 原始输出。
- **新增回归与防复发**：八项身份专项覆盖两种存储模式、Buildx 元数据、摘要/描述符/平台/层数漂移、运行配置漂移及诊断脱敏；正式构建测试增加 containerd 身份端到端替身路径。Node 测试保持 `void test(...)`，测试入口仍由既有 `test:sparkplug:broker:build` 及 `ready` 调用，不增加真实构建或网络测试进入默认质量链。`check-shared-config.mjs` 独立检查身份模块与回归文件接线。未来 Docker 资源身份须以实际 inspect 返回字段为准，不把单一后端的 `Id` 语义当作通用规则。
- **证据与边界**：Moby 固定源码及 Buildx 元数据说明见：
- [Moby 传统镜像存储 inspect](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/daemon/images/image_inspect.go)
- [Moby containerd 镜像存储 inspect](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/daemon/containerd/image_inspect.go)
- [Moby ImageInspect 响应类型](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/api/types/image/image_inspect.go)
- [Buildx 构建元数据格式](https://github.com/docker/buildx/blob/c50d72e5c7474323ce579173263956fafa6921de/docs/reference/buildx_build.md)
  本次新增专项预计 17/17（原 8 项 + 身份 8 项 + containerd 构建流程 1 项），须以实际 Node 运行日志为准。Windows Vite+、中文、文档和 Git 检查及真实 Docker 构建尚待最新 HEAD 复验；本地 Docker 的实际身份形态仍以脱敏诊断为准。未启动容器、未扫描已登记的 260 项非生产 JRE 漏洞，不改变生产准入、startupAdmitted=false、brokerStarted=false。

> **2026-12-08 · E-235 Windows 基础镜像门禁复验**：维护者从 4f3e5799 快进至 aab1f6c5，专项 17/17（405.95ms）、共享配置 11 个 TSConfig 消费端、中文文案 639 个文件、Vite+ 791 个格式文件及 604 个受检文件零警告/Lint/类型错误、112 份 Markdown 与 Git 差异检查通过；三文件纯格式提交 02ff2a9133d7c420c0af25bb0f8bbd767b36f5ce 已核对。实际构建不再报告固定基础镜像身份错误，进入构建完成后的 metadata 身份审核，仍退出 1。E-235 基础身份阻塞按本次证据解除，完整候选镜像身份取证未完成；后续缺陷见 E-236。

### E-236 · Buildx 导出响应配置摘要被有意省略却按必填字段审核（PR #284，待 Windows 复验）

- **现象**：维护者上述 17/17 与质量链通过后，实际 `pnpm run sparkplug:broker:build --confirm-build-sparkplug-lab` 报“Sparkplug 构建报告镜像标识或描述符无效”，退出 1。按入口控制流，固定归档装配、基础身份审核、Docker 构建命令及 metadata JSON 解析已成功返回；候选本地身份审核尚未完成。失败临时上下文按原清理流程处理，实际 metadata 原文没有取得，不把具体缺失字段冒称实测。
- **源码证据及根因**：固定 Buildx 提交 c50d72e5c7474323ce579173263956fafa6921de 的 [Docker driver](https://github.com/docker/buildx/blob/c50d72e5c7474323ce579173263956fafa6921de/driver/docker/driver.go) 为 containerd snapshotter 暴露 PreferImageDigest，[导出选项](https://github.com/docker/buildx/blob/c50d72e5c7474323ce579173263956fafa6921de/build/opt.go) 选择 prefer-image-digest，[构建响应](https://github.com/docker/buildx/blob/c50d72e5c7474323ce579173263956fafa6921de/build/build.go) 明确删除配置摘要字段。固定 [BuildKit writer](https://github.com/moby/buildkit/blob/697c758a3f8fa670fa4c6e12902ac3d8af08fafe/exporter/containerimage/writer.go) 仅单平台清单分支附加 config digest 注解；包含证明材料的 OCI index 也可没有单一配置摘要。先前仅依据完整 metadata 示例把三个字段一律设为必填，未覆盖已核实的合法缺省契约。
- **最小修复**：沿用固定基础镜像身份选择存储模式。传统存储仍要求有效配置摘要；containerd 仅允许该字段真正缺省，必须保留同次目标摘要、合法 manifest/index 描述符及本地 ID/Descriptor 摘要、媒体类型、大小的精确绑定。缺省配置摘要报告为 null，不以目标摘要或注解冒充；显式 null、undefined、非法摘要、非法注解及冲突仍拒绝。目标身份、层前缀、用户/目录/标签、默认入口/命令、卷/端口分别输出固定中文诊断；不回显原始外部 metadata。不关闭 provenance，不改固定 JRE、Docker 命令、白名单、清理或准入条件。
- **验证**：按维护者 02ff2a91 恢复八份 MJS 与 .dockerignore，九份 Git Blob 逐一匹配；基线 Node 22.16.0 17/17。加入五项针对缺省 manifest/index、传统拒绝、字段诊断、同次临时构建及审核失败清理的回归，旧实现实际 17/22（五项新增失败），修复后实际 22/22、零失败/取消/跳过（240.443079ms）；八份 MJS 语法检查通过。实测三份修改 Blob：identity af7582ef0ddfd048306ff9eeed3ab93ca06f855b、identity cases e7625fea3a9c09c91d0a6bf3daf0e4c8b00573fe、build cases 0b4265d8c15b7768c04deaf8390e5b5bba624ca2。Docker 调用仍为替身。
- **防复发与边界**：审查第三方 exporter 响应生成和转换源码，按真实后端区分必需、合法缺省与非法显式值，回归必须覆盖这些分支及同次资源清理，不将文档示例当成完整 schema。协作环境没有 Docker、固定 pnpm/Vite+，最新 Windows 22 项与实际镜像审核待复验。错误复盘全文已重新获取并按相关契约与诊断条目检索审查，未完成逐段全文通读。不重复扫描已登记 JRE 260 项发现，不启动 Broker，不关闭 SP-B01～08 或生产门禁。

> **2026-12-08 · E-236 Windows 真实构建复验关闭**：维护者 e10e06ed 专项 22/22、共享配置、中文 639、Markdown 112 与 Git 差异通过；Vite+ 791/604 零错误但仍有两条类型感知警告。纯格式提交 ae1d8507 后实际构建返回 SPARKPLUG_BROKER_CANDIDATE_BUILT、退出码 0、TARGET_DESCRIPTOR、imageConfigDigest=null、imageId=imageTargetDigest=sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f、五个基础层与两个新增层、15 项载荷、contextReclaimed=true，四个安全/兼容/启动标志仍 false。E-235、E-236 真实构建阻塞解除，零警告问题见 E-237；完整镜像安全及运行准入不关闭。

### E-237 · Sparkplug 异构测试元组 reason 联合类型插值触发两条警告（PR #284，E-220 同类复发）

- **现象**：Windows 22/22（312.2035ms），Vite+ 两轮均报告身份测试第 198 行 typescript(no-base-to-string) 和 typescript(restrict-template-expressions)；604 个受检文件零错误。维护者格式提交 ae1d8507 仅调整身份测试排版，真实镜像构建已通过。
- **根因与修正**：十项非法字段用例的异构数组未声明固定元组类型，reason 推断为字符串、对象或 null 等联合类型；在原插值断言前加一行 assert.ok(typeof reason === "string")，明确收窄并实际验证原因字段。保留全部夹具、精确中文断言及安全业务代码，不调用 String(object)，不关闭 Lint。
- **实测**：从当前远端八份 MJS 与 .dockerignore 的九个一致 Blob 复验；Node 22.16.0 修复前后均 22/22，修复后 240.274133ms，零失败/取消/跳过，八份 MJS node --check 通过。TypeScript 5.8.3 编译器 API 加载本地 Node 类型后实际核验同一模板插值：原联合类型，修复后 string；非仓库正式 Vite+ 或全仓类型验收。候选测试 Blob 6fc154e5cbc5e9ad1ba532a91bff0ee91e562373。
- **防复发与边界**：E-176/E-220 已有同类复盘；异构测试数据优先使用具名字段或明确元组类型，字符串插值前保持实际类型证据。此次复盘全文重新获取并检索审查相关条目，未完成逐段全文通读。固定 Vite+ 未安装，等待正式零警告，不因退出码 0 而忽略警告。仅测试类型修正及文档补证，不重复成功的真实构建，不升级依赖、不重扫已登记风险、不启动 Broker；PR #284 暂不合并。

> **2026-12-08 · E-237 Windows 正式复验关闭**：维护者 Windows 在 f6971257c89991550a297826285af0eb3d976ddc 实测专项 22/22（322.6828ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 639 个文件、Vite+ 791 个格式文件/604 个受检文件两轮零警告/Lint/类型错误、112 份 Markdown 及 Git 差异检查通过。结合 ae1d8507 实际候选构建退出码 0，E-235/E-236/E-237 对应构建与质量阻塞关闭。维护者明确授权，PR #284 Squash 合入 main c0b5d90362c1c122b79b090132545968e1ef4405，合并树 1572330bc04a8b58bc948d141844c5265001d7b5 与验收树完全一致。 后续外部归档输入遵循 E-171 的本地/远端字节一致原则、E-187 的读取与解析分段诊断以及 E-235/E-236 的真实身份与条件字段契约。

### E-238 · Sparkplug 镜像内容取证 JSDoc 缺少中文（PR #285，E-103/E-143 同类复发）

- **现象**：维护者 Windows 在 PR #285 分支首次验收：专项 15/15（200.9422ms），零失败、取消、跳过，共享配置 11 个 TSConfig 消费端通过；messages:check 报告五处 JSDoc 缺少中文、退出 1，后续 Vite+、文档及 Git 差异检查未执行。另行真实运行 sparkplug:broker:content 返回 SPARKPLUG_BROKER_IMAGE_CONTENT_VERIFIED，退出码 0。
- **根因、最小修复与局部验证**：E-238 为 E-103/E-143 同类复发：四处测试 JSDoc（typedef、两个 param、type）和一处核心 param 缺中文。只在原类型标签同行补充中文说明，保留类型、业务代码、原断言及中文检查器。按原扫描器逐行判定规则对两份完整远端源码复现 4+1 处并确认候选 0 处；移除 JSDoc 后逐字比较一致。该局部规则复核不等于运行全仓 messages:check 或正式 Vite+，本批未重新执行 Node 专项。
- **防复发**：新增或修改任何 JSDoc 类型标签须同行保留中文说明；提交前优先执行原中文检查器，不得因 Node 专项通过而跳过文案门禁。协作环境无法直连 GitHub 拉取工作区、缺少固定 pnpm/Vite+；错误复盘全文已获取并筛查相关条目，未逐段全文通读。
- **真实证据与边界**：固定候选 ID sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，平台 Manifest sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5，Config sha256:abf37322b4f2db95de240fbf4c6a11ab153fbaef85b995f38c2ea33a12018ae8；5 个基础层、2 个新增层、15 个文件、116284248 字节、归档 208478208 字节，imageContentVerified=true、archiveReclaimed=true、containersCreated=false。 真实镜像内容证据沿用上述首次运行；不冒称修复提交已实际重新导出。保留 configSchemaVerified=false、licenseReviewComplete=false、imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false；不关闭 SP-B01～08。保留镜像，不重复构建、导出、扫描或启动。PR #285 保持 Draft；正式中文、Vite+、文档与差异复验通过后再按维护者授权合并。

> **2026-12-08 · E-238 Windows 复验关闭**：维护者 Windows 在 e32c27b3 快进工作区完成中文文案 642 文件、Vite+ 794 个格式文件/607 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查；随后格式提交 9b923a1c65566c32056c85b84c0a0cf0e2c5031a 已推送。三份 MJS 排版差异经审查未发现业务逻辑或断言变化；结合此前 15/15 与真实镜像内容取证退出码 0（5+2 层、15 文件、116284248 字节、归档已回收、未创建容器），E-238 中文门禁及候选镜像内容取证专项关闭。经维护者明确授权 PR #285 Squash 合入 main 0512cc321f0cf935a736b19923766e881c6a58f0，Git Tree 1901007bf5affdc8e80aa400b02f236f0f0b035e 与验收提交完全一致。不冒称最终格式提交再次运行实际 Docker。

### E-239 · Sparkplug 停止态网络默认选项兼容与字段诊断不足（PR #288，待实机复验）

- **现象**：维护者 Windows 在 PR #288 初始候选实际停止态专项 10/10（180.1878ms），零失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 648 文件、Vite+ 800 格式文件/613 受检零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。三份格式化提交 `1623ac080ecf1df09c3520b4a4538061f57e1bf9` 已推送并核对远端。实际 `pnpm run sparkplug:broker:stopped --confirm-sparkplug-stopped-only` 报告重复前缀的独立网络身份或隔离不匹配，退出 1，未取得停止态验收。按控制流故障位于网络创建后的校验，未进入容器创建；未报告回收失败，不代表独立现场残留复核已取得。
- **根因与证据**：原 verifyNetwork 将十余项检查合并，`!empty(network.Options)` 拒绝所有非空选项。Docker 官方 [dockerd 默认网络选项](https://docs.docker.com/reference/cli/dockerd/#default-network-options) 明确给出自动注入 host_binding_ipv4=127.0.0.1、MTU=1234 的 inspect 示例；[bridge 文档](https://docs.docker.com/engine/network/drivers/bridge/#options) 定义两者用途；[Moby createNetwork](https://github.com/moby/moby/blob/master/daemon/network.go) 已获取源码 Blob `efa72c13f57d604a53f89a1a6259e68b6496a3d6`，确认 daemon DefaultNetworkOpts 与 create.Options 合并后返回 DriverOptions。此为已验证的兼容缺陷，但实际 Windows 网络 inspect 原始字段未提供，不能断言它是现场唯一根因。
- **修复与防复发**：仅在已格式化的远端源码补入限定兼容与诊断：Options 仅接受空表示或 MTU 字符串 0/576～65535、默认端口绑定 127.0.0.1/0.0.0.0；未知选项（包括 nat-unprotected）、非法值和数组均拒绝，不回显外部字段名或值。默认绑定地址的兼容只针对该停止态无端口发布契约，不意味着许可发布端口。创建明确 `--ipv4=true` 并要求实际 EnableIPv4=true，保持 Internal=true、EnableIPv6=false、bridge/local、Ingress/Attachable=false、精确身份和网络成员检查，增加固定字段诊断，消除内部重复前缀。其他容器、启动、镜像、资源回收逻辑、依赖和质量脚本不变。 Docker 替身需纳入官方实际默认表示与安全负向数据；未知外部选项禁止泛化放行。
- **局部实测**：协作 Node.js 22.16.0 从上一次已核验的原始未格式化 Git Blob `bf730594a40c92bb29087bb8f5e7ed7b3de42917` / `ed8e0956c9d1ddaf29229a7318eafd5332c807b8` 恢复局部源码；旧测试 10/10。新增文档默认选项正向用例在旧代码实际复现相同通用错误（0/1），应用同样逻辑补丁后 13/13（152.716296ms），零失败、取消、跳过；两份 node --check 及原中文检查器独立 8 文件通过。局部 TypeScript 5.8.3 checkJs 仅三个未恢复动态导入模块缺失，不是正式类型检查。局部实测源码 Blob `e07aba79ef46790157852e8744b511d23b8b45f9`、测试 `9906f94e565317bff70d1db8c2bfba6ea36b67a0` 为未格式化基线的修补版本；远端在维护者格式化基线上施加相同逻辑和用例，保留原格式，不冒称完整文件字节一致。错误复盘全文已获取并核对相关 E-187/E-204/E-219/E-222/E-235/E-238，未完成逐段全文通读。协作无真实 Docker、固定 pnpm/Vite+。
- **边界**：PR #288 保持 Draft、Assignee adui-dev，E-239 待真实复验。新代码可定位不匹配的固定字段，但不能宣称现场故障已解决。Windows 定向执行 `pnpm run test:sparkplug:broker:stopped && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预计 13/13；通过后维护者显式重试一次 `pnpm run sparkplug:broker:stopped --confirm-sparkplug-stopped-only`。脚本仍先查询旧残留，失败时保留诊断，不强制删除或自动重试。未完成真实停止态隔离、完整许可、安全、扩展或启动门禁；不启动 Broker、不重建/扫描/导出镜像、不重复许可证据或 XSD。

> **2026-12-08 · E-239 Windows 实机复验关闭**：维护者 Windows 在 PR #288 修复候选 5ee36464 实际通过停止态专项 13/13（187.6792ms）、零失败、取消及跳过；中文 648 文件、Vite+ 800 个格式文件/613 个受检文件零警告/Lint/类型错误、112 份 Markdown 和 Git 差异检查通过。最终格式提交 9a4b043b6885720f6220970f4f5d036e8df38294 已推送，两份 MJS 格式差异经审查未发现业务语义或断言变化。该提交对应真实固定镜像 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 返回 SPARKPLUG_BROKER_STOPPED_ISOLATION_VERIFIED、退出码 0；containersCreated=1、networksCreated=1、resourcesReclaimed=true、residualResources=false、stoppedIsolationVerified=true。runtimeIsolationVerified、secretFilesCreated、licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted 均 false。经维护者明确授权 PR #288 Squash 合入 main 7085653d3de4b4c921069707e63ead85d3d7a5ae，Git Tree 214a990df48afa1d3f0cb5e8fc93f16f2b82ae85 与验收树完全一致。E-239 实机验收阻塞关闭，不推断首次失败的唯一字段或根因。

### E-240 · Sparkplug 挂载路径正则在 Unicode 模式错误转义（候选阶段局部关闭）

- **现象**：协作新增模块首次实际 node --check 拒绝 Unicode 字符类中的多余双引号转义。
- **根因与修复**：双引号不需要在正则字符类中转义；移除多余反斜杠，仍拒绝双引号与 CSV 注入，保留 Unicode 模式。不得仅凭肉眼判断正则可解析。
- **验证**：修复后 node --check 通过，独立 Node 专项 8/8（含双引号注入拒绝）；实际源码与测试 Blob 已核实。正式 Vite+ 及 Windows 待验收。

### E-241 · Sparkplug 正确确认参数触发 ESM 顶层 await 循环等待（PR #290，待 Windows 复验）

- **现象**：维护者旧提交的挂载专项 8/8、停止态 16/16、临时凭据 11 通过/1 跳过，但真实入口退出 13，提示 unsettled top-level await。重复拉取旧分支仍失败。
- **根因**：挂载 CLI 动态 await 导入停止态模块，而后者静态反向导入挂载 CLI；正确确认参数才触发循环等待。此前只测非法确认参数，未覆盖完整导入路径。
- **修复与防复发**：纯契约模块无 CLI、无异步模块加载、无 Docker 副作用；停止态模块及挂载 CLI 单向依赖共享契约，保持原导出。针对正确确认参数新增真实 Node 子进程模块加载回归，使用替身固定终止，不接触 Docker 或真实秘密。断言退出 1、无信号、无标准输出、精确替身标记及脱敏诊断，防止退出 13 或假通过。
- **验证**：协作 Node.js 22.16.0 用与基线 Git Blob 一致的原挂载及停止态源码，在隔离临时目录、Docker Runner 与秘密模块替身下运行新增正确确认参数的子进程回归，旧代码实际失败（13 不等于 1）。修复后四份 MJS 语法检查及挂载专项 10/10（319.179241ms）通过，无失败、取消、跳过；新增穷举 33 个 ASCII 控制字符并保留合法空格，以及两个入口真实 Node 模块加载、替身到达、固定脱敏错误和退出 1 的回归。测试使用实际修改源码及原挂载回归，Docker Runner 和秘密模块在协作临时目录为替身，未执行真实 Docker 或 NTFS。四份源码及测试的 Git Blob 分别为 b4f74dcef27a3543838ca0e3b8de8d334f2cea9c、0cc9bac8f9f829e1de252b7acb52b7d91fbb39a6、e755f04dea0f1f1c3fe432c52ada7b441a4eaedc、36b4416079126afe456282d20a159f4f25afbb42（挂载入口、共享契约、停止态、挂载测试）。正式固定 Windows Node/Vite+、改后停止态全量回归和真实挂载仍待验收。错误复盘全文已取得并筛查 E-010/E-147/E-240 等相关条目，尚未逐段全文通读。

### E-242 · Sparkplug 挂载路径控制字符正则触发 Lint（PR #290，E-010/E-147 同类复发）

- **现象**：维护者 Vite+ 617 个受检文件零错误但一条 eslint(no-control-regex) 警告；重复格式化不能消除该规则。
- **根因与修复**：原字符类包含 ASCII 控制字符。沿用 E-010 的 charCodeAt 逐码元检查，拒绝 0～31 和 127，保留原非法字符、CSV 注入及路径约束，不关闭 Lint。
- **验证**：修复后实际 Node 专项 10/10，新增 33 个控制字符穷举及合法空格正向测试。协作环境未运行正式 Vite+；Windows 零警告及真实挂载仍待复验。

### E-241 / E-242 · Windows 最终复验关闭

维护者 Windows 快进至 PR #290 修复提交 `08d49577e21edbac6ce6a42f1778c5cfa52cf1eb`，挂载 10/10（282.2611ms）、停止态 16/16（174.8592ms），零失败、取消和跳过；沿用旧提交未改变的临时凭据 11 通过/1 平台跳过，累计 37 通过/1 跳过。共享配置 11 个 TSConfig 消费端、中文文案 653 文件、Vite+ 805 个格式文件/618 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。格式化后工作区干净，无新增格式提交。真实固定候选镜像挂载返回 SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED、退出 0，唯一绑定、停止态隔离、Docker 资源及秘密回收均 true、无残留、明文口令未挂载；实际凭据读取、运行隔离、完整许可、镜像安全、扩展兼容、启动准入及 Broker 启动均 false。E-241/E-242 按 Windows 实测关闭。经维护者授权，PR #290 Squash 合入 main `c605703b6111353f94f000c16dad6d1c512394ae`，Git Tree `cd7ac07aa7d2e37fa6f2713df81d0472ec46e3f9` 与验收提交完全一致。

后续涉及 CLI 双向依赖必须先审查模块有向图，并覆盖正确参数的真实 Node 子进程加载；路径控制字符沿用逐码元检查。新读取探针独立于原停止态入口，不向共享挂载契约添加 CLI 或顶层 await。

### E-243 · Sparkplug 组合镜像 SBOM 读取诊断不足及捕获预算缺陷（PR #294，待 Windows 复验）

- **现象**：维护者 Windows 在 `40e78342d1dfba8a1714acadcc4eff0b94f7d7bc` 对应工作区通过风险专项 10/10（247.1511ms）、共享配置 11 个 TSConfig 消费端、中文文案 659 文件、Vite+ 812 个格式文件/624 个受检文件零警告、Lint 与类型错误、113 份 Markdown 和 Git 差异检查；格式提交已推送。实际风险入口报告“Sparkplug 组合镜像风险取证失败：组合镜像 SBOM 读取”，退出 1，未取得实际 SBOM 或 Maven CVE 证据，故不关闭 PR #294。原错误合并了非零退出、子进程异常与 1 MiB 输出超限；仅凭旧日志不能确定本机唯一根因。
- **修复与防复发**：仅固定形式 `scout sbom --format cyclonedx --platform linux/amd64 local://sha256:固定摘要` 的共享本机 Runner 捕获及风险读取上限提高到 8 MiB，其他 Docker 调用、Maven CVE 与许可材料仍为 1 MiB；保留 300 秒超时、固定身份前后核验、组件数量/深度门禁。诊断区分输出超限、超时、命令缺失、权限、其他子进程异常和扫描器退出异常或输出无效；仅记录固定阶段、退出码与已捕获输出字节数，不回显外部 stderr、路径或原始异常。成功报告补充 `scoutBomBytes` 和 `scoutBomOutputLimit`。不自动重试、切换镜像引用、拉取或重建镜像，不重复基础 JRE 历史 260 项扫描，不创建容器或启动 Broker，风险及启动门禁保持 false。
- **验证边界**：协作 Linux Node.js 22.16.0 实际运行从候选相关函数独立还原的六项原生探针，6/6、0 失败/取消/跳过（319.707009ms）。真实 Node 子进程输出 2 MiB 在原 1 MiB 限额触发 ENOBUFS，在 8 MiB 限额完整捕获；覆盖命令预算隔离、较大 JSON、异常分类脱敏、双流超限及 CVE 旧限额和退出 2。该探针不是完整仓库测试；新增仓库专项三项，预期 13/13，待维护者 Windows 实测。协作环境无法解析 GitHub 域名克隆，未运行全仓 Vite+、文档检查或真实 Scout；错误复盘全文已获取并核对相关条目，未逐段全文通读。共享 Runner 静态回归亦待正式执行。

### E-243 · Windows 容量与诊断回归复验通过

维护者 Windows 在 `00f02b2126dd9cad4800e9eaab34b8711302d26f` 完成风险专项 13/13（351.8078ms）、OPC UA Docker Runner 16/16（78.5007ms）、共享配置 11 个消费端、中文 659 文件、Vite+ 812 格式/624 受检零警告错误、113 份文档及 Git 差异检查；工作区干净，无需格式提交。E-243 容量及诊断代码在上述范围复验通过。真实 SBOM 仍退出 1、stdout 0、stderr 202 字节、无系统错误；2026-12-08 15:04:10+08:00 独立诊断取得 Scout v1.28.0（git cfd5fa8a65edd1216b4a46e6797f1831dc40ae73）原文 `SBOM of image already cached, 244 packages indexed` 与 `could not parse reference: `。244 为缓存索引的全部包计数，不是 Maven 组件数或漏洞数。

### E-244 · Scout 无名称镜像引用在 SBOM 缓存索引后解析失败（PR #294，修复候选待实机）

- **现象及证据**：维护者 Windows 在 `00f02b2126dd9cad4800e9eaab34b8711302d26f` 完成风险专项 13/13（351.8078ms）、OPC UA Docker Runner 16/16（78.5007ms）、共享配置 11 个消费端、中文 659 文件、Vite+ 812 格式/624 受检零警告错误、113 份文档及 Git 差异检查；工作区干净，无需格式提交。E-243 容量及诊断代码在上述范围复验通过。真实 SBOM 仍退出 1、stdout 0、stderr 202 字节、无系统错误；2026-12-08 15:04:10+08:00 独立诊断取得 Scout v1.28.0（git cfd5fa8a65edd1216b4a46e6797f1831dc40ae73）原文 `SBOM of image already cached, 244 packages indexed` 与 `could not parse reference: `。244 为缓存索引的全部包计数，不是 Maven 组件数或漏洞数。
- **候选修复与防复发**：E-244 候选：仓库原固定构建命令使用 `--load` 但不传 `--tag`，原 Scout 使用无名称目标摘要；空引用发生于缓存索引之后，命名元数据或旧缓存兼容问题是依据现有日志的解释，尚未获得 Scanner 内部实现或实机根因闭环。依据 [Scout SBOM CLI](https://docs.docker.com/reference/cli/docker/scout/sbom/)、[Docker 镜像标签](https://docs.docker.com/reference/cli/docker/image/tag/) 和 [Scout 缓存配置](https://docs.docker.com/scout/how-tos/configure-cli/)，新增固定本地别名 `adui-scada-lab/sparkplug-risk:sha256-43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f`。先通过原固定镜像身份和架构核验，再查询精确别名；缺失时仅从固定 Image ID 创建、已有时只复用同身份，其他身份、列表异常、创建失败或漂移即拒绝。SBOM 前、Maven CVE 前后均核对别名实际 Id，保留原目标/平台前后检查；仅扫描本地命名引用，不回退 registry。该操作须独占本机 Docker，不与其他 retag 或清理并发；前后核验不声称提供对抗恶意并发的原子标签锁。
- **边界**：真实入口仅在 Windows 接受新的唯一参数 `--confirm-sparkplug-java-risk-review-with-local-alias`，旧参数拒绝；显式执行可能增加一个持久的本地镜像标签，即使取证失败也保留，不主动删除镜像或覆盖已有名称，不改 Docker 全局配置。入口进程及子进程设置 `DOCKER_SCOUT_NO_CACHE=true`，请求绕过旧 SBOM 缓存，不清理全局缓存；可能重新索引组合镜像全部包，但 Maven CVE 仍限定 maven，不执行原 JRE 260 项历史 CVE 扫描。仅精确本地 SBOM 命令形式允许 8 MiB，其他输出、超时、组件门禁不变；新增空引用脱敏故障分类。报告补充 `scannerReference`、`scanAliasCreated`、`scanAliasRetained`；风险接受、完整许可及启动门禁保持 false，不重新构建、下载、导出、启动镜像或容器，不连接设备。
- **验证**：协作 Linux Node.js 22.16.0 使用独立还原的别名函数和容量判断、简化替身 Runner 实际通过六项探针，6/6、零失败/取消/跳过（111.065181ms），覆盖创建、复用、冲突、列表及创建失败、漂移、捕获范围；并非完整仓库专项或真实 Scout 验收。新增三项仓库专项，预期风险 16/16、OPC UA Runner 16/16；正式 Windows Vite+ 与真实扫描仍待复验。协作容器 DNS 不能直接克隆 GitHub；错误复盘全文已获取并核对相关条目，未逐段通读。

### E-243 / E-244 · 固定组合镜像风险取证最终复验关闭

维护者 Windows 在最终格式化提交 `6f0ef54fd02f4c08eed98c9c1d2c6f0397397769` 风险专项 16/16、共享 OPC UA Runner 16/16、Vite+ 812/624 零警告错误、文档 113 份及 Git 差异检查通过。真实 Scout 创建及复用固定本地别名两次均退出 2，实际 SBOM 708143/708203 字节；不是输出容量问题，别名与旧缓存绕过同时改变，未单独隔离验证 Scanner 唯一内部根因。PR #294 已合并 main `473ba7d0`，Git Tree 与验收一致。完整报告已接收，实际 Maven 37 项、官方缺项 18/额外 10，扫描原文和五份许可材料摘要复核一致。关闭的是取证故障，不是漏洞、安全、完整许可或运行准入；见 [实际风险与许可处置评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。不重复已完成扫描或 JVM 验收。

### E-245 · Sparkplug 客户端方法脱离接收者触发类型感知警告（PR #298，已复验）

维护者首次专项 9/9，但 Vite+ 报两处 `typescript(unbound-method)`。与 E-016 同类：`apps/gateway/src/sparkplug-client-main.mjs` 直接保存 `observation.assertObserved`，`scripts/sparkplug-client-session.cases.mjs` 直接提取 `f.ports.createGateway`。前者改为箭头函数调用原对象，后者使用 `bind(f.ports)`，仅两行改动，不关闭规则、不修改协议或断言。维护者快进 `166f3020` 后实测 9/9、819 个格式文件及 631 个受检文件零警告、Lint/类型错误。经授权 Squash 合并 `4be7245d`，Git Tree 一致。后续回调传递和测试替身保存方法必须保留接收者；不能仅凭 Node 测试通过判断类型感知 Lint 通过。

### E-246 · MC 模拟器监听关闭不能代替已接受 Socket 的 close 确认（候选阶段局部修复）

- **实际现象**：协作 Linux Node 22.16.0 首轮 MC 定向专项 9/10，第二项在 driver.close 与 simulator.close 返回后断言 activeConnections=0，实际为 1。未提交失败版本；不能把 server.close 回调解释为每个 Socket 的用户态 close 监听均执行完成。
- **最小修复**：模拟器在关闭前为当前已登记 Socket 建立独立 close 等待，与 server.close 的监听关闭同时收敛，销毁本次已登记连接并等待全部 Promise 完成；保留原资源归属、固定端口及报文。修复后真实定向 10/10、1786.86484ms，零失败、取消及跳过；正常用例再次验证 activeConnections=0 并实际重新绑定固定端口。仅为局部候选，不等同正式 Windows、共享 Host 或生产网络验收。
- **防复发**：监听关闭、连接关闭事件及端口可重绑分别核对，不能通过 sleep、清空台账、扩大权限或假造资源状态掩盖竞态。正式 Vite+ 与完整仓库专项待复验。

> **2026-12-08 · E-246 Windows 正式复验关闭**：维护者 PR #301 实测 MC 12/12（含真实重放、分片、重新绑定和共享 Host 两场景）、Registry 16/16，Core 构建、Gateway 类型及 Vite+ 827 格式/639 受检零警告错误、113 份 Markdown 检查通过。最终格式提交 `847f7e8f` 三个文件未发现逻辑或断言变化；授权合入 main `681cafdf`。本机有限实验资源关闭验收通过，不代表生产运行。

### E-256 · 可信采集目录 SELECT 换行断言及未知字段类型收窄（PR #308，局部修正）

- 首轮实际 Node 联合专项 26/27：新增目录查询的 SELECT 后是合法换行，旧测试仅允许 SELECT 加空格，导致正向事务断言失败。改为匹配 SELECT 后空白，保留固定 SQL、只读命令、回滚关闭和所有负向校验；修复后 27/27。
- 局部 TypeScript 5.8.3 checkJs 发现 public Schema owner 来自 unknown 字段，不能直接传给字符串数组 includes。先验证 typeof 为 string，再比较固定所有者，不用类型强制断言。修复后局部检查仅有原宿主动态导入的 Docker Runner 未恢复错误；未宣称正式类型检查通过。
- 防复发：命令类别测试应覆盖合法空白，不依赖排版；外部目录字段先做实际类型收窄。联合回归及语法通过，正式 Vite+、真实 SQL 待验收。编号避开开放 #306 的 E-255，不调整旧编号。

### E-257 · 共享依赖目录标识被旧敏感目录断言误判（PR #308，局部修正）

- **实际现象**：本轮 V8 适配执行事务套件首轮 23/24，旧断言以 SQL 包含 pg_authid 任意字符串为拒绝条件，新固定 pg_shdepend 查询仅通过 regclass 指定被引用对象类别，也被误判为读取敏感目录。
- **根因及最小修复**：区分引用目录标识和实际 FROM/JOIN 读取；检查身份仍禁止 FROM/JOIN pg_catalog.pg_authid、pg_subscription，正向额外确认固定 refclassid。未扩大权限、未改变共享依赖 SQL。最终 V8 适配 24/24，使用实际候选原文及有限 Node 内置替身，不是正式 Node 或真实数据库验收。
- **防复发**：SQL 安全结构断言应识别实际读取对象而非仅检查子串；保护敏感行的读取边界，保留真实低权限连接及系统 ACL 负例，严禁将测试替身视为数据库授权或运行证明。Windows 正式验证待集中执行。

### E-258 · 可信采集专项脚本扩展后共享配置精确断言未同步（PR #308，静态修正待正式复验）

- **实际发现**：远端 d9587e7e 的 package.json 已将 `test:gateway:trust:boundary` 接入 psql 专项，但 `scripts/check-shared-config.mjs` 仍只允许原事务测试文件；本轮扩展 `test:gateway:trust:host` 时复核发现这一遗漏。此为源码逐字比较发现的配置不一致，未执行正式 `config:check`，不虚构失败日志。
- **最小修正**：仅同步两个入口对应的精确命令字符串，保留既有 ready 包含关系及真实宿主预检禁止接入 ready 的断言；不放宽检查器。实际 JSON 解析和两处精确字符串核对通过，正式 Windows config:check/Vite+ 待集中验收。
- **防复发**：凡调整 package.json 的固定测试命令，必须同步搜索共享配置检查中的精确约束及相关入口，并在正式环境执行 config:check；替身测试通过不代表配置链路通过。

### E-259 · 原生工具审核夹具回调形参与联合类型收窄（PR #308，局部修正）

- 实际 TypeScript 5.8.3 局部 checkJs 首轮报告 TS2554（默认夹具修改回调无形参却以 config 调用）及 TS2339（索引描述符联合类型并非每个分支都有 annotations）。
- 修正：默认回调保留显式形参，访问证明条目时用 assert.ok 与 in 检查实际收窄；不添加类型强制断言。重新执行两个完整 MJS 的局部 checkJs、node --check 和 node --test，均通过，新测试 7/7。
- 防复发：夹具回调的形参与实际调用一致；异构外部描述符先证明目标属性存在再访问。正式 Vite+ 和全仓检查仍待验收。

### E-260 · 原生工具非 root 版本探针可能无法读取 root 所有的私有检查器（PR #308，局部修复）

- **现象与根因**：专用宿主上下文检查器以 0600 写入，旧 Dockerfile 本地 COPY 未设置模式，后续 UID/GID 10000 通过只读跨阶段 bind 导入该文件。Docker 官方 COPY 保留本地文件权限，协作 Linux 实际以 UID/GID 10000 导入独立 root 所有的 0600 MJS 得到 EACCES，改为 0444 后成功。未运行真实 Docker 构建，不能声称维护者已发生该构建故障。
- **最小修复**：仅将镜像内检查器 COPY 设置 --chmod=0444；宿主临时文件保持 0600，非 root、禁网和只读 bind 不变，不扩大最终运行权限。新增静态回归同时核对上述四个条件。
- **验证与防复发**：实际两组原生工具专项基线 15/15，修复及新增构建身份绑定后 20/20、零失败/跳过/取消；三个变更 MJS 语法、四份 MJS 局部 checkJs 通过，详见 VALIDATION。设计跨阶段 bind 和非 root 版本探针时必须分别核对源文件权限、COPY 模式、最终 UID/GID 及真实读取，不用 root 探针代替。正式 Vite+、真实 Docker 构建及供应链证据待复验；不批准启动或数据库操作。

### E-261 · Zstd 截断仍可返回完整解压数据及 info 返回类型不匹配（PR #308，局部修复）

- **现象**：原生工具归档初版八项 Node 通过，局部 TypeScript 5.8.3 checkJs 实际报 TS2339（声明返回 Buffer，不含 engine；buffer 属性被识别为 ArrayBuffer）。随后 Node 22.16.0 独立实测：压缩一万字节相同文本，带校验尾部 Zstd 帧共 23 字节，截断最后 1、2、4 字节后仍返回全部原始内容，engine.bytesWritten 分别等于 22、21、19；同样的 gzip 尾部截断报 Z_BUF_ERROR。仅以输出 DiffID 及输入消费长度判断压缩流完整是错误假设，未取得真实镜像故障。
- **修复及防复发**：对解压 info 返回先保留 unknown，以实际 Buffer、engine、bytesWritten 结构核验而非类型强制断言；根据 RFC 8878 限定 Zstd 单个无外部字典普通帧，校验帧头、窗口大小、块计数/边界、最后块及可选校验尾部长度，拒绝额外帧，仍核对完整消费、解压预算与 DiffID。独立拒绝错误压缩或尾部与原始 Blob 不一致，不降低其他身份或准入门禁。
- **局部验证**：最终四组真实 Node 38/38（207.319446ms，零失败、取消、跳过），新增十项含截断及额外帧拒绝；两份语法检查、局部 checkJs 通过。原生工具实际镜像、完整 Windows 固定工具链、真实 Docker 归档及供应链尚未验收；保留保守兼容范围，不将摘要通过冒充文件系统内容或安全通过。

### E-262 · 原生工具回执测试报告字面类型推宽（PR #308，局部修复）

- **现象与根因**：新增七项 Node 专项初轮通过，随后局部 TypeScript 5.8.3 checkJs 真实报 TS2322，测试变量 report.sourceCommit 被推宽为 string，多个准入 false 也可能推宽为 boolean，无法匹配原构建准备器的固定字面类型。另有未恢复的 Docker Runner 动态导入 TS2307，属于局部环境缺件。
- **修复**：固定输入加载器声明使用既有准备器返回类型的 Omit（仅去掉 context）；固定材料报告及测试夹具复用对应类型，不放宽字面值、不使用类型断言。局部声明替身仅用于未恢复的 Runner，不提交到仓库。同步中文 JSDoc，不改变生产构建定义或检查器字节。
- **验证与防复发**：最终五组 Node 45/45（264.964054ms），三份 MJS 语法及局部 checkJs 通过。测试替身必须按真实报告类型约束且保留所有 false；正式 Windows Vite+、全仓检查、真实材料、Docker 和数据库验收待执行，不将声明替身当成正式工具链验证。

### E-263 · 原生工具导出 CLI 引用未导出的回执读取函数（PR #308，局部修正）

- **现象及根因**：恢复上一轮本地导出代码及 12 项测试时，核对真实回执模块发现 readOriginalReport 尚未公开，而局部声明替身已声明该导出。正确确认参数下真实 CLI 因该缺口无法进入原构建回执拒绝阶段；新增 Node 回归在未补齐导出的实际回执源码上 0/1、退出 1，得到通用脱敏错误而非固定阶段。不是 Docker 或数据库故障。
- **最小修复**：仅补充原函数 export，保持有界标准输入读取和原回执入口行为；保留 12 项已有测试，新增长期真实 CLI 子进程回归，输入缺少回执目录的空 JSON 对象，断言退出 1、无信号、无 stdout、固定脱敏阶段。原导出生产代码字节不变。
- **防复发及验证**：先核对实际跨模块 export，不能以声明替身代替真实模块链接；正确确认参数须真实启动进程，验证到达预期安全拒绝阶段。协作 Linux Node 22.16.0 已恢复上一轮两份本地候选，先实际复跑原 12/12，再增加正确确认参数下的真实 CLI 子进程回归。旧回执模块未导出 readOriginalReport，新增用例复现 0/1（退出 1，通用脱敏错误），仅补齐该函数 export 后完整新专项实际 13/13（916.252931ms，零失败、取消、跳过）。三份 MJS node --check 通过；TypeScript 5.8.3 对新增两份 MJS 局部 checkJs 通过（四份依赖声明替身）。CLI 回归使用真实导出和回执源码，其他五个未恢复模块使用调用即退出 97 的局部运行替身；无真实 Docker、固定 Git 材料或数据库访问。三个最终实测 Git Blob：export 35f88675e7ab6f499db71365bc48bc37d0a1604f、cases 3990f26760be3df0cc20c07c870f36c0cfbbcacb、receipt 2bf0eccb4cc9c0d61918f20f2220914b0b36654d。共享配置精确入口及 package JSON 静态核对通过，ready 原命令不变；集中预计 159 项（146+13），本轮仅实际执行上述 13 项，不把上轮历史实测累加为本轮通过。正式 config:check、Vite+、中文、文档、真实 Docker 归档尚待维护者集中验收。
- **交付边界**：上一轮仅创建生产 Blob；本轮恢复本地文件，精确核对两份最终源码及回执 Blob 后进行原子树、提交与非强制分支更新。未逐段重读错误复盘全文，已重新获取并审核相关条目；不扩大既有安全范围。

### E-264 · 内层 TAR 同层链接父路径与 whiteout 预检遗漏

- **实际问题**：首轮 12 项模型回归 11/12。同层符号链接父路径与子 whiteout 同时存在时，原 whiteout 预处理只查询低层目录，漏掉同层父路径冲突，负向断言未抛错。
- **修复**：在应用 whiteout 前登记同层条目并验证每个声明条目的祖先不为非目录；保留同层添加不被 whiteout 删除的 OCI 语义，拒绝经符号链接写入，不放宽路径限制。保留复现用例。
- **验证**：局部 Node 22.16.0：首轮模型 11/12，复现同层符号链接父路径与 whiteout 冲突未拒绝，修复预检后模型 12/12（81.69759ms），新完整专项 17/17（449.227392ms）；最终三组实际 42/42（1111.268934ms，0 失败、取消、跳过；新 17、基础层 12、导出 13）。四份 MJS node --check 通过；TypeScript 5.8.3 局部 checkJs 通过（Docker Runner、构建读取器、回执三份局部声明替身）；原中文检查器在四份变更代码及六份空配置占位文件的独立夹具中实际检查 10 个文件通过，不代表全仓通过。运行复用真实 OCI、身份、基础层、导出、回执及构建读取器代码；未恢复的构建模块和 Docker Runner 使用调用即退出 97 的运行替身，未提交替身。正向使用合成 OCI raw/gzip/Zstd、独立合成基础元数据、回执端口替身及真实 Node 二进制子进程代替 Docker，覆盖恶意内层摘要自洽拒绝、回收及 CLI 空报告拒绝。此前独立归档专项文件恢复遇压缩传输距离错误（E-171 类），未重新执行该旧专项 10 项；恢复的实际归档与身份模块 Blob 已核对。没有真实 Docker、官方六份基础原始元数据、固定 Git 材料或数据库访问；固定 pnpm/Vite+、全仓 config:check/messages:check/docs:check 及真实归档待集中验收。重新获取 AI_MISTAKES 全文并筛查相关条目，未逐段通读。
- **边界**：最终实测并上传的 Git Blob：filesystem db0c8884b698b970b5e9e7876f620363ea860713、filesystem-run 020ad301cc26a4106b12bb3530e2f354cf37255b、filesystem cases c667e9b6c4252f4c0329763f9c5477b4ee6bdc20、archive 665ec07aba52401e2921ec43dff4fcadb9b7bc64。根 package JSON 和共享配置精确命令静态核对通过，ready 原值不变。集中预计 188 项（171+17），不把历史实测累加为本轮通过。 未支持归档语义仍拒绝，真实镜像适配和完整安全审核待集中验收。

### E-265 · 原生工具归档静态反向导入形成 CLI 顶层 await 依赖环

- **实际现象及根因**：新增载荷审核首轮原有三组实际 41/42，旧导出 CLI 正确确认参数的回执拒绝回归失败，实际退出码 13，预期 1。新增归档模块静态导入基础层编排模块，后者静态依赖导出模块；导出 CLI 顶层 await 动态加载归档，形成未完成的模块求值环。此为协作 Node 实际失败，不是 Docker 或数据库故障。
- **最小修正**：删除归档对基础层编排的反向导入，由载荷编排从独立基础证据取得冻结有序 DiffID，纯归档内核验证非空有界逐层摘要前缀；原基础编排仍核对完整独立证据，不能仅以调用者自报层数绕过。保留旧真实 CLI 正向确认参数拒绝回归及新增固定载荷 CLI 回归，不以替身声明证明模块链接成功。
- **实际验证**：协作 Linux Node 22.16.0 先复跑上一轮三组 42/42（1174.382783ms）。接入固定载荷时首轮原三组 41/42，旧导出真实 CLI 退出 13 而非预期 1，定位归档静态引用基础层编排模块、基础模块又引用正在动态加载归档的导出入口，形成顶层 await 依赖环（E-265）。删除该反向导入，以有界独立 DiffID 列表在原归档内复核前缀，基础编排仍独立验证原完整证据；原三组恢复 42/42（990.990627ms）。新增 10 项并入已有 filesystem cases，完整该组 27/27（917.696827ms），最终三组实际 52/52（1108.85038ms，0 失败、取消、跳过）。五份变更 MJS node --check 通过；TypeScript 5.8.3 局部 checkJs 通过（原三份局部依赖声明替身，回执声明增加实际已存在的输入复验导出）。原中文检查器 Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在五份变更代码及六份空配置占位文件上实际检查 11 个文件通过。正向测试使用从固定 Git Blob 还原并重算一致的真实 Server Manifest 金样，其余包清单、Node/CLI、OCI 和独立基础/输入证据为合成夹具；真实 Node 子进程二进制、原归档/文件系统/基础层/导出编排及回执空报告入口实际执行，Docker、正向回执、固定材料加载使用替身。测试子进程参数改用 gzip 后 Base64，仅为避免 Windows 长命令行，子进程仍输出原始归档字节。独立旧归档十项未在本轮执行；无 Docker、官方六份元数据、实际固定材料或数据库访问。固定 pnpm/Vite+、全仓 config:check/messages:check/docs:check 及真实归档待集中验收。重新取得 AI_MISTAKES 当前全文并核对最新 E-264 及上一轮已读取的相关条目，未逐段重新通读全文。
- **边界**：最终实测源码 Git Blob：payload a46726498b6be86b91990d1bf6022ce95f2cf77f、payload-run da9a73c8ebfddb06e3d87db889daf00b7d3ff6af、filesystem b8cd334d1b8d164e9e5b4c956666c50a0ed59013、archive 6ab7ceffa9dfdde6778ad8f43a115039dd93cb4e、filesystem cases c7bdacfb31505ce3c2b90b20c7dab168e6971d09。根 package JSON 与共享配置精确断言静态核对通过，原 `test:gateway:trust:boundary` 及 ready 字符串不变；真实新入口不进入默认质量链。集中预计 198 项（188+10），本轮实际仅 52 项，不把历史实测累加。 所有真实运行、内容安全及数据库准入保持关闭。

### E-266 · 固定锁图夹具遗漏可选循环边计数

- **实际现象及根因**：新增十项首轮 Node 回归 9/10；合成图的 optional 包依赖返回 Prisma，正向测试预期兼容边 7 条，实际逐边核对为 8 条。错误属于测试预期，不是生产图遍历重复计算。
- **最小修正**：修正夹具预期为 8 条并删除一处无效字符串替换，保留循环、必需边提升可选快照、平台排除和 peer/补丁上下文断言，不修改生产遍历门禁。
- **验证及边界**：协作 Linux Node 22.16.0 新增十项专项首次实际 9/10，正向夹具预期少算 optional 返回 Prisma 的循环边，实际兼容边 8 条；修正预期计数及无效重复字符串替换后实际 10/10（215.899735ms，0 失败、取消、跳过），三份新增 MJS node --check 通过，TypeScript 5.8.3 strict checkJs 局部通过。Graph 模块为本地完整实测源码；固定锁 CLI 局部依赖使用原固定材料记录及实际校验函数的精简副本，未恢复完整构建模块；本地真实 Git 缺失对象拒绝及 Node CLI 缺确认拒绝通过，真实完整固定 Git 对象正向 CLI 未执行。完整实际锁的纯函数执行为 V8 而非 Node 全入口；未实际复跑旧 198 项、全仓 Vite+、中文文案、config:check、docs:check、Docker 或数据库。已重新读取当前相关文档与错误复盘相关条目，未逐段重新通读全文。新增测试已接入既有 test:gateway:trust:boundary，并同步共享配置精确断言，package JSON 静态核对通过；ready 原字符串不变，真实固定 Git 复验独立执行。集中预计 208 项（198+10），本轮实际仅 10 项。
- **实测源码**：本地最终 Git Blob：lock-graph 078afd78f0e42b77d913eae0b734f0aaca1e3355、lock a5727b0c3dc1f19c2443d9272a7d4299cd849a05、lock cases f58c804f51b9309abb38c53a6c2613c597b7a24f，均与创建的远端 Blob 一致。

### E-267 · 内层模型恢复 Base64 截断（E-171 同类交付问题）

- **实际现象及根因**：从远端恢复原内层文件系统模块时一次手工传输截断，Base64 解码 Incorrect padding，未生成错误候选文件，也未更新分支。
- **最小修正**：停止该次传输，按远端原始源码分段恢复，实际 Git Blob 复核为原 b8cd334d1b8d164e9e5b4c956666c50a0ed59013；仅新增封存目录枚举后精确匹配 af5c20a0ec4314d1404ec81380cb7efe849081a2，再执行真实 USTAR 回归。
- **验证边界**：协作 Linux Node 22.16.0 实际运行新增比较核心 12/12，再按真实远端 Blob 恢复原内层模型并增加封存目录、真实 USTAR 相对符号链接、悬空 workspace 与多余入口回归，14/14；补齐独立锁绑定与同槽位普通目录替代拒绝，最终两组实际 26/26（新增 16、既有固定锁 10；265.362996ms，0 失败、取消、跳过）。真实锁解析器及真实内层 TAR 模型参与新增测试；锁、包清单、归档层为合成夹具，部分纯比较用例使用封存接口替身。四份本地变更 MJS node --check 通过，核心、测试及其导入的锁图/文件系统模块 TypeScript 5.8.3 strict checkJs 局部通过。原构建模块仍为前批精简固定材料校验副本，仅用于旧锁专项。恢复文件时一次 Base64 传输截断导致 Incorrect padding，未生成候选文件；改用原文恢复并重算原 Blob b8cd334d1b8d164e9e5b4c956666c50a0ed59013，增加目录接口后精确匹配远端 Blob，记录 E-267。未恢复完整 OCI、载荷及 Docker 编排源码到本地；这三份接线的变更通过远端原文锚点逐项静态核对，未实际运行新 CLI 全导入、正向 OCI 编排、正式全仓类型/Lint/中文/文档、真实 Docker、实际包和数据库。已获取当前错误复盘并筛查相关条目，未逐段重新通读全文。
- **最终证据**：本地最终实测/检查字节 Blob：dependencies ebaca580c01f5c5c0b857ecc7818112519a99ded、cases 22c42660c4f75a93430f9213b8ba21de0e94f3e0、filesystem af5c20a0ec4314d1404ec81380cb7efe849081a2、dependencies-run 49ab9c1afb06668f8ceb4f657ca911b1d14cd672（该入口仅语法检查）；远端静态接线 payload 7590f6f37c1e0589c40eadcc01098c744de61e3d、archive fc252860eee62652e50cd7e2ce40adcd505fbdf0、payload-run 2adf41bc8dc7d90c024a51c890893d4da3dc869c。同步 test:gateway:trust:boundary 与共享配置精确断言；ready 原命令不变，实际入口独立确认。集中预计 224 项（208+16），本轮实际仅 26 项。

### E-268 · 原件目录缺失回归的 rmSync 参数错误（候选阶段局部修复）

- **现象**：新增绑定初始 13/13；补充固定目录缺失用例后实际两组 25/26，测试准备阶段 rmSync 对目录未启用 recursive，Node 22.16.0 抛 ERR_FS_EISDIR，未进入原件目录拒绝断言。这是协作测试夹具错误，不是生产目录读取、Docker 或数据库故障。
- **最小修复与防复发**：仅将该次已知专用临时目录删除调用改为 rmSync(l.directory, { recursive: true })，保留实际不存在目录及零文件读取断言；生产读取器仍不删除任何资源。创建、删除及关闭类测试须核对真实 Node 文件系统 API 对普通文件和目录的不同参数要求，不能将测试准备失败当成业务拒绝。
- **复验**：两组实际 26/26（252.511643ms，零失败、取消、跳过），两份语法及局部 TypeScript 检查、隔离中文文案通过，最终测试 Blob c7be8720f2421967013366f4565aaab7899f558c。绑定与原件读取使用实际远端函数片段，独立固定证据为合成夹具，Windows/Vite+、完整仓库、实际原件及真实操作仍待集中验收。

### E-269 · 固定补丁候选本地传输不一致及临时探针变量遮蔽

- **现象**：协作恢复候选源码时两次原始 Git Blob 重算为 506b32dacb0454cd4edc3b8c3cecbf1e7cc139c6，与预期 d8bed7edf090977b5970fb139fe812b6ec5ecf11 不符，恢复器在写文件前拒绝；未得到完整本地实测源码。第一次 V8 测试适配器 SHA-256 中内部变量 a 遮蔽外部字节数组，触发暂时性死区 ReferenceError，未执行仓库断言。均是协作工具问题，不是生产模块已证实的缺陷。
- **处置及防复发**：拒绝使用不匹配的恢复字节；停止本轮压缩传输，不用错误文件代替原件。适配器外层字节数组改名 arr，先核对已知摘要向量，再用实际候选源码执行八项原始断言，8/8、53 个断言；正式 Node 源码恢复未完成，适配器不提交。新增测试两处故意违反字面类型的输入仅增加显式 unknown 双重类型转换，未改运行断言。禁止把适配器通过记为原生 Node 或正式 Vite+ 验收；后续逐文件/分块校验原始 Git Blob 后再执行正式专项，详见 VALIDATION。

### E-270 · 临时宿主适配器未支持顶层 await

- **现象：** 同进程双容器候选回归的临时同步 Function 适配器加载含顶层 await 的宿主模块时 SyntaxError，尚未执行断言。
- **处理：** 改用 AsyncFunction 装配原模块体，并限制 Node API 替身；未为适配器改变生产模块或放宽启动约束。
- **验证：** 原生工具完整 Node 14/14；宿主最终同步子集 V8 适配 15/15，后者不是 Node ESM 或完整异步宿主实测。后续优先恢复完整源码使用原生 Node 执行正式组，禁止将适配器证据记作真实 Docker 或正式质量链通过。

### E-271 · 双容器过渡测试空数组推断为 never[]（候选局部修复）

- **现象**：新增过渡专项原生 Node 8/8，但 TypeScript 5.8.3 strict checkJs 首轮报告 TS2322 与 TS2345，测试夹具 networkMemberIds 初始为空数组导致后续赋值和 push 不接受字符串。
- **修复与防复发**：仅为该名册加中文 JSDoc string[]，保留正向网络成员变化及额外工具成员拒绝，不能通过删减断言回避类型错误。对先为空后填充的测试名册明确元素类型，再执行局部类型检查和专项。
- **验证**：最终实际原生 Node 8/8、两份 MJS 语法及局部 strict checkJs 通过（见 VALIDATION）。正式 Vite+、完整宿主和实机未验收。

### E-272 · 双容器过渡候选文件传输缺少末尾 LF（候选局部修复）

- **现象**：协作环境通过临时变量恢复新文件时末尾 LF 未保留，本地过渡源码 Blob 952374b4489bba354cec2752d9c6cf113cce77fe 与首次远端候选 b2206d0f02408637eb8edecbaf867755f9909c9a 不一致；传输校验拒绝进入分支。实际字节检查确认差异为末尾 LF，非生产逻辑错误。
- **处置与防复发**：补齐两个本地文件末尾 LF，重新实际执行两份语法检查、strict checkJs 及完整八项 Node 回归，最终本地与远端 Blob b2206d0f02408637eb8edecbaf867755f9909c9a、5a31776219179e14e55b2cda9f812ce9130b444e 完全一致。继续在提交前核对最终实测字节而非规范化近似源码；正式仓库格式、质量及实机待集中验收。

### E-273 · SCRAM 方向门禁的跨函数阶段收窄（PR #308，局部修正）

- **实际现象**：新候选首轮 TypeScript 5.8.3 strict checkJs 报告 Node 声明路径不正确，且 accept 函数第一次排除 ready 后，类型控制流未识别 review 对闭包 phase 的修改，后续比较 ready 触发 TS2367。未发生真实数据库故障。
- **修复与防复发**：选择协作环境既有 Node 声明目录，将阶段到允许方向的判断集中为 expectedDirection()，不强制类型转换、不关闭 Lint；追加实际运行非法方向的拒绝（含运行时 undefined），并覆盖长度及启动参数上限。跨函数状态变化应重新取得当前状态投影，不依赖此前收窄。
- **验证**：最终两份 MJS 语法、局部 strict checkJs 及 14 项原生 Node 测试均通过。合成帧不证明 SDK 认证；完整 Vite+、固定 SDK 及实际数据库仍待集中验证，详见 VALIDATION。

### E-274 · 固定 SDK 回环测试 Socket data 的字符串联合类型（PR #308，局部修正）

- **实际现象**：协作 Linux Node 22.16.0 初版真实 SDK 合成专项 15/15；TypeScript 5.8.3 strict checkJs 报 TS2322、TS2345、TS2322，分别涉及 Buffer.concat 的输入、forwardServer 参数及最终批次拼接，Socket data 的类型声明包含 string 与 Buffer。不能把运行时二进制场景成功视为类型检查通过。
- **最小修复与防复发**：在合成对端及受控桥接两个 data 回调进入字节处理前实际 assert.ok(Buffer.isBuffer(...)) 验证并收窄，保持原拒绝路径、预算与协议断言，不用类型强制转换或放宽规则。增加继承 PGHOST 的子进程拒绝回归，继续使用固定原件并登记独立失败回收。
- **验证边界**：最终两份 MJS node --check 与局部 strict checkJs 通过，真实 SDK 16/16（827.032996ms），全新目录重验原件及同字节复跑 16/16（919.298771ms），零失败、取消、跳过、todo。最终 Blob material 723eb5b7f253555b8d5a9f84d428a76606df5d67、cases 94276bcf516106cf80fd538a5f3160a2ce55fd92。不是正式 Vite+ 或 Windows 验收；不修改生产门禁、依赖、锁或实际数据库。详见 VALIDATION 与 ADR-0080 第 11.8.58 节。

### E-275 · 固定 RC25 锁图投影转写遗漏空依赖数组（独立实验）

- **实际现象**：临时投影 JSON 首次转写得到 133 个坐标、132 个依赖数组、205 条边；单看边数仍一致，不能装配。未修改仓库锁图解析器或实际依赖。
- **处理与防复发**：从实际固定锁图输出非空边的显式索引，按完整 133 索引恢复空数组；同时核对坐标及逐槽位数组长度、整图独立 SHA-256（16bfffb4d7438bf25bf211e18183a21b3092e0cff38212bd994e9b2a7258697b）以及 SRI 名册摘要，实际装配和全新目录复跑通过。不能以总边数一致代替逐槽位对应关系，后续优先直接复用现有锁图解析器，不人工转写生产名册。
- **验证边界**：独立合成实验 133 槽位、205 兼容链接及 5690 文件实际核验，正式仓库代码、pnpm 安装和真实镜像未验收。见 ADR-0080 第 11.8.61 节。

### E-276 · RC25 Driver descriptor 隐式目标会话设置遗漏（独立实验）

- **实际现象**：真实固定 Node 24.18.0 首次公开控制接线探针导入通过，显式 connect 进入合成 descriptor 时断言 options 为 undefined 失败；实际 Framework 自动注入 {sessionSettings:{DateStyle:"ISO"}}。
- **处理与防复发**：依据真实发布原件的 withSessionSettings 和实际调用修正精确 options 断言，不能忽略未知设置或任意选项。后续实际同连接交接必须独立核对该目标配置、连接身份、输出 GUC、事务以及恢复与资源回收，避免默认 Driver 自行建立新连接或将上游 close 返回当作回收。真实自省还会在事务内探测并临时设置/恢复输出格式，事务外自行开启并回滚事务，不能仅按 SELECT 前缀授权。
- **验证边界**：合成只读三次调用、重复连接/并发一次性消费、关闭拒绝对照与事务内外原生自省实际复跑日志一致；未发送 SQL、未建立真实连接，不代表真实同连接认证、规划或正式质量通过。见 VALIDATION。

### E-277 · 固定 Node 24 测试运行器自动注入内部 worker 环境变量（PR #308，已局部修复）

- **实际现象**：使用已独立验证的固定 Node 24.18.0、清空环境、原十四包精确名册，首次实际运行旧 SDK 专项在 loadFixedPgFixture 环境断言处失败。独立空测试观察 Node 自动注入 NODE_TEST_CONTEXT=child-v8 与 NODE_TEST_WORKER_ID=1；即使使用 --test-isolation=none 仍有 NODE_TEST_WORKER_ID。旧精确名单仅允许 NODE_TEST_CONTEXT，导致标准测试入口拒绝。
- **最小修复与防复发**：只增加精确 NODE_TEST_WORKER_ID 名称，保持其他环境拒绝、PGHOST 负向及材料完整性断言；不能为兼容新版 Node 改成任意 NODE_ 前缀白名单。变更运行时版本时先观察无秘密空进程/测试运行器的实际环境键，再执行原拒绝回归。
- **验证边界**：原 SDK 16/16，新增同连接场景后 20/20；最终与传输门禁 24/24 联合 44/44，固定 TS6.0.3 局部 strict checkJs 与语法通过。未执行完整 Windows/Vite+ 或真实数据库。详见 VALIDATION、ADR-0080 第 11.8.62 节。

### E-278 · 独立 RC25 材料槽位的静态导入无法由仓库类型解析器定位（PR #308，局部修复）

- **实际现象**：独立固定 Node 真实公开入口接线首轮 34/34，随后固定 TypeScript 6.0.3 局部严格检查实际产生五项 TS2307；静态入口导入在测试文件的类型解析路径中查找依赖，而运行时由已核验的独立槽位及 registerHooks 解析，不是项目 workspace 安装目录。
- **修复与防复发**：动态导入仅接受五个固定公开入口，仍审核完整材料及实际解析依赖边，检查公开组件、descriptor 身份与实际函数导出，再以最小结构化类型描述受信合成端口。没有引入依赖、修改锁、禁用类型检查、扩大导入范围或使用第三方替身冒充实际运行。类型检查应区分 workspace 解析与独立材料运行边界；结构化局部通过不代表上游全部声明兼容。
- **验证边界**：最终固定 TS6.0.3 strict checkJs 及真实联合 61/61，未执行正式 Vite+ 或 Windows；见 VALIDATION。

### E-279 · 固定 pg 只读材料副本的篡改测试在非 root 下 EACCES（PR #308，局部修复）

- **实际现象**：首次最终联合以非 root 运行，61 项中 60 通过、1 失败，旧材料篡改测试在临时副本 package.json 的 writeFileSync 得到 EACCES。原始材料及新的四项真实 RC25 接线均未出现该故障。
- **最小修复与防复发**：只在已独占临时副本上 chmod 0600，再执行原等长篡改与额外文件负例；原始文件只读、完整性断言与权限门禁不变。新增材料篡改亦只在独立副本中执行。固定原件应保持只读，负例需在非 root 可写的明确临时副本中构造，不能以 root 权限掩盖夹具问题。
- **验证边界**：最终非 root、固定 Node 联合 61/61，零失败/取消/跳过/todo；无实际数据库或正式全仓验收。详见 ADR-0080 第 11.8.63 节及 VALIDATION。

### E-280 · RC25 合成契约遗漏 roots 导致反序列化失败（PR #308，局部修复）

- 实际原件探索首次 schemaVerify 和 dbInit 均返回 CONTRACT.VALIDATION_FAILED，底层 validateRoots 在 Object.entries(undefined) 处失败，零目录请求。根据固定 RC25 校验源码补齐空 roots 对象，并核对测试列 pg/int4 对应 codecId pg/int4@1。实际空目录及缺表验证、计划预览随后通过；未改变第三方校验或正式契约。
- 防复发：可选结构声明不等于当前版本运行时接受缺失字段；使用固定公开接口实际验证最小夹具。此为合成契约探索失败，不是真实数据库错误。

### E-281 · RC25 计划 ResultImpl 被当作普通 JSON 对象（PR #308，局部修复）

- 实际新增专项首轮 3/4，计划返回的真实 ResultImpl 含原型及 _failure 属性，不能与 JSON 序列化投影做深比较。核对固定 orm-framework 的公开 ok/value 访问契约，在确认 ok 后仅比较公开 value 的完整计划，保留精确预览与未执行断言。修正后 4/4，扩展反例后最终 6/6。
- 防复发：JSON 输出形状不是运行时类实例契约；优先核对公开结果访问器，不依赖私有字段或将序列化差异误作业务失败。

### E-282 · 合成拒绝函数及异步闭包类型收窄（PR #308，局部修复）

- 实际固定 TS6.0.3 初次 checkJs 报 TS2345，未显式标注拒绝函数 never 导致 query 返回推断含 void；追加真实事务外 BEGIN 拒绝后，闭包内 schemaVerify 属性类型为 unknown（TS18046）。明确拒绝函数 never、参数形状，并在检查公开方法后绑定实际接收者，再执行异步拒绝断言。运行时结果作为 unknown 进行字段收窄，未降低类型检查或引入依赖。
- 最终固定 TS6.0.3 strict checkJs、语法、局部中文检查通过；非 root 固定 Node 联合 67/67。正式 Vite+、完整仓库及真实数据库未验收。

### E-283 · 合成规划夹具重复 JSDoc 导致前两个参数未被类型识别（PR #308，局部修正）

- 实际现象：固定 TypeScript 6.0.3 初次 strict checkJs 对扩展 runScenario 的 context、tablePresent 报两项 TS7006。新增可选参数时单独追加 JSDoc，覆盖原参数注释的类型识别，非数据库或 SDK 运行时故障。初轮实际线协议联合局部 29/29（含原 SDK 20、原计划 6、新 3），不代表类型检查通过。
- 最小修正：将四个参数统一放入同一 JSDoc；抽取原合成契约与计划/验证共享测试夹具，保持原有断言及单独测试入口，避免导入测试文件造成重复注册。新固定线协议完整批次及负向验证不降低原认证/取消/关闭门禁。
- 防复发：扩展函数签名时同时检查原类型标签是否仍生效，使用真实固定 TypeScript 严格检查；独立共用夹具不隐式注册测试。最终固定 TS6.0.3 strict checkJs、六文件 node --check、局部原中文扫描器及固定 Node 73/73 均通过。正式 Vite+、全仓及真实 PostgreSQL 仍待验收。

### E-284 · 候选连续场景扩展中间态遗漏穷尽场景类型（PR #308，局部修复）

- 实际现象：新增 baseline-delta 固定向量后，临时补丁生成器发现 creates 断言锚点出现两次而拒绝写入新测试文件，随后固定 TypeScript 6.0.3 报 TS2741，strictGold 尚缺新增场景键。是候选编辑中间态错误，未推送、不是真实数据库失败。
- 最小修正与防复发：明确两个实际断言替换位置，按固定场景联合类型同步穷尽严格结果名册；外部原始十场景数据使用 Exclude<Scenario, "baseline-delta">，新组合只复用两个已固定的向量，不假造原件中存在新场景。原始十场景和原独立 pg 断言不减。
- 验证：最终固定 TS6.0.3 strict checkJs、六份语法、局部中文扫描器通过，非 root 固定 Node 联合 78/78，真实合成 TCP 回环新增 32 项。原始图旧入口、默认质量链和所有真实数据库准入保留；详见 VALIDATION 与 ADR-0080 第 11.8.69 节。

### E-285 · 共享固定角色名册提取后暴露可变引用（PR #308，候选局部修复）

- 实际静态审查发现上一轮候选 Blob 将原私有固定成员关系名册直接导出为可变数组，调用者可以修改成员或条目，使两个阶段核验预期共同漂移；未观察到真实数据库越权。
- 最小修正：冻结数组及每个固定成员对象，不接受外部预期名册；新增反射写入失败与冻结断言。原安装后角色查询和系统 ACL SQL 逐字不变。
- 防复发：抽取跨模块安全金样时同时审查导出可变性、所有权及依赖方向。V8 适配最终35/35；未执行正式 Node/TS/Vite+ 或真实权限验收。

### E-286 · 初始只读 SQL 的 SELECT 后换行被固定前缀断言误判（PR #308，候选局部修复）

- 实际首轮 V8 适配 34/35，新增正向 SQL 检查以 startsWith("SELECT ") 判断，已有 clusterSql、emptySql 使用 SELECT 后换行，故断言失败，不是 SQL 执行或数据库失败。
- 最小修正：使用 SELECT 后空白边界并保留禁止分号、固定语句顺序和数量断言；生产 SQL 不变。适配装载时另有 target 别名遗漏，修正装载器后才执行实际用例。
- 防复发：只读语句的结构测试应兼容已审核金样中的合法换行，不通过删减实际安全断言掩盖问题。最终适配 35/35（214ms），原17+8及新增10项全部通过；正式 Node/TS/Vite+、真实 PG19 尚待验证，详见 VALIDATION。

### E-287 · 系统 ACL 自比较忽略后置初始化授权（PR #308，源码候选修复）

- 实际静态取证：固定 PG19 REL_19_0 initdb 先 setup_privileges 再 setup_schema，information_schema 的63个正常显式授权对象不自动补录 pg_init_privs；原默认 ACL 回退与其当前 ACL 不符，且稳定伪造两份 ACL 无独立预期约束。这是固定上游源模型反例，未观察真实镜像或生产故障。
- 最小修正与防复发：将固定对象完整名册、原始 NULL 状态及展开权限与初始记录分开核验，保留未选中对象原双向 EXCEPT ALL 及安装后控制函数专用门禁；不跳过整个 Schema、不用受检库的自报 ACL 生成预期，不把源码候选当实际镜像证据。初始/安装后同时接线，并同步测试命令与共享配置断言。
- 验证边界：新独立仓库专项实际 Node22 6/6、两个最终 Blob 字节一致、语法和局部 TS5.8.3 strict checkJs 通过；新增会话用例及加强既有边界回归仍待正式执行，实际 SQL、指定镜像、正式质量链和所有真实准入未通过。见 VALIDATION、ADR-0080 §11.8.77。

### E-288 · 将固定平台 Manifest 当作本地可独立解析的仓库引用（PR #308，候选修复待 Windows 复验）

- 实际现象及原因：维护者 Windows 宿主预检先报“可信采集宿主查询失败：固定本地镜像”，退出 1。随后同机只读对照：直接 `docker image inspect --format ... docker.io/library/postgres@sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e` 返回 No such image（退出 1）；以 `postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e` 并显式 `--platform linux/amd64` 查询退出 0，Id 与 descriptor.digest 均为固定 AMD64 manifest，媒体类型为 application/vnd.oci.image.manifest.v1+json、size=3251、os=linux、architecture=amd64、版本 annotation=19.0。证明该本地存储未提供可独立解析的子 manifest 仓库引用，但已能通过固定 index 选择目标平台；不等于完整镜像原件或 PostgreSQL 实际运行版本验收。
- 最小修复与防复发：最小修复：宿主只读 inspect 改用固定 index 引用及显式 AMD64 平台，非镜像 inspect 参数不变；停止态 PostgreSQL 创建同步使用相同固定 index、原有 --platform linux/amd64 和 --pull never。仍严格核验选定平台 manifest Id/描述符或既有传统固定 Config Id 形态，拒绝用 index Id 代替平台身份、摘要/架构/描述符异常及查询失败；不使用 latest、不切换镜像、不重试或拉取。资源独占、双次复核、停止态/运行态容器实际 Image 身份核验、密码、ACL 和全部准入门禁原样保留。真实容器创建的选定镜像身份仍须在独立授权后实测；不能由 inspect 成功推断 create 成功。 固定 index、平台 manifest 和 config 摘要职责不同；对实际 Docker Desktop 存储方式必须验证精确命令及返回值，不以 Docker images 清单或上游目录推定本地仓库引用可解析。新增回归覆盖真实返回形状、错误索引身份、平台参数及禁止拉取，保留所有旧安全断言。
- 验证边界：协作 Linux Node 22.16.0 使用从本次候选实际提取的 inspect/readImage、固定身份与容器创建参数函数（引导命令采用有限替身）运行独立原生 node:test 6/6，0 失败、取消、跳过（94.570806ms）；两份提取模块 node --check 通过。覆盖真实返回形状、传统 Config、错误平台/摘要/描述符、缺失时无回退及脱敏、非镜像参数保持、固定创建参数及禁止拉取。提取模块 SHA-256 分别为 d57bd745dd78f73f2c7f188ccd3274945f50792982a8cdf523d1aac97c4f40ef 和 490b7501694de9249d06cfe85d1d0bb39ccb970c5f574845933e09f3b505bed3。五份候选 MJS 使用移除 ESM 导入/导出及替换 import.meta.url 的 V8 适配语法解析通过，非完整 Node 模块执行。新增一项宿主回归，扩充原宿主、资源及引导测试断言；未执行完整仓库宿主联合测试、正式 Node24/Vite+、中文或文档门禁、修复后 Windows 宿主预检和真实 Docker/PG19。错误复盘重新获取完整 2490 行并核对 E-187/E-204/E-235 等相关案例，未将历史结果作为本轮实测。 本轮不改依赖、锁文件、业务库、网络/卷隔离或生产权限；不创建、启动、删除资源或操作数据库。按 §11.8.79 继续原 Draft PR #308，全部实际准入保持 false。下一步只需维护者复验 `pnpm run db:prisma8:gateway:host:preflight`；正式宿主回归和质量检查集中执行，不重复原镜像取证或 c3b1。

> **2026-12-12 · E-288 实际 Windows 复验补录**：维护者于 2026-12-12 提供修复后 Windows 实际命令 `pnpm run db:prisma8:gateway:host:preflight` 的完整 JSON：version=1、status=GATEWAY_TRUST_HOST_PREFLIGHT_PASS、imageId=imageManifestDigest=sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、imageIdKind=TARGET_DESCRIPTOR、descriptorSize=3251、descriptorMediaType=application/vnd.oci.image.manifest.v1+json、resourcesAbsent=true、preparedHostVerified=false。databaseAccessed、databaseWritten、resourcesCreated、resourcesRemoved、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 全部 false。终端正常返回提示符，未单独打印数值退出码和本机 HEAD，不将日志严格绑定到某 SHA。E-288 实际只读宿主解析阻塞关闭，不再重复取证或预检验收；后续实际创建前的程序内身份复核仍保留。 本次关闭仅限宿主只读解析，停止态容器创建及实际数据库仍待独立验收；协作环境实际 Node v22.16.0，仍缺 Docker/pnpm/vp，GitHub 直接 git ls-remote DNS 失败。通过 GitHub 读取并恢复引导模块，git hash-object 与远端 Blob 9d32d38bd33f38d6fa392b84980770f9b27197f5 一致；实际 node --check 及 Node assert 独立三组局部检查退出 0：固定 index+AMD64+--pull never、固定网络与禁止端口/特权等参数；四种非法创建记录拒绝；固定 Bash 脚本 /bin/bash -n 仅解析成功。原 cases 文件本地 Base64 转录失败，Blob 不匹配，未运行该文件，不宣称完整 Node 测试套件通过。上一轮提取函数 6/6 属历史报告，本轮不重复计入实测。正式宿主/边界联合回归、Vite+、中文、文档及真实 Docker 创建/PG19 未执行。

### E-289 · 可信采集停止态创建错误被两层阶段异常覆盖（PR #308，诊断候选待实机）

- **实际现象**：维护者 Windows 同步父提交 216b10a 后执行宿主专项 118 项（117 通过、0 失败、1 项 Windows Bash 平台跳过），共享配置 11 个消费端及中文文案 776 个文件通过；首次实际空库入口在“停止态容器创建与核验”阶段退出 1，随后再次运行在“固定宿主预检”阶段退出 1。首次失败发生在启动入口之前，第二次失败可能与首次保留资源有关，尚无现场目录证据，不能认定具体 Docker 失败原因或资源状态；禁止继续重试。
- **已确认的代码原因**：原宿主创建 catch 丢失细粒度检查，外层 Lab catch 又只记录统一编排阶段，导致现有日志不能区分创建前复核、Docker 创建命令或创建后隔离核验。该原因仅解释诊断不足，不是第一次 Docker 失败的实际根因。
- **处置与防复发**：新增固定 Windows 本机只读入口 `pnpm run db:prisma8:gateway:lab:diagnose`，仅通过原 Runner 执行 info、ls、inspect，核对固定容器、网络、卷、创建标签、镜像摘要类别、启动策略及挂载的脱敏观察，复用原停止态快照断言，不恢复原登记或凭据、不生成可启动记录。输出 GATEWAY_TRUST_STOPPED_LAB_DIAGNOSTIC；CONTAINER_ABSENT 表示现场未找到目标容器，CREATE_RESULT_UNKNOWN 不是证明未发生创建；MISMATCH、READ_FAILED 或 METADATA_MATCH_ONLY 均不是原创建证据、数据库身份或准入，后者只表示本次观察目录符合当前比较条件。READ_FAILED 退出 1，其他观察结果退出 0，不表示空库成功。原创建失败只从本模块签发的对象映射 CREATE_PRECHECK、CREATE_COMMAND、CREATE_POSTCHECK；编排仅输出固定白名单，不传播外部错误文本。 保留同进程一次性消费和失败回收；禁止以外部异常字符串相等冒充本模块签发的分类，不以现场同名资源自报值恢复创建记录。
- **验证边界**：协作环境 Node v22.16.0，缺 Docker、pnpm、Vite+，GitHub Git 直连 DNS 失败；从实际远端候选 Blob 提取固定宿主函数及原夹具、执行新增资源测试 6 项及 Lab 编排测试 9 项，V8 适配 15/15，使用密码学摘要、随机数、深比较、计时及 Node 断言替身，未执行真实 CLI 子进程项；五份 MJS 去除 ESM 声明并替换 import.meta.url 后适配语法解析通过，非原生 Node、TypeScript 或 Vite+ 通过。正式宿主专项预计 126 项（原 118 + 新 8），配置、中文、文档及真实只读诊断待本机验证。不重新运行已失败的空库入口。 原固定镜像、资源独占、双次核验、同进程记录、认证及生产/计划/数据库写入准入保持拒绝；不创建、启动、接管、删除资源，不执行 SQL 或 Prisma，不合并原 Draft PR #308。下一步只收集现有现场脱敏诊断，然后针对实际拒绝项修正；现场处置及下一次实际运行须独立授权。

> **2026-12-12 · E-289 实际 Windows 诊断复验**：维护者 Windows 同步 70b89d7 后执行固定 `pnpm run db:prisma8:gateway:lab:diagnose`，实际退出 0，返回 MISMATCH / CONTAINER_IDENTITY_OR_STATE。同名及项目容器各 1、网络及卷各 1；volumeReferencesMatch、creationLabelsMatch、neverStarted、bootstrapMatches、securityOptionsMatch、tmpfsMatches、dataMountMatches 均 true。本地 imageIdKind=TARGET_DESCRIPTOR，容器 .Image=INDEX_DIGEST，实际 ImageManifestDescriptor=TARGET_DESCRIPTOR，原直接比较结果 containerImageMatches=false。六项准入及资源创建/删除、数据库访问/写入均 false。此为实际现场只读观察，证明原直接摘要等式拒绝已创建且从未启动的目标容器；不证明其余完整停止态断言均通过，也不证明可接管、空卷内容或实际数据库。E-289 诊断入口实机有效，首次创建后核验的已知身份不兼容定位完成。

### E-290 · 容器固定 Index 引用被误当作实际平台镜像身份（PR #308，修复待实机复验）

- **实际现象及根因**：维护者 Windows 同步 70b89d7 后执行固定 `pnpm run db:prisma8:gateway:lab:diagnose`，实际退出 0，返回 MISMATCH / CONTAINER_IDENTITY_OR_STATE。同名及项目容器各 1、网络及卷各 1；volumeReferencesMatch、creationLabelsMatch、neverStarted、bootstrapMatches、securityOptionsMatch、tmpfsMatches、dataMountMatches 均 true。本地 imageIdKind=TARGET_DESCRIPTOR，容器 .Image=INDEX_DIGEST，实际 ImageManifestDescriptor=TARGET_DESCRIPTOR，原直接比较结果 containerImageMatches=false。六项准入及资源创建/删除、数据库访问/写入均 false。此为实际现场只读观察，证明原直接摘要等式拒绝已创建且从未启动的目标容器；不证明其余完整停止态断言均通过，也不证明可接管、空卷内容或实际数据库。E-289 诊断入口实机有效，首次创建后核验的已知身份不兼容定位完成。 原 registeredSnapshot 和 verifyPreparedGatewayTrustDbHost 直接要求容器 .Image 等于本地选定镜像 Id，在此次 Docker 存储行为中引用和实际内容身份不同，造成已创建停止态容器被拒绝。
- **最小修复与防复发**：最小兼容修复：在同一次固定容器 inspect 投影中读取 .ImageManifestDescriptor，沿用原本地 linux/amd64 平台及固定镜像摘要核验。传统 CONFIG_DIGEST 模式仍仅接受固定 config 摘要、无描述符；TARGET_DESCRIPTOR 模式仅允许容器 .Image 为固定 index 或固定平台 manifest，同时强制实际描述符 digest 等于锁定 AMD64 manifest，size 与本地已核验描述符一致且为正安全整数，mediaType 与本地一致且属于允许的 manifest 类型；若提供 platform，必须为 linux/amd64。仅索引、描述符缺失、错误摘要/大小/类型/架构、其他镜像引用均拒绝。原停止态、运行态、双容器数据库宿主核验及旧准备态宿主核验共享该判定；原始引用及描述符留在快照指纹内，单库启动前后保持一致，双容器交接原完整比较也拒绝该漂移。只读诊断新增 containerImageIdentityVerified，保留 containerImageMatches 表示原始值严格相等，固定 Index 表示下后者 false 并非单独拒绝原因；不再分两次读取容器描述符。不得以现场自报身份恢复原登记、凭据或签发启动准入。 不能从镜像索引摘要或 docker image inspect 结果推断容器实际选定平台，实际容器描述符须同次读取、与固定平台及本地描述符交叉核对。
- **验证边界**：本轮 Node v22.16.0 独立原生探针 7/7（0 失败、0 跳过），仅对从候选提取的 matchesContainerImage 函数及固定摘要运行，函数源码 1166 字符、FNV-1a 7327151e 一致，不是完整仓库测试。实际四份候选 MJS 适配语法解析通过；提取固定宿主函数并使用原资源/宿主/双容器测试夹具，V8 适配 41/41（含新增 6 项），密码学、Node 断言、附着及子进程为替身。正式宿主专项预计 132 项（126 + 6），Windows 正式 Node、Vite+、中文、文档及实际诊断复验待执行。协作无 Docker、pnpm、Vite+，不宣称实际镜像全量验证或真实数据库通过。 现有专用容器、网络、数据卷均保留，不执行删除、停止、启动、创建、接管、SQL 或 Prisma；旧一次性进程登记不可恢复，不能直接启动现有容器。更新后先运行原固定只读诊断，检查 containerImageIdentityVerified=true 与完整快照是否返回 METADATA_MATCH_ONLY；如仍不匹配，保留现场继续定位。即使只读匹配，也须另行明确授权并设计固定资源精确处置及新一轮同进程 Lab，禁止自动清理或重试。原路线不变，所有业务/生产准入关闭，PR #308 保持 Draft。

> **2026-12-12 · E-290 实际 Windows 只读复验关闭**：维护者 Windows 同步 42e0bfb8 后执行 `pnpm run db:prisma8:gateway:lab:diagnose`，退出码 0，实际返回 GATEWAY_TRUST_STOPPED_LAB_DIAGNOSTIC、METADATA_MATCH_ONLY、rejectedCheck=NONE、containerImageIdentityVerified=true、containerImageMatches=false、localImageKind=TARGET_DESCRIPTOR、containerImageKind=INDEX_DIGEST、containerManifestKind=TARGET_DESCRIPTOR。固定容器、网络、卷各 1，创建标签、独占卷引用、neverStarted、引导命令、安全选项、tmpfs 和数据挂载均匹配；访问、写入、资源变更、恢复记录、启动及生产准入均 false。E-290 镜像身份兼容问题的实际只读复验通过，不再重复镜像取证；这不是空卷内容、数据库启动、SCRAM、业务基准或生产安全验收。 本次不新增镜像取证或重复原诊断专项；独立处置候选及集中真实验收安排见 ADR-0080 §11.8.85 与 VALIDATION。不可把目录匹配当作无数据或删除授权。

### E-291 · 累计格式化后双重 JSDoc 断言拆行及归档控制字符 Lint 警告（PR #308，待实机复验）

- **实际现象**：维护者 Windows 在 53cb6dff 及格式提交 511b1e16 上两次完成宿主专项 138 项（137 通过、1 项 Windows Bash 平台跳过、0 失败），共享配置 11 个消费端通过。首次中文检查 776 个文件通过，随后 Vite+ 报 106 个文件格式问题；维护者执行 vp check --fix，740 个受检文件零错误、4 警告，并推送 106 文件格式提交 511b1e164a891b3d43944a98f66e82ce87951d75。再次验收在中文检查报告 8 处 JSDoc 缺少中文后中止，未执行 docs:check、专用资源删除或新空库实验。未将格式提交说明视为零警告或全部验收。
- **根因及最小修复**：最小修复：三份原生测试的 JSDoc 类型断言补充中文解释，避免格式器将双重断言分行后触发既有中文检查；删去未使用 expectedFailure，边界测试保留 close 参数并按既有约定命名为 _role。两个归档路径控制字符正则改为 E-242 已用的 charCodeAt 逐码元拒绝 0～31、127，原绝对路径、固定目录及文件名、扫描器命令和输出容量规则不变，不关闭 Lint 或调整中文检查。新增两项定向测试，穷举全部 33 个 ASCII 控制字符，分别验证容量降级及扫描器调用前拒绝；保留合法空格路径。 这是 E-199、E-242 同类复发。格式化前的中文检查不代表格式化后仍通过；最终验收须先格式化再检查中文，核对实际零警告而非仅退出码。
- **验证边界**：协作 Node v22.16.0 独立探针 4/4，通过固定候选提取的控制字符函数及 Docker 容量函数 FNV-1a 指纹核对（90e24e3e、bb02d739），使用实际 node:path、全部 65536 个 UTF-16 码元及 Windows/POSIX 路径语法，零失败。候选八份 MJS 移除 ESM 声明后的 V8 语法解析通过；按原中文检查规则在八份源码上复现原 8 处失败、修复后 0 处，原风险入口路径前置检查片段拒绝 33/33 控制字符且接受合法空格路径（路径替身，未执行扫描）。Git 直连 DNS 失败，协作无 pnpm、Vite+、Docker，未运行正式全仓质量链、SDK 原件测试或真实资源操作；已重新取得 AI_MISTAKES 全文并审阅相关复盘，未逐段完整重读。
- **后续**：正式验收先执行 vp check --fix，再检查中文文案、Vite+ 零警告、共享配置及文档，定向验证两处路径守卫；保留既有 511b1e16 的宿主专项证据（本批未改变宿主编排、身份和认证逻辑，最终全量验收仍待实际执行）。通过后由维护者明确确认专用数据卷可丢弃，再执行已有 lab:cleanup 和一次 lab:empty；任何失败保留现场，不重试、不接管、不执行十二表初始化。PR #308 继续 Draft，不合并，不改变依赖、路线或生产准入。

> **2026-12-12 · E-291 Windows 工作区复验**：维护者快进至 b9603c2 后先执行 vp check --fix，再执行 messages:check（776 文件）、vp check（929 格式文件、740 受检零警告/Lint/类型错误）、config:check（11 消费端）、两份路径安全专项 26/26（零失败、零跳过）、docs:check（114 份）及 git diff --check，通过原质量阻塞。本机仍有 scripts/gateway-trust-db-native-package-patch.cases.mjs 修改，未取得差异字节，故仅关闭本机工作区阻塞，不声称远端 HEAD 格式完全一致或完整 boundary 套件已通过。后续按既有规则保存实际格式差异并复验。实际处置及空库结果见 VALIDATION、ADR-0080 §11.8.87；不将本次已初始化现场当作从未启动的可清理现场。

> **2026-12-12 · E-291 格式化证据补录**：维护者 Windows 在 afe92f85 格式化工作区正式宿主 143 项（142 通过、1 平台跳过、0 失败）、中文 776 文件、Vite+ 929 格式/740 受检零警告错误、共享配置 11、114 份文档与 Git 差异检查通过，实际保留现场诊断退出 0。格式化提交 a1e796e9 已推送，实际 diff 三份 MJS 仅排版，包含原生包补丁测试此前本机差异。格式问题证据补齐，不冒称格式提交重跑完整 boundary 或真实数据库；新候选协作适配器 import.meta 解析限制及局部证据见 VALIDATION。

### E-292 · 双容器编排测试夹具的自引用类型推导（候选局部修复）

- 实际现象：新增独立编排测试 Node 8/8，但 TypeScript 5.8.3 strict checkJs 首次报告 4 处 TS2502，涉及 checkInput 的 r/i 与两个撤销方法的 r；测试夹具中的 `typeof runner`、`typeof image` 经泛型编排及返回对象形成间接自引用推导。
- 最小修复：对原宿主测试端口使用 `object`，原镜像使用 `{imageId: string}` 的直接 JSDoc 参数结构，保留对象身份严格相等断言，不修改真实宿主接口，不关闭检查。实际两个 MJS 语法、strict checkJs 及原生 Node 8/8 复验通过，测试及核心 Blob 已与远端候选一致。
- 防复发：在 JS 泛型夹具的回调和返回闭包间避免自引用 `typeof` 推导，先采用明确定义的最小结构类型，保持原对象身份和负向测试；局部类型和测试通过不替代 Windows 正式全仓检查。实际固定宿主接线及 Docker 尚待验收。

### E-293 · 双容器编排测试提取未绑定方法导致 Lint 警告（候选修复待 Windows 复验）

- 实际现象：维护者在 6a855d49 格式化工作区正式宿主 168/169（1 既有平台跳过、零失败）及中文/共享配置/114 文档通过，但 Vite+ 742 个受检文件报告 1 条 typescript(unbound-method) 警告，位置为 `gateway-trust-db-dual-lab.cases.mjs` 的 `const original = f.operations.preflight`；纯格式提交 f49b20d2 不关闭该警告。与 E-016 同类。
- 最小修复：提取时显式 `bind(f.operations)` 保留原方法接收者，仍以原预检记录调用并注入第二/第三次漂移，不删除断言、不关闭 Lint。协作实际恢复维护者格式后字节并核对 Blob 2953ed7ee02d60fa4234845987b188018c2fa7cf，Node 22.16.0 语法与专项 8/8（68.098326ms）通过；不宣称 Vite+ 零警告已经实机复验。
- 防复发：替换对象方法作测试注入前用箭头函数或显式绑定，避免未绑定方法；格式化后核对实际 Lint 警告数量，而非仅退出码或提交说明。正式 Windows Vite+ 复验后关闭本条。

E-293 正式复验补充（2026-12-12）：维护者在 207b0038 格式化工作区完成 Vite+ 932 个格式文件、743 个受检文件零警告/Lint/类型错误，宿主 168/169（1 既有平台跳过、零失败），原绑定修复及新增编排专项均通过；远端 f5497a19 仅整理归档测试排版，关闭本条正式 Lint 验收，不将结果扩大为真实 Docker 或数据库准入。

### E-294 · 双容器数据库未发布端口展示比较及子阶段遮蔽（PR #308，候选修正待实机）

- **实际现象**：维护者 Windows 固定本机只读观察返回 GATEWAY_TRUST_DUAL_RETAINED_OBSERVATION、退出 0；项目容器 2、固定数据库和工具各 1、固定网络及数据卷存在、卷引用 1、工具网络模式匹配。数据库完整 ID 52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286，运行态 PID 12449，StartedAt=2026-12-13T23:52:51.472839974Z（北京时间 2026-12-14 07:52:51），FinishedAt 为零值；工具完整 ID 6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c，created、PID 0、起止时间均零值，从未启动；两座均 OOMKilled=false、Error 为空，工具 NetworkMode 为 container: 加数据库完整 ID。数据库运行态 ExitCode=0 不代表已经正常退出。诊断自身 resourcesCreated/Removed、databaseAccessed/Written、productionAdmitted 全 false，不代表此前实际实验未创建或写入专用集群。已确认固定资源及数据库容器实际启动，工具未启动；未获得进程名称、原引导帧、当次停止态快照、当前端口投影或数据库认证，不宣告实际引导或交接通过。 上轮正式质量 179/180，实际双容器引导与交接退出 1；外层未保留具体固定子阶段。
- **已复现的缺陷及边界**：源码核对发现 E-294：原 registeredSnapshot 允许未发布端口空映射，而 reviewGatewayTrustDualDatabaseTransition 的 stableSnapshot 仍直接比较 container.ports；Moby 上游 daemon/container_operations.go 在端点加入时更新 NetworkSettings.Ports，daemon/network.go getEndpointPortMapInfo 为已声明而未绑定宿主端口记录 nil（核对 master 文件 Blob efa72c13f57d604a53f89a1a6259e68b6496a3d6；上游源码不等于本机确切版本证据）。旧实现对 {} 到 {"5432/tcp":null} 的合法未发布形态在实际 Node 独立探针中明确拒绝；该代码缺陷已复现，但当前现场未提供实际 Ports、原停止态快照或精确失败子阶段，不能认定它是本次真实引导失败的唯一或已证实根因。另确认外层 executeGatewayTrustDualLabCandidate 吞掉 startGatewayTrustDbDualDatabase 固定子阶段，属于 E-289 诊断粒度同类复发。
- **修正与防复发**：最小候选：仅在双容器数据库过渡比较中先独立拒绝不属于 null、空对象、固定 5432/tcp:null 的端口投影，再从过渡稳定比较中剔除已核验的 ports 字段；真实绑定、未知端口、空数组、缺失/非法字段均拒绝，原 HostConfig.PortBindings、PublishAllPorts、镜像身份、独占网络、持久卷、工具配置及其余原证据检查不变。宿主增加本模块私有 WeakMap 签发的失败分类，区分创建来源、停止态、审批、固定引导、运行态目录、过渡比较、再次核验、附着/租约、审批交接登记；外层只接受固定子阶段及布尔回收标志，一次读取分类字段，不信任外部异常文本或额外输入，分类失败不影响原本地回收。固定引导内部失败仍须按实际证据区分，未宣称可恢复旧进程记录。所有审批、业务 SQL/十二表、原生认证及生产门禁保持原边界；未新增依赖、锁、Schema、真实命令或清理入口。
- **验证**：协作 Node v22.16.0 实际恢复候选 runtime 文件并校验 Git Blob 79f7d4cf8ed96dab2d5a7fa69fe1901f3ef8f47a；由候选逆向恢复原文件并重算原 Blob 92c50394466b2b65b41c7f6a95a852724cfa4f28 一致。真实 Node 独立探针 4/4（84.571156ms、0 失败/跳过）：旧拒绝及新兼容、九种无发布组合、七种非法端口形态、宿主绑定及其他身份负例；候选 runtime 的 node --check 与 TypeScript 5.8.3 strict checkJs 使用既有 Node 声明通过。完整候选 runtime cases 本地压缩传输一次出现无效距离，未写入错误文件，不冒称正式 Node 12/12；E-171/E-272 同类验证边界保留。基于最终候选 Git Blob 的 V8 适配完整 runtime 12/12、lab 10/10（合计 22/22，Node 断言/深比较/克隆采用局部替身）；提取实际宿主函数与固定合成端口，九类子阶段含独立租约失败、回收失败及成功路径 12/12，拒绝复制异常；宿主与资源测试文件适配语法解析通过，不等于真实完整宿主 ESM、TS、Vite+ 或 Docker 验收。新增正式测试 5 项（运行态 3、编排 2），既有宿主一项增加真实分类对象及伪造异常断言；预计正式宿主 185 项（旧 180+5，保留 1 个既有平台跳过）。本轮重新取得 AI_MISTAKES 全文 2540 行、360024 字符，筛查相关 E-169、E-171、E-272、E-288～293，未逐段人工通读。Git 直连 DNS 失败，协作无 Docker/pnpm/vp，未执行完整正式 Vite+、中文、共享配置、文档、实际实验或真实现场读取。
- **后续**：下一步只读收集当次数据库完整 ID 的当前 NetworkSettings.Ports、HostConfig.PortBindings、Config.ExposedPorts、PublishAllPorts，并以 Docker top 的 pid/comm 投影观察原 PID 当前是否已为 postgres，核对当前两座容器的创建标签和固定网络名册；不打印环境、命令参数、日志、口令或业务数据，不执行 docker exec/SQL。即使当前为固定未发布映射及 postgres，也不能恢复已丢失的启动前快照/原附着/秘密租约或追认本次成功。当前专用资源保留；若需再次实际运行，先由维护者独立批准双容器停止及专用数据卷可丢弃，评审精确退役，不调用旧单库处置入口、不自动清理或重试。继续原 PR #308 Draft，Assignee adui-dev，不合并。

E-294 后续实机观察（2026-12-14）：维护者 Windows 第二次固定只读观察返回 GATEWAY_TRUST_DUAL_HANDOFF_OBSERVATION，退出码 0。数据库 running、PID 12449，Docker top 的 pid/comm 投影确认同一 PID 主进程为 postgres；NetworkSettings.Ports={"5432/tcp":null}，HostConfig.PortBindings={}，Config.ExposedPorts={"5432/tcp":{}}，PublishAllPorts=false。原生工具仍为 created、Ports={}、PortBindings={}；同次创建标签及工具共享数据库网络模式配置匹配。本次观察 databaseAccessed、databaseWritten、resourcesModified、productionAdmitted 均 false。结合 §11.8.98～99 的真实失败和首次只读报告，确认 PostgreSQL 主进程已切换、工具未启动、无宿主端口发布；固定引导源码表明到达引导末段，不等于原附着已收到交接帧、数据库就绪或认证成功。

当前本机运行态端口形态与 E-294 已复现的未发布映射一致，支持 5188a418 的限定兼容修正；原失败时的停止态原快照及具体子阶段未保存，仍不能认定唯一根因或关闭真实回归。原执行进程已经结束，不能从只读结果恢复原附着、秘密租约及私有审批登记；不再重复同类诊断，不启动保留工具或接管已初始化集群。 5188a418 的完整 Windows 质量及实际回归尚未执行。

### E-295 · 双容器退役编排夹具可选调用计数及自引用类型推导（候选局部修复）

- 实际现象：协作 Node 22.16.0 首次两组联合 21/23，两项读取计数断言实际 0。可选调用 onRead?.(snapshot, ++reads) 在钩子不存在时不会求值参数，故普通读取不计数；TypeScript 5.8.3 strict checkJs 同时报两处 TS2502（夹具 typeof 回调自引用）、计划报告联合字段未收窄及一个回调 void 返回不匹配。是测试夹具及类型断言问题，不是真实 Docker 或数据库故障。
- 最小修复：每次 read 先独立递增 reads，再调用可选观察钩子；回调使用直接 JSDoc 函数形状、计划报告用 in 明确收窄、命令失败钩子显式返回 undefined。保留精确读取次数、错误审批、每阶段失败及所有实际命令断言，不改生产编排逻辑。
- 防复发：可选调用的参数不得承载必需副作用；夹具闭包避免 typeof 自引用，联合报告应先验证字段存在再读取。最终两组实际 23/23（89.932294ms），四份语法与局部 strict checkJs 通过，实测两份新增文件 Blob 与远端一致。正式 Windows、真实 Docker 及全仓质量待验收，详见 VALIDATION。

> **2026-12-14 · E-295 Windows 正式质量复验通过**：维护者在 3221ba40 格式化工作区实际执行完整宿主专项 213/214（1 既有 Bash 平台跳过，零失败、取消），包含新增退役编排 11 项、宿主接线 5 项及真实 CLI 拒绝用例；Vite+ 940/751 零警告及错误、中文 787、共享配置 11、Markdown 114、Git 差异检查通过。维护者已提交 f3d5633738a90dc25be0d809945dd784f609e742，远端核实，8 个文件格式差异未发现逻辑或断言变化。关闭 E-295 正式代码质量阻塞；E-294 候选正式回归通过但实际双容器交接尚待复验，真实只读停止计划、停止、退役和认证仍未执行。详见 VALIDATION 与 ADR-0080 §11.8.103。

> **2026-12-14 · E-294 数据库交接实际回归通过**：维护者完成旧双容器精确退役后，在修正工作区重新运行独立双容器实验，实际失败阶段为固定工具探针及退出核验。依据 executeGatewayTrustDualLabCandidate 的严格串行路径，已通过数据库引导、启动前后过渡比较及交接态复核，原数据库交接阻塞的实际回归通过；不追认旧失败唯一根因，不宣告完整实验或原生认证通过。新阻塞见 E-296。

### E-296 · 固定工具探针错误子阶段遮蔽与共享网络派生字段比较风险（PR #308，待实机取证）

- 实际现象：维护者 Windows 使用原构建报告及三项独立确认重新运行，退出 1，唯一失败阶段为固定工具探针及退出核验，远端现场保留。此前数据库交接已通过，工具实际启动与退出状态尚未知。
- 已核实源码问题：startGatewayTrustDbDualNativeProbe 的多阶段失败统一包装，外层仅对白名单数据库引导分支保留子阶段，工具分支未保留。reviewGatewayTrustNativeProbeTransition 对原 inspect 工具对象仅规范化生命周期、Mounts 和 proof.status；Moby 上游共享容器网络初始化会继承 Hostname、Domainname 及 HostnamePath、HostsPath、ResolvConfPath，属于现有夹具未覆盖的实际派生字段变化风险。未取得本次引擎版本、启动前后原始快照、实际工具生命周期或错误细分，不能认定该比较是本次唯一根因；同步目录查询与固定探针时限亦待排查。
- 防复发与下一步：先收集新现场的有限只读身份、生命周期、端口与共享网络派生字段关系，禁止回显环境、路径、秘密、任意错误文本或日志；后续对真实合法变化做明确值域和数据库归属检查，拒绝错误来源，不能无条件删除整块配置或放宽隔离。工具失败采用私有固定阶段分类并保留独立回收异常，覆盖外层拒绝、运行态、退出态、时限和伪造分类负向回归。实际失败不可重试、接管或自动清理，不用旧容器 ID 执行退役。
- 验证边界：本轮仅源码与维护者日志核对，未修改代码或执行测试，未实际读取 Docker；正式局部修正、Windows 质量与新现场处置另行验收。详见 ADR-0080 §11.8.108。

> **2026-12-14 · E-296 实际只读取证及定向候选修正**：维护者 Windows Engine 29.10.1 观察退出 0；新数据库 running、PID 84752，工具 exited、退出 1、生命周期 2600ms、无 OOM/State.Error/重启/宿主端口绑定，五个继承字段与数据库一致、创建标签/专用网络及卷一致。实际证据支持过渡比较拒绝的优先假设，不支持工具自身 15 秒超时为直接原因；原 READY/FINISH/DONE 与具体失败子阶段仍缺失。协作 Node 逆向恢复原生命周期 Blob 9bf0cd01becca659fc54a08a4c4999a0ce2c2378，合成夹具复现旧比较拒绝、新候选接受经固定数据库 ID、原启动代次和共享网络模式绑定的五项精确继承；创建态仅允许空字段、默认自身主机名或精确继承，其余原比较和隔离不变。宿主启动前、运行态、退出态各两次有限查询同一数据库网络投影，拒绝漂移；私有固定宿主与管道阶段、独立回收未确认经外层白名单保留，不信任异常文本或复制对象，不放宽预算。实际 Node 三组 30/30（生命周期 8、探针 10、编排 12），七份语法与六份 strict checkJs 通过，候选 Blob 逐份核对；宿主 V8 适配 5/5 非真实 Docker 或完整 Node ESM。新增 5 项，集中预计 219 项；正式 Windows、Vite+、中文、共享配置、文档及实际新实验待验收。新工具已启动非零退出，旧退役入口不适用；不得重复诊断、重试、接管、自动删除或复用上一代永久删除批准。详见 ADR-0080 §11.8.109。

> **2026-12-14 · E-296 Windows 回归补录**：维护者在 12ec5292 格式化工作区正式宿主 218/219（1 既有 Bash 平台跳过、零失败），新五项全部通过，共享配置 11、中文 787、文档 114、Git 差异检查通过。940 格式文件通过，751 受检文件仍有一条警告（E-297），退出码 0 不等于零警告。已核对维护者推送 1b3250c16cc8d65d8a5057b7d0fd31718d0baadd 的两份 MJS 仅排版；E-296 真实 Docker 回归未执行。

### E-297 · 固定探针负向测试展开 Error 类实例触发 Lint（PR #308，候选修正待 Windows）

- 实际现象：维护者 Windows 两次 Vite+ 检查均报告 gateway-trust-db-native-probe.cases.mjs:233:61 的 `{ ...error }` 触发 typescript(no-misused-spread)，0 错误、1 警告；宿主 218/219 通过不代表质量全通过。与 E-003、E-051、E-140 同类。
- 最小修正：将伪造类实例展开替换为明确普通对象 `{ message: error.message }`，保留新 Error 同消息及普通伪造对象均拒绝的原断言，分类、WeakMap 及生产代码不变，不关闭 Lint。
- 验证：协作 Node 22.16.0 从候选恢复四份原生生命周期/探针源码和测试，Git Blob 逐份一致；实际两组 19/19、零失败/取消/跳过（1420.001911ms），五份 node --check 与四份 TypeScript 5.8.3 strict checkJs 通过。正式 Windows Vite+ 零警告尚待复验。同步本代退役候选新增八项测试的边界见 ADR-0080 §11.8.110；不冒称已执行完整宿主、实际停止或删除。

> **2026-12-14 · E-297 正式 Windows 复验关闭**：维护者在 5fcf2ea5 格式化工作区实际完成宿主 226/227（1 既有 Bash 平台跳过、0 失败/取消）、Vite+ 940 格式/751 受检零警告/Lint/类型错误、共享配置 11、中文 787、Markdown 114、Git 差异检查及退出 0；八项新增均通过。远端 cc257da4c9f4e99c938b269825178e0a5f1123b7 七份 MJS 排版差异经审查未发现逻辑、确认参数或断言变化。E-297 关闭；E-296 修正后真实双容器探针未复验。实际本代停止计划通过，不代表已停止或删除，详见 ADR-0080 §11.8.111。

> **2026-12-14 · E-296 修正后实机复验仍阻塞**：维护者在 48a2d34b 正式文档/工具链检查零警告，实际双容器探针退出 1；新增分类已定位“工具运行态共享网络过渡比较；工具管道阶段：双容器运行态复验”。数据库交接及工具运行态目录核验已越过；该阶段仍同时包含数据库共享网络来源复读、两侧固定约束及规范化深比较，无法仅凭日志确定具体字段。原始前后快照未留档，不再假设单一根因。保留新现场，先做一次集中只读取证，再细化固定拒绝分类和安全差异路径；禁止直接忽略更多字段、放宽隔离、重复启动、自动清理或复用旧代次处置。详见 ADR-0080 §11.8.114。E-297 质量修正继续关闭，E-296 实机保持未验收。

> **2026-12-14 · E-296 二次实机取证及固定差异诊断候选**：维护者真实只读观察退出 0，Engine 29.10.1/54cd494、工具 2564ms 退出 1、五项继承字段退出后全部匹配、新一代资源身份已取得；通过本机 GitCommit 复核对应上游机制，仍不能恢复原运行态差异或认定具体根因。诊断候选将数据库来源复读与前后约束、全量深比较分离，私有 WeakMap 仅签发固定标签，白名单路径报告同次差异、空值方向，未知键折叠，外层拒绝伪造、重复或非对应阶段标签；不更改原比较或放宽权限。实际 Node 13/13、两份 Blob 与 strict checkJs 一致通过，编排 V8 适配 14/14、宿主接线适配 7/7；新增 6 项预计宿主 233 项，完整 Windows 与真实实机待验收。新代次须独立授权处置，不重复上一代审批或自动删除。详见 ADR-0080 §11.8.115。

> **2026-12-14 · E-296 精确诊断正式质量复验通过**：维护者在 ae1c1d96 格式化工作区正式宿主 232/233（1 既有 Bash 平台跳过、零失败/取消）、六项诊断新增全部通过，Vite+ 940/751 零警告错误、共享配置 11、中文 787、Markdown 114、Git 差异及退出 0；远端 130479fa3e802e196e6cb7e46ef59dc8b9743224 两份生命周期 MJS 仅排版。精确诊断质量关闭，实际故障根因和修正后实机仍未验收。本代固定处置候选与四项新回归见 ADR-0080 §11.8.116，不复用旧审批摘要、不扩大准入、不自动重跑。

> **2026-12-14 · E-296 精确诊断真实拒绝路径已定位 HostConfig**：维护者 6164d60f 增量质量 941/752 零警告错误、114 份文档通过，实际新双容器探针退出 1，返回“工具运行态共享网络过渡比较；工具管道阶段：双容器运行态复验；工具过渡拒绝：深比较：tool.HostConfig，值不同”。精确诊断已实机签发并传播，原实际探针未通过；目前仅确定未列 HostConfig 子字段差异，未取得原始前后投影或新现场实际身份。按上游已核实的默认 Ulimits 合并无序遍历机制做针对性重复只读取证，不提前认定根因、不忽略整块 HostConfig、不重跑、不自动清理。详见 ADR-0080 §11.8.121。

### E-298 · 只创建 Git Blob 未完成分支交付（PR #308，待维护者复验）

- 实际现象：维护者快进至 0c72d29b 后执行拟定的 E-296 观察入口，返回 ERR_PNPM_NO_SCRIPT。上轮脚本和测试 Blob 已创建，但分支未更新，package.json 无入口。
- 处置：恢复原候选 Blob，通过实际 Git 数据接口读取父提交 Tree，以同一原子提交加入文件、独立入口和共享配置断言；最终检查 PR HEAD、实际文件 Blob 和 package.json，未完成读回前不提供可执行命令。不得将 Blob 创建成功或候选命令等同于分支交付。
- 验证边界：六项 V8 替身回归通过，非原生 Node 或真实 Docker；维护者实际入口和取证仍待复验。保留现有现场，不操作容器和数据库。

> **2026-12-14 · E-298 实际入口复验关闭及 E-296 新候选**：维护者在 d34870ac 原生 Node 6/6（76.8123ms，零失败/取消/跳过），实机固定入口退出 0；24 次 HostConfig 相同，Ulimits 和 OomKillDisable 均始终 null。E-298 实际分支交付关闭；E-296 原失败尚未关闭。实际 Engine 29.10.1/54cd494/API 1.57，对应源码创建默认 OomKillDisable=false、启动前不支持时清为 null；cgroup v2 明确不支持。当前单侧审核已接受 false/null，但过渡深比较严格不同；需要实际本机能力与独立前后转换证据，不得直接放宽资源配置或重复清理。详见 ADR-0080 §11.8.122。

> **2026-12-14 · E-296 实机引擎能力核验**：维护者在 890ce184 取得 Engine 29.10.1/54cd494、cgroup v2、OomKillDisable 支持=false、退出 0；与上游源码一致但非实际前后转换证据。已明确同意单容器独立有限复现。一次性命令九组 Node 替身通过，真实复现待验收，不放宽正式比较，不触碰原实验。详见 ADR-0080 §11.8.123。

> **2026-12-14 · E-296 单容器真实 OOM 转换及精确候选修正**：维护者在 5335f7bb 验证固定程序摘要、真实独立容器零退出；创建态 OomKillDisable=false、退出态 null，完整 HostConfig 唯一变化字段为 OomKillDisable、未知变化=false，Engine 29.10.1/54cd494/API 1.57/cgroup v2、不支持该能力。定向候选只允许同一端口、同一工具、两次固定能力证据下的 created→running false→null，缺失/非法值启动前拒绝，原指纹与其他字段严格比较，运行到退出不放宽，固定差异子路径脱敏报告。协作原生 Node 20/20（新增七项）、两份原始 Blob 及局部 strict checkJs 一致，实际宿主函数 V8 适配 8/8；完整 Windows 质量及修正后双容器实机待验收，不重跑、清理或复用旧摘要。详见 ADR-0080 §11.8.124。

### E-299 · E-296 独立观察脚本顶层测试 Promise 与 JSDoc 中文门禁复发（PR #308，候选修复待正式复验）

- 实际现象：维护者 Windows 快进至 `e9a4f891` 后执行 `vp check --fix`，754 个受检文件零错误、六条 `typescript(no-floating-promises)` 警告；宿主联合专项 244 项，243 通过、1 项既有 Windows Bash 平台跳过、0 失败，七项新增 OOM 回归全部通过，共享配置 11 个消费端通过。随后中文检查发现独立观察测试一处、观察模块三处 JSDoc 缺中文，退出 1；最终 Vite+、文档和 Git 差异检查未执行。
- 根因及最小修正：E-186、E-238、E-291 同类复发。六个顶层 `node:test` 调用沿用同目录既有 `void test(...)` 写法，明确由 Node 测试运行器接管 Promise；四处原 `@type` 同行补中文说明，保留类型、所有测试体及断言、观察命令、输出、生命周期与安全比较，不禁用检查、不改变正式工具链或依赖。后续独立诊断脚本交付前也应运行其独立测试和全仓质量门禁，不能只检查宿主联合测试覆盖的入口。
- 实际局部验证：协作 Linux Node 22.16.0 重新取得两个完整原始源码及中文检查器，Git Blob 与父提交一致；原检查器在两份代码和六个空配置占位的隔离夹具中复现四处失败、退出 1。修复后两份语法检查通过，独立原生测试 6/6、零失败/取消/跳过（81.840116ms），同一原检查器检查八个夹具文件通过、退出 0；两个实际修复文件 Blob 分别为 `76e1039af49820c3ae77a06c3411cf02b7d0954b`、`31f52524d5b4043571e68b9383e129ae9b3d8cef`。测试使用 Docker 查询替身，不是真实宿主实测。
- 验证边界：协作容器 GitHub 直连 DNS 失败、无 pnpm/Vite+，未执行正式 Lint、全仓中文、文档或 Docker；错误复盘全文已重新取得并逐节筛查相关条目，未逐段人工通读。维护者格式化工作区可能存在未提交差异，须保留后再同步并先格式化、运行独立观察测试、中文检查、正式零警告 Vite+、文档及 Git 差异检查。本次不改变原 OOM 规则，不重复实际观察、单容器复现或数据库实验，不启动、停止或删除资源；E-296 真实双容器与 SCRAM 仍未关闭，原 Draft 保留。

> **2026-12-14 · E-299 正式 Windows 复验关闭**：维护者 Windows 在 `b151e55d` 对应格式化工作区实际完成独立观察专项 6/6（72.6786ms，零失败、取消、跳过），中文文案 790 个自有文件、Vite+ 943 个格式文件及 754 个受检文件零警告、Lint 或类型错误、114 份 Markdown 和 Git 差异检查通过。随后四文件格式提交 `30019c0c894ef61cb8c32568c309a42458048a88` 已推送；远端与父提交的四份差异均逐份审查，未发现业务逻辑、固定命令参数、安全约束或测试断言变化。先前 `e9a4f891` 格式化工作区宿主联合专项 244 项（243 通过、1 项既有 Windows Bash 平台跳过、零失败）、七项新增 OOM 回归及 11 个共享配置消费端通过的证据分别保留，不混计独立专项、不声称格式提交重跑完整宿主。E-299 正式质量阻塞关闭，E-296 OOM 定向修复的集中代码质量门禁通过；修正后双容器真实实验仍未执行。 历史独立单容器复现的固定程序 SHA-256 `9dfcf422b19e6ccdd39e44f15f8377f0a1ed0f269795b4aa7e027c88263f37af` 和 Git Blob `3fd57afd8df4dc1aa1d13553ea9dee9285fa21a5` 仍绑定 §11.8.123 原始字节及 `5335f7bb1d48875d09b0e2a44904249bb328f52c` 实测，不绑定 30019c0c 格式化后的 HARNESS 围栏；该历史程序已实际执行一次，不重新核发摘要、不重新启动复现容器。 本代独立处置仍待确认及实际复验，见 ADR-0080 §11.8.125。

### E-300 · 原构建报告标准输入摘要被误用为磁盘摘要（PR #308，待真实输入复核）

- 真实停止计划未启动：维护者执行 §11.8.126 的人工磁盘 Get-FileHash 前置门禁，原报告存在但磁盘 SHA-256 不等于预期，脚本在进入 CMD、正式 CLI 和 Docker 前抛错。实际磁盘摘要未输出，尚不确定具体字节差异。复核 §11.8.104 等历史报告、HARNESS 的 Get-Content -Raw 管道及正式 CLI 的 readOriginalReport：固定 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f` 来自实际标准输入 Buffer 的 SHA-256，而非已核验的磁盘文件摘要。上一批将两者视为相同并改用 CMD 文件重定向是验收方法错误。文本管道编码、结尾换行是候选解释，尚未实机证实，不推定原文件未变或报告损坏。
- 撤回新增的磁盘摘要必须等于固定输入摘要的人工条件。不修改正式 CLI、固定目标、SHA-256 或原报告，不增加白名单、不重写或重建报告。恢复原 Get-Content -Raw 标准输入路径，Node 用原 2 MiB 边界读取实际字节，输出独立磁盘摘要、输入长度、输入摘要及匹配结果。仅非空、未超限且固定 SHA-256 精确匹配时，将同一 Buffer 直接传入现有固定 CLI 的 `--failed-probe-hostconfig --plan-stop`，不经第二次文本编码；CLI 仍独立核验摘要、原回执、镜像与当前现场。不匹配即退出，不猜测变换、不回显报告正文、不访问 Docker。
- 本轮协作 Linux Node 22.16.0 实际运行六项独立子进程夹具，均通过：真实固定预期与合成输入不匹配、空输入、匹配字节原样转交、额外换行拒绝、子进程非零退出传播、超过 2 MiB 拒绝。成功夹具核对中文与 CRLF 输入的长度、SHA-256 和完整十六进制字节，四项拒绝均无子进程；子进程为固定测试替身，未调用真实 CLI 或 Docker。测试程序 LF 文件 SHA-256 为 `c1f09e344a7448d74348ad94ed555a120533c8776f086efc9bdb1fa783de2485`，仅绑定本轮局部测试程序，不作为正式原报告摘要。协作环境无 pwsh、pnpm、Vite+，未验证 Windows 管道或全仓质量。
- 本轮仅更新验收文档，未修改正式代码、依赖、锁文件或审批规则；错误复盘全文重新取得并筛查相关条目，未逐段通读。原 Draft #308、Assignee adui-dev 保持。E-300 实际输入及本代只读停止计划待验收；独立停止、永久退役仍需各自确认。未执行真实 Docker、数据库访问、写入或资源处置；独立 OOM 复现容器继续保留，不合并，不重复已通过的宿主专项。

> **2026-12-14 · A9-07c3b2 E-300 Windows 标准输入及本代只读停止计划验收通过**：维护者 Windows 在 `8ceea4c5` 实际 docs:check 114 份通过，磁盘摘要 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、输入 1361 字节及固定摘要 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f` 完全匹配；正式 CLI 只读停止计划退出 0，资源保留。E-300 关闭，具体字节差异未取证；保持原固定摘要及同一 Buffer 传递方式，后续独立停止及退役分别确认，不复用旧代次摘要。见 ADR-0080 §11.8.128。

> **2026-12-14 · E-296 修正后真实双容器运行及退出路径验收通过**：维护者 Windows 在 `756a49b4` 实际 Markdown 114 份通过，原标准输入 1361 字节及固定摘要匹配；正式入口返回 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE，databaseBootstrapHandoff、toolCreationVerified、toolProbeCompleted、toolExitSnapshotMatched、databaseLocalAttachmentClosed、hostSecretLeaseReleased 均 true，退出码 0。关闭修正后完整双容器实机阻塞，不宣称本次单独命中 OOM 兼容分支或历史唯一根因已取证；新一代资源保留、远端附着后状态未知，原生 SCRAM、业务十二表及全部准入尚未验收。按 ADR-0080 §11.8.132 仅执行成功现场有限目录观察，旧非零退出观察和退役入口不适用，不恢复凭据、不重跑或删除。

### E-301 · 成功现场 Go 模板字段与 JSON 字段混用（PR #308，待维护者复验）

- 实际现象：维护者 Windows 快进 `756a49b4` 至 `3fd48cd7138c5dee3b6e6398a11a0bdfb4b34d43`，实际 `docs:check` 114 份 Markdown 通过；执行 §11.8.132 一次性成功现场只读观察，报告“引擎只读查询”失败，退出 1，未取得新代次 JSON。该失败发生在资源目录检查之前，不推翻已通过的 E-296 双容器运行及退出路径，也不证明数据库已停止、启动或可连接。
- 原因及修正：核对仓库 `scripts/gateway-trust-db-native-lifecycle.mjs` 及此前实机 §11.8.123：`version --format '{{json .Server}}'` 解析后使用 `server.ApiVersion`；Docker CLI 上游 Go `serverVersion` 字段是 `APIVersion`，JSON 标签才是 `ApiVersion`（[上游源码变更 bff56f04](https://github.com/docker/cli/commit/bff56f04935b5b4ec08511d15aba732204ff1278)）。原 `.Server.ApiVersion` 模板访问错误可在 Go text/template 独立结构体夹具确定复现；实际 Windows 脱敏日志未保留 Docker stderr，不将该证据冒称 Windows 唯一失败原因。恢复已实机通过的整段 Server JSON 读取，并仅投影原五个版本字段，要求三项版本字符串类型，分开版本与能力查询阶段，不回显原始 JSON 或异常。另将 `len .HostConfig.PortBindings` 改为原宿主惯用 JSON 投影及 JS 显式 null/空对象校验；端口字段也必须为 null 或对象且无发布，拒绝缺失、数组及非空绑定。此为预防性修正，非本次 Windows 已观察到的第二个故障。其他身份、生命周期、两次稳定性、名册、网络及准入门禁不变。
- 局部验证：协作 Linux Node 22.16.0 由维护者实际粘贴的原围栏提取同一正文，原生 `node --check` 通过；新围栏 LF 正文 FNV-1a（UTF-16 码元）`5320c386` 与本地执行候选一致。独立 Go text/template 夹具实际拒绝旧字段、正确输出新 Server JSON，并正确投影 null、空和非空绑定；不是完整 Docker CLI/Windows 实测。原生 Node ESM 子进程使用固定 Docker runner 替身执行 13/13：正常运行、正常退出、双读漂移、已退役代次、工具非零、额外容器、版本查询失败、版本 JSON 失败、能力查询失败、API 缺失、非空绑定、非法绑定、端口发布，均符合退出/脱敏及适用的只读状态契约。未执行真实 Docker 或全仓正式质量链。
- 验证边界：本轮只修订 HARNESS 原一次性观察围栏及关联证据文档；错误复盘全文已重新取得并核对相关尾部记录，未逐段通读，不修改正式 MJS、package.json、依赖、镜像、Schema、固定摘要、生产门禁或路线。允许维护者仅执行本修正版独立只读观察一次；无需原报告、构建、248 项宿主回归或双容器探针。仍须返回完整 JSON、退出 0；失败保留现场、不再次重试、不启动、停止、删除、引导、接管、访问数据库或复用凭据。新代次身份、远端实际状态、原生同连接 SCRAM、空库预览、业务十二表、完整 ACL、事务与准入仍未验收；原 PR #308 保持 Draft、Assignee adui-dev、不合并。

> **2026-12-14 · E-301 实机关闭**：维护者 Windows 已在 `1c191834a156240618f67e70de35691e028a9c9e` 快进并完成 114 份 Markdown 检查。随后直接复制的围栏仍为旧版本，未执行修正版；PowerShell 文本提取校验又在“观察程序不是 E-301 修正版”处拒绝，未进入 Docker 查询，具体失败条件未输出，不认定中文编码是唯一原因。维护者改用 Node 直接读取固定 Git Blob 原始 Buffer，核对 Git SHA-1、HEAD、文档 Blob `43370a3386afcc3deadb2b9d5c3a18c81bdbbd5b`、LF 正文 FNV-1a `5320c386`，以同一 UTF-8 正文 Buffer 传入原生 ESM 子进程，实际输出 VERIFIED、GATEWAY_TRUST_DUAL_POST_PROBE_OBSERVATION 及退出 0。stable、matched、rosterMatched、databaseLifecycleMatched、toolLifecycleMatched、networkMatched、portsMatched、readOnly、diagnosticOnly 均 true；resourcesCreated、resourcesRemoved、resourcesStarted、resourcesStopped、databaseAccessed、databaseWritten、reusableSession、databaseAuthenticated、productionAdmitted 均 false。关闭 E-301 修正版实机及 E-302 验收提取路径阻塞，不重复观察、原探针或引导。

### E-302 · 文档提取校验错误阻塞修正版实机（PR #308，实机替代入口已通过）

- 现象：远端修正版 Blob 已正确，但复制旧围栏后仍运行旧代码；随后 PowerShell `git show` 文本提取及五项内容判断返回“观察程序不是 E-301 修正版”，未进入 Docker。远端同一 Blob 五项判断满足；失败条件及编码根因未实机确定。
- 防复发：验收优先交付固定独立 MJS/CLI；历史围栏确需执行时，以 Git 原始 Buffer 核对对象摘要及程序指纹，再直接经 Node 子进程标准输入传递原 UTF-8 字节，不依赖剪贴板、PowerShell 文本解码或再次拼接 Shell 命令。
- 实证：维护者实际按上述 Git Blob/指纹原始字节入口取得完整成功观察及退出 0；原远端程序未变。详见 ADR-0080 §11.8.134。不重复实机，不推断原 PowerShell 失败的唯一原因。

### E-303 · 保留集群回归遗留未使用的错误正则（PR #308，候选修复待 Windows 复验）

- 实际现象：维护者 Windows 在 2ad05fa9 对应格式化工作区执行专项 39/39、零失败/取消/跳过；Vite+ 948 个格式文件、759 个受检文件零错误，但 `eslint(no-unused-vars)` 对 `gateway-trust-db-retained-cluster-state.cases.mjs` 第 11 行 afterFailure 报一条警告。共享配置 11 个消费端、中文 795 个文件、Markdown 114 份及 Git 差异检查通过。脚本退出 0 不代表零警告门禁通过。格式提交 6822e966 仅整理四份代码排版，远端审查未发现逻辑或断言变化，该警告未关闭。
- 根因与最小修正：查询后宿主复核失败的回归已使用完整错误消息对象断言，顶部另定义的 afterFailure 正则未被任何代码引用；与 E-028、E-050、E-076 同类复发。仅删除这一个声明，保留所有精确消息、读取次数、失败和一次性消费断言，不禁用 Lint、不改生产逻辑。
- 实际局部验证：协作 Linux Node 22.16.0 从本地上轮原件按维护者实际格式差异恢复，三份父版本 Git Blob 均与远端匹配；TypeScript 5.8.3 noUnusedLocals 复现 TS6133，首次还因选择错误的 Node 类型目录产生 TS2307（协作验证环境问题，不是仓库依赖故障）。修复后原生 node --check、node --test 7/7（105.658383ms，零失败/取消/跳过）通过；使用本地 ts-node 所带 @types/node 25.1.0 执行三份 MJS strict checkJs 与 noUnusedLocals 退出 0。实际修复 Blob 4ecb4f6afbc2930bb04ea076d4a8fbef9ea15a2f 与 GitHub 候选一致；非仓库正式 Vite+ 类型环境。
- 防复发：候选新增或更改断言时删除冗余常量，局部类型检查同时开启 noUnusedLocals；正式验收核对警告数量而非仅退出码。未取得 Windows 零警告复验前不关闭 E-303；不重复已通过的无关测试。

> **2026-12-14 · E-303 正式 Windows 复验关闭**：维护者 Windows 已快进至 `3ee1bfa6f0f80b4fd423e393e5bb6abc16440535`，集群登记核心定向复验 7/7（76.8939ms，零失败、取消、跳过），Vite+ 948 个文件格式正确、759 个受检文件零警告/Lint/类型错误、Markdown 114 份通过；命令链未显示 Git 差异错误，未单独打印其退出码。关闭 E-303 正式零警告阻塞，既有独立集群离线登记 39 项专项记录继续有效，不与本次 7 项重复统计；不把离线质量验收扩大为实际宿主、数据库认证或准入证据。

### E-304 · 原子描述符离线回归辅助函数类型过窄与重入回调 never 推导（PR #308，局部修复）

- 实际现象：协作 Node 22.16.0 新增合成候选首轮 16/16 运行通过；TypeScript 5.8.3 strict checkJs 在测试辅助函数 rejected 的精确 message 对象断言报告 TS2353（RegExp 不含 message）。随后添加重入专项时再次局部检查报告 TS2322（() => void 不能赋给由始终抛错的初始化函数推断的 () => never）。均在候选上传前发现，不是 Windows 正式工具链失败。
- 根因及最小修正：测试辅助函数的 JSDoc 只允许 RegExp，未包含 Node assert.throws 已接受的精确 message 对象；重入测试回调初始为抛错占位，后续真实测试回调无返回值。将前者标注 RegExp | {message: string}，后者明确标注 () => void 并补中文同行说明，保留精确脱敏消息、重入拒绝、原阶段继续及原句柄释放断言，不使用 any、不放宽生产代码或门禁。
- 验证：最终新增 18/18（89.316004ms，零失败、取消、跳过、todo），两份语法与 TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters 实际通过，原中文检查器局部 11 文件通过；最终 cases Git Blob `f9edabce0b3f8d8d78d98818f318a44c7af2e697`。三份真实导入依赖字节与远端一致。初次 auth-state 传输恢复有一处 JSDoc 文本差异，按逐行指纹定位后重算原 Blob 完全一致，属于 E-269 同类协作传输问题，未将不一致副本作为验证依据。
- 防复发：测试辅助断言类型从真实断言形式派生；始终抛错的占位函数用于后续替换时明确真实函数签名。新增负向断言同时执行真实 Node 与局部严格类型检查，正式 Windows Vite+、全仓中文、配置及文档仍待验收。详见 ADR-0080 §11.8.146。

### E-305 · 持续进程身份回归直接索引事务行触发严格类型检查（PR #308，局部修复）

- 实际现象：新增 Node 合成回归首轮 26/26 通过；随后 TypeScript 5.8.3 strict checkJs/noUncheckedIndexedAccess 检查报告两个 TS2532，事务夹具的 result.rows[0] 可能不存在。非 Windows 正式检查失败。
- 根因及最小修正：测试构造的行数组静态类型不能保证首行存在，先将首行赋予局部变量，再使用 assert.ok 明确其存在，之后修改故障字段。保留原行形状和负向断言，不使用 any 或非空断言。
- 验证：补充释放名册负向回归后 Node 27/27（138.591437ms，零失败、取消、跳过、todo），两份 MJS node --check 及 TypeScript 5.8.3 strict checkJs/noUncheckedIndexedAccess/noUnusedLocals/noUnusedParameters 通过。实际 cases Blob `d89fd198dacd67e11eb127e42438fdc74825cad4`；正式 Windows 质量链待验收。详见 ADR-0080 §11.8.147。

### E-306 · 原子描述符候选工作失败后释放名册漏核验（PR #308，已复现待修正）

- 现象：在 `26f80a9b` 使用原 credential-boundary 实现和原测试夹具的 V8 有限适配，正常路径成功；分别在 seal 和 reopen 注入错误阶段、release 返回 closed=true、remaining=0、released=[]，两次工作均拒绝但错误未附加“释放未确认”。原宿主首尾复核完成六次。不是实际文件泄露、成功准入或原生 Node 实测。
- 根因：handles 直到 reopen 成功后才一次性建立，前序已验证的句柄在后续失败时未进入释放名册核验；与 process-boundary 已有的逐阶段跟踪和失败名册覆盖检查不同。
- 下一最小修正：open 成功后登记三原句柄、seal 后登记副本、reopen 后登记新句柄，释放名册在工作失败时仍须密集、唯一并覆盖全部已登记句柄，正常路径保留精确原顺序或经明确评审的释放顺序；未知/未确认句柄不作成功判断。增加 seal/reopen 失败加空/复制释放名册及真实释放成功但工作拒绝的独立回归；保留末次宿主复核和一次性失败封闭，不引入真实执行器。
- 验证边界：V8 正常路径 1/1、定向缺口 2/2；实际远端实现 Blob `94e614ceb5f99702656e9f33e726cfb830fa2a99`、cases `f9edabce0b3f8d8d78d98818f318a44c7af2e697`。未修改可执行代码，未执行原生 Node 或正式工具链。详见 ADR-0080 §11.8.148，不关闭 E-306。

> **2026-12-15 · E-306 最小候选修正**：在 §11.8.148 已复现的 E-306 基础上，最小修改 `gateway-trust-db-retained-credential-boundary.mjs` 及其 cases。原 open 审核成功立即登记父目录、受控目录和源文件三个私有句柄，seal 成功追加封印副本，reopen 成功追加重新打开句柄。无论工作是否成功，release 均核对普通密集数组、最多五项、合法冻结合成句柄、无访问器/代理/附加字段及引用唯一性，必须覆盖所有此前已登记原句柄。成功仍严格要求原五项及原顺序；失败允许有限额外合法合成句柄和不同顺序，以覆盖后续阶段可能已取得但尚未审核的对象，不从失败证据签发成功报告。未通过阶段审核的实际资源是否存在不能由合成名册证明，仍不签发真实回收或准入。释放不完整单独附加“释放未确认”；保留原阶段诊断、截止、一次性尝试、末次宿主复核及脱敏。
>
> 新增六组回归：seal 失败后空/复制/重复/缺失名册、reopen 失败后遗漏封印副本、两种失败但已登记原句柄完整释放、失败路径稀疏/访问器/代理/附加字段/非法句柄/超量名册，以及成功原顺序约束。读取实际远端原实现与测试及三个导入依赖，原 18/18（1449 次适配断言）；修复前扩展测试 21/24，三组新增负向回归复现 E-306；修复后实际候选 V8 适配 24/24（1876 次适配断言，零失败）。适配采用普通对象深比较、ASCII 字节长度、确定性时钟、同步测试断言及受跟踪 Proxy 替身，并非原生 Node、完整 ESM 链接或正式类型检查。候选 Git Blob：实现 `a3c84d39e6bc9709cdbd7facddee305a649c0e84`、cases `05e8050de08020b1c062001e02406ed0bd98fe2d`。原测试入口已同时包含两个候选文件，与共享配置断言一致，无需修改 package.json、依赖、锁文件或 ready。
>
> 正式 Windows 51 项及质量门禁仍待验收，不关闭实际凭据或后端回收门禁；不触碰原现场。详见 ADR-0080 §11.8.149。

> **2026-12-15 · E-306 正式 Windows 复验关闭**：维护者 Windows 从 `20efe645` 快进到 `b57b8a47`，对格式化工作区执行原子描述符 24/24、持续进程身份 27/27、回收及联合装配 24/24，合计 75/75（3574.4342ms，失败、取消、跳过、todo 均为 0）；Vite+ 963 个文件格式正确、774 个受检文件零警告/Lint/类型错误、共享配置 11 个消费端、中文 810 文件、Markdown 114 份、Git 差异检查通过。维护者实际提交并推送 `05051020ebdfd58f8b4748f986ce8cb50b012e96`，远端确认其为原 `b57b8a47` 的单一后继，8 份格式化变更；对照文本及规范化差异未发现有意业务逻辑或断言变化（不是完整 AST 等价证明）。E-306 的候选释放门禁与统一离线装配正式 Windows 质量验收关闭，不重复这 75 项；不关闭真实句柄、凭据、数据库或安全准入。

### E-307 · 匿名 memfd 挂载 ID 非零约束误套用普通挂载文件（PR #308，局部原生修正）

- 实际现象：协作 Linux 6.18.64 x86_64、数值 UID/GID 999、无附加组、no-new-privileges、零 capability 的固定自建合成探针首次正常编译但退出 5。独立调试副本的匿名 memfd statx 实际掩码 0x173f 含 STATX_MNT_ID、返回挂载 ID 数值 0；原统一 snapshot 因此提前拒绝，非实际 PostgreSQL 或固定 Docker 镜像失败。
- 根因及最小修正：匿名 memfd 不属于已登记普通挂载文件；不能把同一非零挂载 ID 前置条件用于两类对象。普通文件/procfs 继续要求非零挂载 ID 与同一对象；匿名封印对象单独使用 fstat、设备/inode、模式/UID/GID、长度及零硬链接，明确四项封印、固定合成字节与只读重新打开，保留权限漂移负对照。未放宽原可信采集候选、真实凭据或访问门禁。
- 实际复验：固定源码最终 Git Blob `e46f72e4e920b0ff3d44693ad3584ee47f8d1f60`，原生严格 C17 静态编译两次字节一致（ELF SHA-256 `0e6997518b72de103484140d0921e5a0f45a85bb30ad43f3e73a82568789fc23`）；10/10 进程正负对照通过，两个正常自检均成功，拒绝输出空，临时目录零残留。详见 ADR-0080 §11.8.152；正式固定编译镜像及 Docker Desktop 内核能力待验收。E-307 局部修正，不把本机内核行为推广至所有 Linux 版本或真实容器。
- 防复发：描述符证据按真实资源类型与内核返回语义独立审核，不能以同一 inode helper 放宽既有资源边界；保存原始数值与真实负向对照，核对原件 Blob；不把编译或自检通过当成实际镜像身份、凭据认证或回收许可。

### E-308 · 独立原生能力镜像外层脱敏异常缺少阶段（PR #308，实际失败待定位）

- 实际现象：维护者 Windows 10/10 专项（151.4002ms）、Vite+ 966/777 零警告错误、中文 814 文件、Markdown 114 份和共享配置/Git 差异检查通过；格式提交 d25593be 已推送。固定构建命令只返回通用脱敏提示，未取得构建成功回执、实际退出码及证据名册。
- 已确认的诊断缺口：外层 catch 只保留本模块 CapabilityRunError，动态导入、原 Docker Runner、固定材料/目录、默认构建器等其他异常以及最终回执写入异常可落入通用分支；这不是实际 Docker 构建根因已证实。与 E-204、E-224、E-289、E-294 同类，不传播外部异常正文。
- 处置：先按 VALIDATION 追加说明调用现有只读预检和固定证据名册观察；不执行 build、save、run、重试、覆盖或清理。下一次代码批次需在实际拒绝阶段明确后补齐固定阶段、负向回归与证据写入边界，保留原严格拒绝，不信任外部错误文本或将当前观察作为原授权。当前未修改可执行源码，未实机运行观察命令或执行正式新文档检查，E-308 保持开放。详见 ADR-0080 §11.8.154。

> **2026-12-15 · E-308 实机只读观察及最小诊断候选**：维护者 Windows 在 `0dc61276` 完成 Vite+ 966 个格式文件、777 个受检文件零警告/Lint/类型错误、114 份 Markdown 及 Git 差异检查。执行 §11.8.154 的只读诊断，currentPreflight=通过、rejectedStage=null、evidenceDirectory=缺失；builder.commandSucceeded=true、nameCount=2、namesMatch/driverMatches/endpointMatches/statusMatches 均 true、errorFieldCount=0、driverOptionsFieldCount=0。当前本机 Docker Runner、固定材料读取/字节审核及默认内置构建器预检通过；当前固定证据目录不存在。该观察不证明上一次失败的唯一根因、未曾调用 Docker、原父目录可写或此前不存在镜像，不追认原构建回执。
>
> E-308 最小诊断候选仅修改 `scripts/gateway-trust-db-native-capability-run.mjs` 与原 cases：固定材料分别读取及字节审核、默认构建器、证据父目录准备/身份、候选目录独占创建/身份、临时上下文创建/材料写入/复核、原始 metadata/IID 读取、镜像检查、回执审核、inspect 及最终回执写入分别标注固定阶段；真实 CLI 动态导入、Docker 预检、仓库根目录解析、构建/归档编排和结果输出不再统一吞掉异常阶段。只传播本模块内部固定错误或已知固定阶段，未知异常正文、路径、环境和 Docker 输出继续脱敏；失败不生成新的成功回执、不删除或覆盖证据，最终回执写入前重新检查父目录和候选目录。原构建参数与归档审核函数逐字相同，原材料、镜像、目录、构建器和生产安全门禁不放宽，独立确认参数及集中测试入口不变。原 10 组测试名保留，新增 4 组（前置拒绝、目录留证、原始元数据缺失、独占写入冲突），正式目标 14/14。
>
> 协作 Linux Node.js 22.16.0 实际恢复候选编排原件，Git Blob `2ba8764ebacdceeeeda579585bd557a8a5e5d844` 与 GitHub 完全一致，node --check 通过；独立临时原生 Node 探针 13/13（404.31362ms，零失败、取消、跳过、todo），使用真实文件系统、独占写入和两个真实 Node CLI 子进程；Docker 端口及镜像/材料/归档审核为固定合成替身，不是完整仓库 14 项、实际 OCI 或 Docker。测试候选 Blob `d1c90b0325b7b65a67e33e1d5f993a7e52583d70` 已逐项核对 10 个原用例名和 4 个新增用例名及 LF，未在本地执行该完整文件。GitHub 直连 DNS 失败，首次压缩传输校验失败未使用错误副本，改用原始编排文本并核对 Blob；无 pnpm/Vite+/Docker，正式全仓质量未执行。已重新获取 2686 行 AI_MISTAKES.md 全文（Blob `e293357ae10f1e00695e05ea7d29e634923eafde`），程序化遍历 795 段并审阅相关诊断、证据和交付错误条目，未逐段人工通读。E-308 诊断候选待正式复验，原构建失败根因仍未证实。
>
> 下一步仅对新修订执行 Windows 14 项定向测试、Vite+、共享配置、中文及文档检查；全部通过后由维护者显式选择一次新的固定构建确认，原目录若已存在则仍拒绝，禁止自动重试、删除/覆盖/重命名原证据或既有镜像。此次确认仅针对独立合成能力镜像，不授权归档审核或运行容器；失败返回完整固定阶段及退出码，停止并留证。构建成功也必须先审阅实际回执再独立授权归档。不操作原双容器、网络、卷或实际凭据，不访问/认证数据库、不执行 DDL/DML/ACL、启动或生产操作。PR #308 保持 Draft、Assignee adui-dev，不合并。 详见 ADR-0080 §11.8.155。

> **2026-12-15 · E-308 正式阶段诊断质量验收及实际回执拒绝**：维护者 Windows 在 `5f7d17e7` 格式化工作区执行原生能力镜像专项 14/14（197.0073ms，零失败、取消、跳过、todo），Vite+ 966 个格式文件、777 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、中文 814 文件、Markdown 114 份及 Git 差异检查通过。维护者提交并推送 `5dc54ef104520fa66785879225e332a5b3096b18`，远端核实为原提交直接后继，两份 MJS 差异仅折行格式，无业务或断言变更。E-308 外层阶段诊断及四项新增回归正式质量验收通过，既有 75 项无需重复。
>
> 首次新构建调用因复制命令将确认参数与 `mWrite-Host` 拼接，被唯一固定确认参数门禁拒绝；不是 Docker 构建失败。维护者随后以正确独立确认参数执行，实际返回“可信采集原生能力镜像编排失败：构建回执及本地身份；外部诊断已脱敏；保留证据，禁止自动重试”，退出码 1。按当前编排源码，固定构建命令已返回 status=0、原材料后置复核、metadata/IID 有界读取和同 IID 本地 image inspect 调用已通过；在 receipt 内审核拒绝或异常，未到 inspect.json 写入及最终成功回执签发。未取得实际原始 metadata/IID 或当次 inspect 正文，不能断言具体子校验根因、候选镜像当前状态或整个构建已验收。原临时上下文回收未报额外失败不等于另有独立回收证明。
>
> 已确认外层阶段粒度改善但 receipt 的原审核器普通 Error 仍被合并为单一阶段，具体拒绝项尚未证实；保留原拒绝。本批只读诊断复用现有固定目录、有界文件、本机 Docker Runner 及原 receipt 审核器；仅读 metadata.json、iid.txt 与当前原 IID 的两次 image inspect，输出原始证据摘要、已知审核阶段、描述符/摘要/平台/层及固定配置比较布尔值，不输出任意环境值、标签值、入口正文、路径、外部错误或完整配置。当前 inspect 不是此前未写入的原始 inspect，不能追认原成功回执，不能作为归档或运行授权。若名册、文件或镜像在观察期间变化即停止，不修改原证据。下一步依据实际投影修正确切拒绝项，并独立评审原镜像复核/留证方案；不重新构建、删除/覆盖/重命名目录、导出镜像、启动容器、操作原双容器/网络/卷、读取实际凭据、访问数据库、执行 DDL/DML/ACL 或生产操作。 本轮只追加文档及临时诊断说明，不修改仓库可执行源码或任何审核条件；当前诊断尚未在维护者本机执行，新增文档正式检查待验证。PR #308 保持 Draft、Assignee adui-dev，不合并。 详见 ADR-0080 §11.8.156。

### E-309 · 将遗留参数转义属性误作为 Linux 运行开关拒绝（PR #308，实机拒绝已定位，修正候选待正式复验）

- 实际证据：维护者在 `cb4316ea` 完成 114 份 Markdown 检查及固定只读诊断，退出 0，`stable=true`。原失败目录恰有 metadata.json 和 iid.txt，未保存 inspect.json 或 build-receipt.json。本机 IID、目标描述符、Linux AMD64、双层 DiffID、固定用户/入口/标签/环境均匹配；目标 OCI manifest 长度 668，配置摘要缺省符合目标描述符模式。`firstRejectedCheck=入口运行属性`，仅 `runtimeAttributes.ArgsEscaped=false`，其余运行属性谓词均通过。此处 false 是原审核谓词结果，不是实际字段值；尚未直接取得实际字段类型或 OCI 配置原始字节。
- 根因及修正：候选修正仅在已审核 Linux AMD64、固定 exec 入口和空 CMD 的配置路径中，将 ArgsEscaped 与 Tty/OpenStdin/StdinOnce/AttachStdin/AttachStdout/AttachStderr 分开。依据 OCI [配置规范](https://github.com/opencontainers/image-spec/blob/main/config.md) 的遗留 Windows 命令行转义属性定义及 BuildKit [Dockerfile 转换实现](https://github.com/moby/buildkit/blob/master/frontend/dockerfile/dockerfile2llb/convert.go) 的 CMD 兼容赋值，接受缺省或真正布尔值，拒绝 null、字符串、数字、数组和对象；缺省按 false 投影，归档与 inspect 的布尔投影仍须一致。其他运行属性、平台、用户、入口、环境、摘要、层、文件权限、ELF 及资源门禁不放宽。固定审核子阶段仅从审核器私有 WeakMap 读取，拒绝同消息冒充，不回显任意外部异常。
- 保留现场与防复发：增加独立唯一确认 `--confirm-review-retained-gateway-trust-native-capability`。CLI 固定本代观察四摘要，拒绝外部 IID、路径、摘要及构建器覆盖。原失败目录必须仍恰有两份原件；精确核对原件、导出前 inspect 原始字节、固定构建材料及修正后的配置审核后才执行一次有界 image save。归档长度、分块和摘要一致、导出前后 inspect 字节及原件复读一致、固定材料不变后，独占写入 `.artifacts/gateway-trust-native-capability-retained-review/observed-inspect.json` 和 `image.tar`。真实归档审核成功才独占签发 `retained-archive-receipt.json`，状态 GATEWAY_TRUST_NATIVE_CAPABILITY_RETAINED_ARCHIVE_REVIEWED；若结构审核失败，保留已写入的独立原始归档与观察，不签发成功回执。旧失败目录不写入、不改名、不删除；不生成或补造历史构建成功回执。
- 验证边界：协作 Linux Node.js 22.16.0 将最终三个 MJS 及两份固定构建材料逐份恢复并核对 Git Blob：image `87e4be73b197463bcf3030b655d0963dc33ee87b`、run `7a749d0684aab943087cbfee7ea68a2e4dd2d012`、cases `02b68675adb292407a05788b08e16dbac56c04bd`、C `e46f72e4e920b0ff3d44693ad3584ee47f8d1f60`、Dockerfile `05b1e958d0d8c62c3c24f44beb2da76acf547c71`。三个 MJS node --check 通过；完整专项实际 20/20（320.240964ms），零失败、取消、跳过、todo；包含原 14 项及新增 6 项。使用真实 Node、文件系统、加密摘要、合成 OCI/ELF 归档与 Docker 端口替身，不等于实际 Docker 归档验收。协作环境缺 pnpm、Vite+、Docker，正式 Windows 检查、实际导出及现有镜像配置复验仍待执行。

后续仅在维护者明确选择并通过增量质量检查后执行本代独立归档确认；不得重建、重试、清理、改名或覆盖任一证据目录及原镜像，不运行容器、不操作原双容器/网络/卷、不读取实际凭据、不访问或认证数据库、不执行 DDL/DML/ACL 或生产操作。即使新审核成功，originalBuildReceiptPresent、originalBuildInspectPresent、historicalBuildReceiptRestored、originalContextReclaimVerified、fixedImageVerified、sourceAuthenticated、startupAdmitted、productionAdmitted 仍为 false，不可追认原构建成功或直接准入运行。PR #308 保持 Draft、Assignee adui-dev，不合并。 详见 ADR-0080 §11.8.157。

> **2026-12-15 · E-309 正式 Windows 及实机保留归档审核验收**：维护者 Windows 从 `3159c687` 格式化工作区完成原生能力镜像 20/20 专项（241.2898ms，零失败、取消、跳过、todo），Vite+ 966 个文件格式正确、777 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、中文 814 文件、Markdown 114 份、Git 差异检查通过。维护者提交并推送 `c5c5bac1809bcb5d1842f392e1b6580a31d1d77c`，远端核实为 `3159c687` 唯一直接后继，两份 MJS 差异仅格式折行，无有意逻辑或断言变化。实际独立保留镜像审核返回 GATEWAY_TRUST_NATIVE_CAPABILITY_RETAINED_ARCHIVE_REVIEWED，退出码 0；archivePayloadVerified、staticElfStructureVerified、localImageIdentityBound、retainedEvidenceRechecked、archiveRetained 均为 true。E-309 修正及本次实际归档审核验收通过；既有 75 项和此次 20 项正式质量无需重复。原失败构建的 inspect 和成功回执仍缺失，未恢复历史回执或证明原上下文回收。
>
> 实际固定观察：imageId/targetDigest/manifestDigest `sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`，TARGET_DESCRIPTOR，reportedConfigDigest=null；configDigest `sha256:d1792bbbb60329d8e6744985b9e53bdba22e8e724612588180b6b4de390bf12f`；archiveSha256 `sha256:8c15db9682b8bafe613099d2d6b8af3eba1e77eb5df9e22c74ad6d3415ff817d`；elfSha256 `sha256:2daaf5fb7e8b2013af733f557e56ab363d72bccb1251bb7dd0688d36a74d01bb`。两个有序 DiffID 为 `sha256:35fd466ef73adfa474c3e2f197e0acaed003af85fd8986cfa1d796406a6eb3c7`、`sha256:611134c9f82ca96543f6d79ba48ff58e1361ea98cf8bc8f6b36f37241a3a01cc`；层摘要为 `sha256:b0ad6418870440c97ee1397a35dd8a47769f76b81fc917c1cdd00dfafe9bdc1b`、`sha256:c09da2332aaea396dcc6bc149b0904a95f75307820f2b5335f9448ce50a041a7`。原 metadata `sha256:50fa916c6e0489acd23e8ea4c87b3ed568dfde08c2bf65a5e771a974244c856f`、IID 文件 `sha256:e38fa0b2412ea0660d15c2db3a5eb3845dfc81dc0b9caa37a1eb766ecff968fa`、稳定 inspect `sha256:4146bbb051563f63f0c7ed2262bf8dc3c0cd2e7136bb9ee8cc32c3f27e97dba5`；固定 C/配方 SHA-256 分别 `03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda`、`8fa92c04f79642187a8b507bcd20a94bffda38eb120901c4b9d5e47fde40d499`。目标 ELF 不要求与不同编译器/libc 的协作机 ELF 相同；结构与摘要不能证明编译来源真实性。
>
> 原 ArgsEscaped 修正通过实际独立审核，不复造历史回执。下一阶段 依据 §11.8.152、§11.8.157，新增只读 `scripts/gateway-trust-db-native-capability-isolation.mjs`，仅接受 `--confirm-plan-gateway-trust-native-capability-isolation`。CLI 绑定本代已验收固定摘要，调用原 fixedDirectory/readBounded、材料及 OCI/ELF 审核器；严格核对原失败目录两份、独立归档目录三份证据及固定 C/配方，重构原独立归档回执并按原 JSON.stringify 加 LF 的字节形式精确比较，不签发或补造历史回执。复用原 Windows 本机 Docker Desktop Runner；两次只读查询引擎 ID 的摘要、SecurityOptions（仅接受内置 seccomp 的已知形态）、完整同 IID 的 inspect 原字节和专用固定名称/标签的容器及专用标签网络/卷空基线，再复读全部固定原件，变化即拒绝。只输出绑定归档、镜像、ELF、回执摘要、引擎/安全选项摘要及候选契约的 planSha256。该摘要不具有授权语义，不等于实际 Engine 隔离或运行能力，不写入任何证据、不重新 build/save、不创建容器或触碰原双容器。 原失败及独立归档证据目录保持不动，不重复构建/导出、重试、清理或覆盖原镜像/证据，不创建、启动或删除任何容器、网络、卷，不读取真实凭据，不访问或认证数据库，不执行 DDL/DML/ACL。planOnly 为 true；executionAuthorized、historicalBuildReceiptRestored、fixedImageVerified、sourceAuthenticated、runtimeIsolationVerified、imageSecurityVerified、containersCreated、containersStarted、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、startupAdmitted、productionAdmitted 均为 false。PR #308 保持 Draft，Assignee adui-dev，不合并。 详见 ADR-0080 §11.8.158。

### E-310 · 独立隔离计划 JSDoc 类型声明缺中文（PR #308，候选修正待正式复验）

- 实际现象：维护者 Windows 从 `c5c5bac1` 快进至 `e5aa252e199a459f69cad388d282ec0fd7bc0136`，格式化后独立隔离计划专项 9/9（404.712ms，零失败、取消、跳过、todo），Vite+ 968 个文件格式正确、779 个受检文件零警告/Lint/类型错误，共享配置 11 个 TSConfig 消费端通过；中文检查报告隔离计划实现的 7 处 JSDoc 缺少中文，退出 1，后续文档、Git 差异及工作区状态检查未执行。正式整体质量验收未关闭，尚未取得格式化工作区与远端树一致性的证据。
- 根因：单行 typedef 前有空格，既有检查器将其识别为普通注释；多行对象字面量的五条属性及结束行亦为普通注释，均缺少中文。属于 E-238、E-291、E-299 同类复发。
- E-310 最小修正仅更改隔离计划实现的两段 JSDoc：为 AcceptedObservation 补充中文说明，将 IsolationPorts 的对象字面量类型改为等价的对象 typedef 与五条带中文说明的 property；原成员名、参数、返回值、可选 error 类型和观察摘要成员不变。原实现经反向替换两段注释后与父提交全文完全一致，测试文件、运行命令、固定契约、摘要和安全门禁不变。不改中文检查器、依赖、锁文件或测试断言。
- 协作验证：按远端中文检查器的逐行判断规则在完整目标源码复现 7 处失败，修正后 0 处；【验收证据更正】此前报告的独立 TypeScript strict checkJs、类型等价断言及候选夹具 node --check 未实际执行，撤回相应通过结论；当次实际只有中文检查规则的独立复现及源码文本对比，不属于原生 Node 或正式类型检查。维护者随后提供的实际 Windows 正式验收仍有效。未重新执行完整 9 项测试、原中文检查 CLI 全仓、正式 Vite+ 或文档门禁。已获取当前 2715 行 AI_MISTAKES 全文并程序化筛查相关条目，未逐段人工通读。
- 防复发：新写对象 JSDoc 优先使用逐项 property 中文说明；格式化后检查中文，不能将格式及零警告检查通过视为中文门禁通过。实际只读计划退出 0 但不构成执行授权或完整质量通过，见 ADR-0080 §11.8.159。E-310 待维护者正式复验。

> **2026-12-15 · E-310 正式 Windows 复验关闭**：维护者 Windows 在 `d1a714a9` 格式化工作区完成中文 816 文件、Vite+ 968 个格式文件及 779 个受检文件零警告/错误、11 个 TSConfig 消费端、114 份 Markdown 与 Git 差异检查。格式化提交 `92360f5253b23cc1b1be0bd928d31354753e9708` 已核实为直接后继，两份 MJS 差异仅折行和等价括号调整。E-310 关闭，原 9/9 与实际只读计划仍有效。当前停止态候选联合 22/22、原中文检查器独立 10 文件通过；正式质量及实际停止态创建仍待验收，详见 ADR-0080 §11.8.160。

### E-311 · 协作机类型与语法检查记录缺少真实执行依据（PR #308）

- 现象：E-310 候选修正文档曾将未实际运行的独立 TypeScript strict checkJs、类型等价断言和 node --check 记作通过，属于 E-169 同类证据记录错误。
- 处置：同步更正 AI_MISTAKES、PROJECT_CONTEXT、VALIDATION 与 ADR-0080 的对应历史表述，保留原 Git 历史及维护者实际验收，禁止补造运行日志。此前实际执行的是中文检查规则复现及源码文本对比，不能视为正式类型检查。
- 验证：维护者 Windows 从 `92360f52` 快进至 `2937dbc2`，执行格式化后联合专项 22/22（原隔离计划 9 项、创建后宿主复验 3 项、停止态 10 项，436.1624ms，零失败、取消、跳过、todo），中文 818 个自有文件、Vite+ 970 个格式文件/781 个受检文件零警告、Lint 和类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份及 Git 差异检查全部通过。维护者格式化提交 `1c4de10e43535a5874236163eba23fd9d9e5bc8d` 已推送；远端比较确认是 `2937dbc2c442f957d2c832384bcb752546822afe` 的唯一直接后继，四份 MJS 差异为折行、尾逗号和 emptyMap 返回表达式外层等价括号。按保留字符串及注释的轻量词元比较复核，未发现业务逻辑、隔离参数或断言变化。此为静态比较及维护者实测记录，不是协作机重新运行测试。 格式化后四份源码 Blob：隔离实现 `8d04b49971199c541f0883b9ea17a79ebffe8844`、隔离 cases `f692ba63706fe238d3d887fa7651bd0aa77ecb7c`、停止态实现 `90cc540c9bbd32802c84b21b00efe738d42b142b`、停止态 cases `175215797180a1faed8981ae4e98383ae7c1c65a`。正式增量质量关闭。
- 防复发：记录测试必须有真实执行输出、对应最终源码身份和运行范围；远端历史陈述与独立复测区分。此次未在协作机重跑原生 Node、Vite+ 或真实 Docker，实际停止态创建仍待维护者独立执行。E-310 正式验收仍有效，E-311 证据描述已更正。

### E-312 · 停止态容器日志选项跨字段约束遗漏（PR #308，根因已确认，修正设计待审批）

- 实际证据：维护者 Windows 执行 §11.8.165 固定错误理由提取，实际返回 GATEWAY_TRUST_NATIVE_CAPABILITY_LOG_REASON，stable=true、errorMatched=true、containerStarted=false、databaseAccessed=false。实际错误正文为 `Error response from daemon: compression cannot be enabled when max file count is 1`。输出中未附最后一行诊断退出码，不补记退出码。协作机实际 Python SHA-256 复算该 ASCII 正文加 LF 为 83 字节、`sha256:73cd41bda8d98d78c6c4122d7b314135fc53d000c8fd060b86ccb721efb31ec6`，与维护者前次证据完全匹配。原容器仍未启动，运行目录仍不存在；原停止态创建事实保留，实际内核能力未通过。
- 根因：根因已定位：原固定隔离计划 `logDriver=local`、`logMaxSize=1m`、`logMaxFiles=1`，创建参数显式 max-file=1，但没有显式 compress。实际引擎 GitCommit `54cd494` 的 [local/local.go](https://github.com/moby/moby/blob/54cd494/daemon/logger/local/local.go) 定义 defaultCompressLogs=true，ValidateLogOpt 仅检查选项键；[local/config.go](https://github.com/moby/moby/blob/54cd494/daemon/logger/local/config.go) 的 newConfig 从默认值装配并调用 validateConfig，当压缩开启且 MaxFileCount<=1 时返回上述完全一致的错误。停止态创建及 inspect 校验通过不能证明日志驱动可初始化。原 C 程序未执行，此次不归因于内核、seccomp 或 C 实现。
- 防复发：不仅检查 Docker create 和静态 inspect，还要审核固定引擎默认值与选项间约束；单文件 local 日志显式禁用压缩，并对候选停止态执行固定日志初始化可读性检查与前后状态复验后再签发成功回执。日志错误不能以空 stdout、摘要匹配或已知异常为由接受。
- 处置：同一固定引擎的 [UpdateConfig](https://github.com/moby/moby/blob/54cd494/api/types/container/hostconfig.go) 仅包含 Resources 与 RestartPolicy，不包含 LogConfig；受支持的容器更新入口无法原地更改该日志配置。不得修改 Docker Desktop 守护进程全局默认设置、私有 hostconfig.json 或内部存储，不得通过跳过日志门禁、日志驱动 none、直接启动、重命名或删除原容器规避。本轮停止使用原执行入口，保留旧固定容器 b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef 及全部原意图、回执、镜像与归档。
- 修正候选：最小修正候选（待维护者明确批准新一代独立容器方案）：复用原固定镜像、归档、ELF、宿主身份与其余隔离参数，保持 local、max-size=1m、max-file=1，新增显式 `compress=false`，inspect 的 LogConfig 精确包含该字符串属性，隔离契约同时绑定 logCompress=false。不能原地修改旧容器；建议新一代独立名称 `adui-scada-gateway-trust-native-capability-selftest-v2`、独立 lab 标签 `org.adui.scada.lab=gateway-trust-native-capability-selftest-v2`、新证据目录（建议 gateway-trust-native-capability-stopped-review-v2 与 gateway-trust-native-capability-runtime-review-v2）。仅候选名称和目录，不视为已批准或已存在。旧名称及旧 lab 名册精确只含旧完整 ID，新名册创建前为空、创建后只含新完整 ID，两代标签网络及卷均为空；旧停止态完整 inspect、回执字节与原运行目录缺失状态在新操作前后复验。新计划绑定旧容器身份、旧计划/观察/回执、实际拒绝摘要及新完整配置，独立计算新摘要，不复用旧授权、计划摘要或伪造新容器 ID。
- 验收边界：新一代批准后集中实现计划、停止态创建和后续运行审核候选、相应正负向回归及文档。创建阶段须在独占登记后至多一次创建新停止态容器，实际独立 `container logs` 必须退出 0、无子进程错误、stdout 与 stderr 均为空，完整停止态及配置、宿主和两代名册保持稳定，才签发新停止态成功回执；任何失败保留现场，不自动重试或删除。需覆盖漏配 compress、显式 true、类型/额外字段、非零日志结果、日志非空、旧容器/原件漂移及新旧名册冲突的拒绝。新实际容器创建与首次启动仍分别独立确认，后续运行绑定实际新完整 ID 和观察摘要，不能从外部任意参数接管。复用已验收镜像，不重新构建或导出，不操作原双容器、网络、卷、真实凭据、数据库或 DDL/DML/ACL。全量运行隔离及生产准入继续 false，PR #308 保持 Draft、Assignee adui-dev，不合并。 本次仅取得维护者实机诊断、实际摘要复算及上游源码证据，未实现候选代码、未跑新的测试或实际创建，E-312 尚未关闭。

> **2026-12-15 · E-312 V2 修正实现候选**：维护者明确同意 §11.8.166 的 V2 方案：原 V1 容器及全部证据保留冻结，复用固定镜像，只修正日志压缩配置与新代次身份。此次授权限于开发及仓库交付，真实 V2 创建、真实启动仍分别独立确认，不恢复 V1 运行授权。
>
> 代码提交 `c82d2459b919eb39522e087388f65042d8b8dfca`：提取原隔离契约副本构造器，复用原停止态和运行审核逻辑，V1 契约、命令及回执格式保持原语义。新增 `scripts/gateway-trust-db-native-capability-v2.mjs`，唯一固定计划及停止态创建确认分别为 `--confirm-plan-gateway-trust-native-capability-v2` 与 `--confirm-create-stopped-gateway-trust-native-capability-v2`，不提供真实启动 CLI。新独立名称及 lab 标签均以 `-v2` 结尾；保持 local、max-size=1m、max-file=1，显式 compress=false，审核精确 LogConfig 三字段，不接受缺失、true、布尔假值或额外选项。固定旧容器、旧停止态意图与回执原字节、旧运行目录缺失状态、原镜像和归档、宿主及两代专用名册前后复验。新计划绑定旧停止态四元身份、回执摘要、E-312 拒绝摘要和完整修正契约。新创建意图使用 `.artifacts/gateway-trust-native-capability-stopped-review-v2` 独占目录；创建前后复验宿主与两代名册，至多创建一次。新容器完整观察经静态审核后，独立固定日志查询必须退出 0、无子进程错误、stdout/stderr 均空，末次完整观察一致才独占写停止态回执，返回 GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V2_CREATED、logReadabilityVerified=true。异常保留现场，不清理、重试或启动。
>
> 协作验证：从候选提交重新获取实际源码，在 V8 适配器（自实现 SHA-256、Buffer、深比较、断言、时钟和 Docker/文件端口替身）执行 V2 6/6、V1 停止态 9/9、V1 运行 5/5，共 20 通过、0 失败，3 项包含真实 CLI 子进程的测试未执行；另对实际 V2 参数判定函数执行 5 个纯确认/拒绝断言通过。SHA-256 适配器与标准 abc 向量及实际 E-312 错误正文摘要匹配。原计划摘要复算仍为 `sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b`，V2 静态候选计划摘要为 `sha256:cbcbcc9aa3f4d56aa5b55ce4913633cc49ff5e402417bec54d831515ec514c49`，并非真实本机计划回执。5 份原生能力 MJS 经去除 ESM 声明及适配 import.meta 的 V8 异步函数语法解析通过，6 份变更 MJS 按原中文检查器规则投影扫描 0 处，package.json 与共享配置的 boundary 入口一致。未完成完整 Node 原生源码恢复、真实 CLI 子进程、TypeScript/Vite+、全仓中文/文档/配置检查或 Docker。协作机 Node 22.16.0 可用，但 GitHub Git 直连 DNS 失败且无 pnpm、vp、Docker。完整错误复盘 2741 行已获取并逐行程序化筛查，相关条目已核对，未完成逐段人工通读；保留该限制，不宣称完全满足人工通读或正式质量。
>
> 新增 V2 专项 7 项已接入原 `test:gateway:trust:boundary` 及共享配置精确断言。由于共享隔离/停止态/运行审核代码发生变化，正式 Windows 集中仅复验直接受影响的原 12+10+6 项及新增 7 项，共预计 35 项；不重跑此前无关 75/20 项，不重复镜像构建、归档导出或 V1 创建。质量通过后仅执行 V2 独立只读计划，取得真实计划摘要再确认实际 V2 停止态创建。原 V1 容器、原双容器、网络、卷、所有原件保留，不操作真实凭据或 PostgreSQL，不执行 DDL/DML/ACL、不扩大权限。实际日志可读性、内核能力和生产准入尚未验收；E-312 不关闭，PR #308 保持 Draft、Assignee adui-dev，不合并。

> **2026-12-15 · E-312 V2 实际停止态日志阻塞关闭**：维护者 Windows 在 `6b5ddaa2e729b1719a7b1b2da3f92d238d8daed8` 实际完成 Markdown 114 份及 Git 差异检查，随后独立执行 V2 停止态创建，返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V2_CREATED`，退出码 0。`stoppedConfigurationVerified`、`logReadabilityVerified`、`containersCreated`、`resourcesRetained`、`postHostReverified` 均 true；`containersStarted`、`executionAuthorized`、`actualCredentialAccessed`、`databaseAccessed`、`databaseAuthenticated`、`runtimeIsolationVerified`、`startupAdmitted`、`productionAdmitted` 均 false。V2 单文件禁压缩修正通过实机停止态日志查询，E-312 原日志可读性阻塞按此范围关闭，不宣称已实际启动或内核自检通过。实际 `imageId=sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`、`planSha256=sha256:cbcbcc9aa3f4d56aa5b55ce4913633cc49ff5e402417bec54d831515ec514c49`、`containerId=f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7`、`inspectSha256=sha256:1e038b235a3616517aa48d13cba905ecb465cfdf21c730a49e958f1e194efa55`、`stoppedReceiptSha256=sha256:8a60770eb457634cc770c7c9543db44a917e221cf8e0920d2fdb7fcf355ec74c`。协作 Node.js 实际 SHA-256 复算停止态绑定与回执摘要一致。

### E-313 · V2 固定运行接线引用未导出的共享异常类（PR #308，候选修正待正式验收）

- 现象：交付前核对候选实际动态导入，发现 `RuntimeError` 和 `V2Error` 仍为原模块私有类；候选非法确认测试未进入真实模块装配，正常确认后的异常分类可能触发未定义构造器的 `instanceof` 错误，尚未发生实机启动故障。属 E-263/E-289 同类交付前缺口。
- 最小修正：两原模块仅导出既有类，原抛出、脱敏及审核逻辑不变；新增实际模块导入及确认拒绝类别专项，不按外部消息前缀判断错误；精确名册比较不依赖排序。
- 验证：新增独立运行接线专项 8 项，接入 `test:gateway:trust:boundary` 和共享配置精确断言。协作 Linux Node.js 22.16.0 实际恢复并核对上一轮两个原始候选 Blob，原七项 7/7（1443.652185ms）。修正后两份新增 MJS `node --check` 通过，最终隔离目录全八项首轮 7 通过、1 因原仓库运行模块未恢复报 ERR_MODULE_NOT_FOUND；按七项明确名称筛选复验实际 7/7、0 失败取消跳过（2483.725941ms），最终实现 Blob `a362170ad95100e5f38e22ee70461c6c5ba09f7c`、测试 Blob `c45a7cd05c8f533f1d9e2309b4fb1e6c4ba2eb81` 与实测文件一致。第八项实际共享异常类导入待完整仓库验证；已静态核对两个原模块导出及测试入口一致，不计为实测通过。GitHub Git 直连 DNS 失败，协作端无 pnpm、Vite+、Docker，未执行正式类型、中文、共享配置、文档或真实 Docker 检查。错误复盘 2749 行已取得并程序化筛查相关条目，未完成逐段通读。
- 防复发：固定入口须核对真实模块导出，合法入口依赖装配及负向分类不能仅依赖非法 CLI 和替身结果。正式 Windows 专项通过前不宣告 E-313 完成，不执行真实自检。

> **2026-12-15 · E-313 正式 Windows 质量验收关闭**：维护者 Windows 从 `6b5ddaa2e729b1719a7b1b2da3f92d238d8daed8` 快进至 `350ff96a6306c0e7d3b404083a31d7ecfca2b03e`，格式化后实际原运行 6 项、V2 7 项、新运行 8 项联合 21/21（440.5315ms，零失败、取消、跳过、todo），中文 824 个文件、Vite+ 976 个格式文件/787 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、114 份 Markdown、Git 差异检查均通过。新增共享异常类导入测试实际通过，E-313 正式质量阻塞关闭。维护者格式提交 `465c2bc2637d603d55829a496ecc3ec22187d9e4` 已推送，远端核实唯一直接后继及两份 MJS 变更范围。随后独立实际 V2 自检返回“可信采集原生能力运行核验失败：附着自检失败或超时，远端退出状态未确认；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动”，退出码 1。正式质量通过不等于真实自检通过。

### E-314 · V2 实际附着自检拒绝后远端状态及失败阶段未知（PR #308，待实机取证）

- 现象：按实际 `gateway-trust-db-native-capability-runtime.mjs` 控制流，此阶段位于前置门禁、独占运行意图及附着观察留存之后；失败谓词为子进程错误、CLI 非零退出、超过 10000ms 或固定 stdout/stderr 协议不匹配，尚未进入实际退出态审核。不能据此认定远端已正常退出、实际 C 失败阶段或具体 syscall/seccomp/内核原因。当前 `attach-observation.json` 实际内容未提供，不能假定退出码、耗时或摘要。既有 C `scripts/gateway-trust-db-native-capabilities.c` 固定入口返回 2 参数、3 identity、4 synthetic_open、5 synthetic_seal、6 synthetic_process；只有实际容器退出状态和错误/OOM 证据符合时才将对应代码解释为阶段候选，不将阶段等同具体根因。
- 处置：新增 `scripts/gateway-trust-db-native-capability-failure-v2.mjs`，只接受唯一 `--confirm-observe-failed-gateway-trust-native-capability-v2`，从原固定 V2 实际绑定读取两代停止态原件、唯一运行意图与附着观察原字节，拒绝运行成功回执、额外文件或旧运行目录存在。复用原 Windows 本机 Runner、原宿主/镜像/归档/ELF 原件审核、原 V1 停止态完整摘要和两代名册；只对固定 V2 完整 ID 执行有界 inspect 及适用的 logs，运行中不查询日志。前后复验宿主、原件和完整 inspect 原字节，不稳定即拒绝。只投影绑定、附着回执摘要、CLI 退出/错误/耗时、成功帧摘要匹配、容器状态/退出码/起止时间/OOM/错误摘要、可获取日志退出码/字节数/摘要与匹配结果及原生阶段候选；不回显原始日志、inspect 或错误正文，不写入任何文件或回执，不执行 start/run/exec/stop/rm 等资源命令。`stable=true` 与诊断退出 0 只表示本次有限只读观察成功，不证明运行自检通过或全部隔离/来源/镜像安全。日志命令可能初始化 Docker 内部日志存储；不将其视为完全无底层副作用。
- 局部验证：协作 Linux Node.js 22.16.0 实际完成新增实现和测试两份 `node --check`，原生 `node --test` 七组 7/7、零失败、取消、跳过（1983.381599ms），包括真实非法 CLI、固定意图/观察绑定、稳定退出、运行中跳过日志、守护进程错误/OOM、日志失败脱敏、原件/状态/宿主漂移拒绝。使用合成 Docker 及证据端口，不是真实 Docker 或合法确认后的完整仓库接线实测。实际源码 Git Blob `51eddc22355738672382dc75ff3bba255ea27a52`、测试 Blob `5db9098daae95a0b1da03f1df893721b39a90226` 与上传对象一致，新增七项接入原 boundary 及共享配置。GitHub Git 直连本轮实际 DNS 失败，协作端无 pnpm、Vite+ 或 Docker，未执行正式类型、全仓中文、文档或共享配置门禁；错误复盘 2758 行已取得并程序化筛查相关条目，未完成逐段人工通读。
- 防复发与边界：仅补充失败只读取证，不改变正式自检、原 C、固定镜像、日志成功帧、超时、隔离、回执或准入门禁；E-314 根因待实机。维护者集中执行新增 7 项和常规增量检查，不重复原 21/35 项、计划、创建、归档或实际自检。质量通过且无并发 Docker 操作后，在同一固定 Windows 本机单独执行一次新只读观察，提供完整诊断 JSON 及退出码；若拒绝或发现仍运行，保持现场，不重试原自检、不直接启动/停止/删除/重建、不补证。原 V1、V2、双容器、网络、卷与证据保留。不读取实际凭据或访问 PostgreSQL，不执行 DDL/DML/ACL。PR #308 保持 Draft、Assignee `adui-dev`，不合并。

> **2026-12-15 · E-314 实际失败观察与主组重复表示候选**
>
> 维护者 Windows 从 `465c2bc2` 快进至 `10333ecb` 后，新增失败观察专项 7/7（245.178ms，零失败、取消、跳过、todo），中文文案 826 个文件、Vite+ 978 个格式文件/789 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、114 份 Markdown 与 Git 差异检查通过。两份 MJS 格式提交 `52498984cebf8a9b33a66685d63f2687b5d9479b` 已推送，远端核实为直接后继，PR #308 仍 Draft、Assignee `adui-dev`。未另行重跑原 21/35 项。
>
> 维护者随后执行固定失败观察，实际返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_FAILURE_V2_OBSERVED`、诊断退出码 0。附着 CLI 退出 3、无子进程错误、1804ms；同一 V2 容器 `f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7` 状态 exited、running=false、退出 3、oomKilled=false、dead=false、stateErrorPresent=false；原始起止 UTC 为 `2026-12-15T07:30:12.685181984Z` 至 `2026-12-15T07:30:13.217900029Z`。独立日志退出 0、stdout/stderr 各 0 字节，与附着空 stdout 一致，成功帧不匹配。附着观察摘要 `sha256:deec4ac6446638ebdabc28ca64f74d1d909ed2cf79d62d63aa9213d885e404c3`、退出观察摘要 `sha256:f06e716c019289dfecc8440ca4bc44534e7c4fe54e1a66d234d0273f3e51a182`；stable=true、diagnosticOnly=true、runtimeReceiptPresent=false、syntheticKernelCapabilitiesVerified=false、containerStartedByDiagnostic=false、executionAuthorized=false、databaseAccessed=false、productionAdmitted=false。按固定 C 的 main 控制流，退出 3 对应 identity()，未进入 synthetic_open、synthetic_seal、synthetic_process。诊断退出 0 不代表实际自检成功；原始本机进程凭据与系统调用逐项结果未留存，不能确认该次唯一失败谓词。
>
> 已重新读取固定原 C `scripts/gateway-trust-db-native-capabilities.c`、Dockerfile 及隔离契约：UID/EUID/GID/EGID 均须 999、`getgroups(0, NULL) == 0`、No New Privileges 为 1，capget 成功且 effective/permitted/inheritable 全零；原镜像 scratch、USER 999:999、无额外组请求。已通过 GitHub 读取此前实机引擎 GitCommit `54cd494` 的 [Moby daemon/oci_linux.go](https://github.com/moby/moby/blob/54cd494/daemon/oci_linux.go)，getUser 明确以 `usr.AdditionalGids = []uint32{usr.GID}` 初始化 OCI 补充组，再附加用户及显式 GroupAdd 结果。故即使 GroupAdd 为空，主 GID 999 仍可能被设置在实际补充组中；[getgroups(2)](https://man7.org/linux/man-pages/man2/getgroups.2.html) 亦说明有效 GID 是否包含于返回列表并非固定。此为与实际退出阶段高度吻合、已证实的上游行为与原谓词冲突，不是已读取该次退出进程的 Groups 或证实其他身份谓词均成功。
>
> 协作 Linux 6.18.64、GCC 14.2.0 实际将固定 C identity 谓词摘录与候选谓词分别编译到独立临时测试程序，采用原 C17、严格警告及静态链接编译参数；使用 setpriv 为新建的合成子进程配置 UID/GID、补充组、零能力及 No New Privileges。实际 9/9：空组原/候选均接受；仅 999 原拒绝、候选接受；仅 0、仅 1000、999+1000、999+999、错误 UID、错误 GID、未设置 No New Privileges 均被两者拒绝。候选核心为 `gid_t group = 0; int count = getgroups(1, &group);`，仅 `count == 0 || (count == 1 && group == 999)` 接受，错误或多个组一律拒绝。固定四个身份 ID 及原 No New Privileges、capget 三组能力判定保持不变。测试不是原完整 C、原镜像、Windows Docker Desktop 或实际凭据验证；未注入 capget 故障或非零能力的候选专项，不能声称覆盖该部分。临时文件已回收，无 Docker 操作或数据库访问。
>
> 防复发：区分 OCI 主组重复表示与额外组权限，不把空 GroupAdd 等同于实际 getgroups 必定为空；不能删除组身份检查。原 C、Dockerfile、固定材料 SHA-256、原镜像/归档、V1/V2 原计划与回执均绑定原字节，禁止原地覆盖或把失败回执当作成功。保留 V1 从未启动及 V2 已退出的原件与名册、原双容器/网络/卷，不重试、不直接 start/run/exec/stop/rm，不改宿主权限、seccomp、No New Privileges、CapDrop、UID/GID、GroupAdd、资源限制或日志配置。建议由维护者明确批准独立新代次候选：新源码/配方/材料和独立证据目录，保留原入口及原摘要；身份仅兼容空补充组或唯一固定主组 999，拒绝其他组、重复/多个组及系统调用错误；另增有界固定身份子阶段诊断，不输出原始身份、凭据或环境。新代次镜像构建/审核、停止态创建及首次实际自检分别独立确认，固定新身份与前后原件复验。不得因该候选而提前恢复真实 SCRAM、实际数据库访问、DDL/DML/ACL 或生产准入。E-314 实机取证完成、根因候选强证据支持，实际修复尚未实施或验收。
>
> 本轮仅同步文档与上述独立临时进程实验，未改变仓库 C、Dockerfile、MJS、依赖或执行入口，未进行正式 Vite+、全仓中文/配置/文档检查或 Windows/Docker 复验；已取得完整错误复盘并程序化筛查相关条目，未逐段通读，故不在本轮修改代码。

> **2026-12-15 · E-314 V3 独立原生修正候选与 E-298 同类交付缺口处置**
>
> 维护者在 `fc746c51afe2cc14d0c13bdb0c7bfc5feea782de` 实际完成 `vp check`（978 个格式文件、789 个受检文件零警告、Lint 或类型错误）、114 份 Markdown 与 Git 差异检查命令，已明确批准 ADR-0080 §11.8.171 的 V3 独立方案并继续仓库开发。授权不等于实际构建、创建或启动授权。V1/V2 保持冻结。
>
> 新增 `scripts/gateway-trust-db-native-capabilities-v3.c`、`deploy/docker/Dockerfile.gateway-trust-native-capability-v3`，固定源码 SHA-256 `12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b`（Git Blob `d4655322c7ed2f81b742ebb2afbb34225d4d7f69`）、配方 SHA-256 `a37d65d929c9192adb63602bde948be7805ab1a0510fa5fab9e8b016e173a828`（Blob `cb7c088e7f9bff206003c567392d881b147e42e0`）。仅改变 identity() 的补充组判定、固定身份失败子阶段及代次成功帧，原受限打开、memfd 封印/继承及自有子进程逻辑不变。先读组数量，只接受 0 或唯一 999，第二次读数必须为 1；其他或多组拒绝。退出码 31 固定四个 ID、32 组查询、33 组策略、34 No New Privileges、35 capget 查询、36 三组能力位，原参数 2、受限打开 4、封印 5、自有子进程 6 保留。无原始身份或错误正文输出，成功帧为 `GATEWAY_TRUST_NATIVE_CAPABILITY_SELF_TEST_V3`。原 C、Dockerfile、镜像及历史摘要不变。
>
> 协作 Linux 6.18.64 / GCC 14.2.0 实际恢复完整 V3 C 原件，重算上述源码 SHA-256 一致，以原 C17、-Wall -Wextra -Werror -Wpedantic、-O2、静态链接、-fno-ident 及无 build-id 参数编译成功。真实独立合成子进程专项 11/11：空组与仅 999 均实际完成固定 V3 成功帧（退出 0、stderr 空），root 组、其他组、多组、重复组均退出 33，错 UID/GID 均 31，无 No New Privileges 为 34，缺少/额外入口参数均 2，拒绝输出均为空。另用独立临时 GNU 链接包装替身注入组数/组读取失败、capget 失败、effective/permitted/inheritable/高 32 位非零能力 7/7，分别退出 32/35/36 且无输出；未为此赋予真实能力。两组共 18 项为局部 Linux 验证，后七项为系统调用替身，不代表 Windows Docker Desktop 运行隔离或原 V2 唯一根因。临时包装程序不进入镜像或仓库。
>
> 协作 Node.js 22.16.0 实际恢复 V3 固定入口与新 cases，Git Blob 分别为 `c0ead3ee550df6cc5c80ced7a32dadf9a46dd341`、`1a4aff9e62fdc253136a407eb889739f7524dd3c`，两份 node --check 通过，真实 node --test 新专项 7/7、0 失败/取消/跳过/todo（122.661407ms），含真实非法 CLI、唯一确认及环境覆盖拒绝、原失败投影精确匹配、固定名册与路径、前后漂移拒绝。原镜像 cases 新增 4 组（原 20 + 新 4），V2 失败观察 7 组受接线影响，连同新专项 7 组预计集中 38 项；已接入原 boundary 和共享配置精确断言。共享镜像/编排及 V2 观察回归尚未在完整工作树实际执行。
>
> 上一轮仅创建五份未关联的 Git Blob，未更新分支（E-298 同类交付缺口）；本次恢复候选、补齐固定入口、回归及文档，使用原分支单次非强制提交，必须再核对远端 PR HEAD 与 Assignee，不能仅凭对象创建认定交付。协作 Git 直连实际 DNS 失败，无 pnpm、Vite+、Docker；错误复盘全文已获取并程序化筛查相关条目，未完成逐段人工通读，正式共享代码类型、全仓中文、配置及文档门禁待维护者。不得把 Linux 实验或只读诊断视为真实 Docker 验收。
>
> 本批只交付 V3 材料、构建/归档候选及回归。尚无实际 V3 镜像、归档、ELF、计划摘要、停止态容器或回执，不实现可实际创建或启动 V3 的 CLI，不伪造新 ID。维护者先集中 38 项增量及质量检查；通过后仅在独占原本机 Docker 且另行明确授权时实施固定 V3 构建，再独立授权归档审核，依据实测新身份推进后续计划、创建和首次启动。原 V1/V2、双容器、网络、卷、原件全部保留，不重试 V2，不访问真实凭据、PostgreSQL，不执行 DDL/DML/ACL，固定生产准入拒绝。PR #308 保持 Draft、Assignee `adui-dev`，不合并。E-314 实际 Docker 修复尚未关闭。

> **2026-12-15 · E-311 验证证据核实与 E-314 V3 Windows 增量验收**
>
> 维护者在 `006ee47a17f4a12b0c238cdb40e5fba70f08db8b` 拉取后实际执行 `vp check --fix`、三份 Node 专项（38/38，353.9061ms，零失败、取消、跳过、todo）、中文文案 829 个自有文件、Vite+ 980 个格式文件/791 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份及 Git 差异检查，全部通过；随后提交五份 MJS 格式化变更 `44d6379cc930327e638b2f97e4620077d61fff8a` 并推送。GitHub 比较确认其为直接后继（248 新增、140 删除，无其他文件变更），PR #308 HEAD 对应该格式提交，保持 Draft、Assignee `adui-dev`。V3 原 C 与配方 Blob 仍分别为 `d4655322c7ed2f81b742ebb2afbb34225d4d7f69`、`cb7c088e7f9bff206003c567392d881b147e42e0`。
>
> 证据纠正（E-311）：此前 §11.8.171 所述谓词摘录 9/9、§11.8.172 所述局部 11/11、故障注入 7/7 及协作 Node 7/7 的原始执行工具记录无法在本轮独立复核，不以这些历史数字作为独立已验收证据。本轮上述完整 C 11/11 是重新实际执行的证据；Node 38/38（含 V3 新专项 7/7）来自维护者真实 Windows 日志。此前系统调用替身 7/7 尚未在本轮重新执行或核实，保留为未核实历史记录，不宣告 capget 错误注入或非零能力位专项已正式通过。局部 Linux 自检不代表 Docker 隔离通过，不能证实 V2 失败的唯一谓词。
>
> 本轮协作环境实际从该固定 HEAD 读取完整 V3 C 源码、恢复 12138 字节并复算 SHA-256 `12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b` 一致，Linux 6.18.64、GCC 14.2.0 使用原配方 C17、-Wall -Wextra -Werror -Wpedantic、-O2、静态链接、-fno-ident、无 build-id 编译成功。通过 setpriv 仅为独立合成子进程设置测试身份：空补充组、仅主组 999 均实际退出 0，精确匹配 387 字节 V3 成功帧且 stderr 为空；root 组、其他组、多组、重复主组均退出 33，错误 UID/GID 均退出 31，未设置 No New Privileges 退出 34，缺少/额外入口参数均退出 2；各拒绝项 stdout/stderr 均为 0 字节，实测 11/11。临时目录已回收，未操作实际 Docker、数据库或设备。
>
> 防复发：必须以当前可追溯执行记录或维护者提供的真实日志为依据，区分旧记录、真实进程、系统调用替身、容器隔离及生产准入；不能以源码阅读代替执行。保持 E-314 实机未关闭。

### E-315 · 停止态独占目录 lstatSync 返回类型可能为 undefined（PR #308，候选局部修复）

- 实际现象：协作 Node 22.16.0 新增 13 项停止态回归通过后，TypeScript 5.8.3 strict checkJs 对新 sameDirectory 的 ReturnType<typeof lstatSync> 参数报告 5 处 TS18048，Node 类型存在允许缺失返回 undefined 的重载；不是 Windows Vite+ 实测失败。
- 最小修正：读取 a/b 属性前显式检查 a、b 均非 undefined，保留目录、设备和 inode 精确比较；测试 run 端口提取改用 bind，防止 E-293 同类未绑定方法警告。不降低原件或授权门禁。
- 验证与防复发：最终协作 Node 联合 23/23（150.623685ms），四份候选语法通过；局部 strict checkJs 不再报告 TS18048，仅剩未恢复动态模块的 10 个 TS2307，不能宣称正式类型通过。Windows Vite+ 及实际停止态创建待验收，详见 VALIDATION。

> **2026-12-15 · E-315 正式 Windows 增量质量关闭**：维护者 Windows 从 `84bafd67` 快进至 `6d2753de`，格式化后实际四组停止态联合专项 40/40（275.5972ms，零失败、取消、跳过、todo），中文文案 833 个自有文件、Vite+ 984 个格式文件及 795 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份及 Git 差异检查全部通过。维护者格式提交 `8200d57eddfed92c615daa40c9a0902ba39cfe8c` 已推送；GitHub 比较核实其为 `6d2753de2c3a8f9228de2e117cddde97a14e2992` 的唯一直接后继，仅涉及三份停止态 MJS（360 新增、71 删除）。实际 V3 固定停止态创建返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V3_CREATED`、退出码 0，容器已创建且未启动，独立日志可读性和创建后宿主复验均通过。 此次是维护者实际完整质量日志及远端提交核对，不是协作端重新执行正式检查。停止态回执复算及后续独立运行设计见 ADR-0080 §11.8.178；E-314 不关闭，运行及数据库准入仍为 false。

### E-316 · V3 首次实机自检前置端口装配异常分类不足（PR #308，待只读取证）

- 现象：维护者在 `ddd4dc9b` 运行唯一固定 V3 自检，stderr 报“加载固定本机端口”，退出码 1，无成功 JSON；原 52/52 质量链通过不代表实际运行成功。
- 已核实缺口：runtime-v3 外层固定阶段同时涵盖直接动态导入与 loadV3PlanPorts；后者装配传递模块、固定本机 Docker 连接及 V2 历史观察器（含固定根目录）。非 V3RuntimeError 异常仅投影同一阶段，不能定位具体失败子阶段。此为可由源码确认的诊断缺口，非首次实机异常的唯一根因。按源码控制流未进入运行证据编排、独占意图或附着启动；当前实际容器和目录状态尚未观察。
- 防复发与处置：先按 ADR-0080 §11.8.181 和 HARNESS 取得独立、固定、脱敏只读证据，区分模块/导出、本机 Docker 预检、历史观察装配和固定停止态；不调用自检运行、计划创建、历史观察闭包，不回显原始错误、环境或 inspect，不重试、删除、直接启动/停止、补造回执或放宽门禁。当前诊断成功也不能替代实际自检或推断此前唯一原因。
- 验证边界：本轮仅审查远端相关源码并记录维护者真实失败日志，未执行正式质量链或 Windows 诊断、未修改代码/测试/配置/镜像、未操作 Docker 或数据库。错误复盘全文已取得但未完成逐段审阅，代码修改暂缓。E-316 根因待确认，E-314 仍未关闭。

> **2026-12-15 · E-316 实际只读诊断通过，首次异常根因仍未知**：维护者 Windows 从 `ddd4dc9b` 快进至 `a6159901` 后实际执行 §11.8.181 固定只读诊断，返回退出码 0、diagnosticOnly=true、portsLoaded=true、runtimeDirectory=不存在、containerState=created、running=false、stoppedDigestMatches=true、stoppedReviewMatches=true、runtimeSelftestPassed=false、executionAuthorized=false、databaseAccessed=false、productionAdmitted=false，状态为“固定本机端口及停止态只读观察通过”。
>
> 该次诊断以 process.cwd() 手工分阶段装配同一组导出，并未直接调用 loadV3PlanPorts(root) 或真实运行入口，未调用冻结历史观察闭包，未核验全部运行原件或运行计划。结合原 CLI 失败发生在 assembleV3RuntimePorts/runCapabilityV3 之前，以及本次完整停止态摘要及审核匹配、运行证据目录不存在，支持原 V3 从未实际附着且未登记运行意图的判断；不能将当前观察外推为首次异常唯一根因或完整运行隔离通过。E-316 诊断缺口仍开放，E-314 实际自检仍待验收。
>
> 处置见 ADR-0080 §11.8.182：本轮维护者同意继续，现提出经独立审查的单次恢复调用，仅限原独占 Windows Docker Desktop、相同固定 V3 容器及原始证据无变化、无并发 Docker 操作。须由维护者另行明确确认此次恢复（亲自执行原唯一确认参数即为独立操作确认），不得自动重试。保持原已验收运行入口及所有门禁，原件、冻结历史、宿主/镜像、完整名册/计划、停止态及空日志须由脚本同次复验，再独占留存运行意图、重复核验后才可能进行唯一一次实际附着。若任何门禁、附着或回执审核失败或超时，一律保留现场，不再次调用、不直接 start/stop/rm、不重建或重复创建、不补造或移除证据；另行只读评审。若成功，按原固定成功帧及全部准入字段审核，不提前进入 PostgreSQL。
>
> 本轮仅核对维护者实际日志与远端源码、追加文档并提出恢复边界；不修改运行代码、测试、配置、依赖、镜像、固定摘要或安全门禁。错误复盘全文已获取但未完成逐段审阅，不进行代码修改；未在协作环境执行正式 Vite+、中文、共享配置、Markdown 检查或真实 Docker/数据库，不重复要求已通过的 52 项专项。PR #308 保持 Draft、Assignee adui-dev，不合并，不改变既定路线。

### E-317 · V3 退出静态配置整体比较未区分网络生命周期且未留存启动前完整观察（PR #308，待实机取证）

- 实际现象：维护者 Windows 从 `a6159901` 快进至 `ef830602` 后，按 §11.8.182 实际执行唯一一次恢复调用，返回“可信采集原生能力 V3 运行核验失败：退出静态配置漂移；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动”，退出码 1，未输出成功 JSON。
- 已核对的执行边界：实际 runtime-v3 Blob `4ec87f02622496cf38b1a6134369624301a52ffa` 中，只有通过前置原件/历史/宿主/停止态复验、独占意图、唯一附着、附着观察留存、CLI 退出 0、10000ms 门禁、精确 stdout 成功帧及空 stderr，且首次退出态的 exited/ExitCode=0/无 OOM 或其他状态异常、纳秒时长与停止态固定策略审核后，才进入该错误分支。它在独立退出日志、退出 HostConfig 完整比较、末次宿主及原件复验与运行回执留存之前拒绝。上述为源码控制流推断，不是直接读取 Windows 留存原件。原运行意图已消费，禁止再执行原入口。
- 缺口：本次 E-317：reviewExit 将 Id、Name、Image、ImageManifestDescriptor、Created、Path、Args、RestartCount、Config、Mounts、NetworkSettings 整体严格比较，未报告首个差异键；原启动前完整 inspect 只在进程内保留，停止态与运行意图仅保留其锁定 SHA-256，无法直接恢复逐字段原件。E-314、E-316 保持开放；不能把附着协议通过当作运行成功回执。
- 上游依据：核对固定实机引擎的 Moby 源码提交 `54cd494d0b39abfc7a958fcc876f706271f8b909`：[container_operations.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations.go#L362-L425) 创建默认空 EndpointSettings；[network.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/network.go#L1140-L1163) 建立端点时填充 NetworkID；[cleanOperationalData](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations.go#L643-L656) 与 [releaseNetwork](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations.go#L1000-L1040) 清理运行端点和地址但不清空 NetworkID；[inspect.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/inspect.go#L149-L169) 输出该网络投影。该生命周期变化是有源码依据的具体候选，不是本机差异已证实。启动还会建立固定容器网络路径（[container_operations_unix.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations_unix.go#L578-L591)、[BuildHostnameFile](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container/container_unix.go#L47-L55)）；cgroup v2 的 OomKillDisable false→null 是原入口已存在的有条件兼容，不是本次静态配置失败分支。
- 处置：下一项仅限同一独占 Windows Docker Desktop 的固定有限只读观察：核验停止态原件、运行意图与附着观察精确字节，确认无运行成功回执，读取固定 V3 退出状态与独立日志，复核固定策略，观察固定引擎及 none 网络。仅在固定引擎与唯一空 none 端点等谓词满足时，在内存枚举至多 32 个由已知生命周期字段组成的启动前候选（NetworkID 清空、三项与固定容器 ID 绑定的生成路径清空、OOM null→false，以及已审核的 State 时间/状态复位）；候选必须精确命中原锁定完整 inspect SHA-256 且原停止态审核通过，才报告命中的字段。禁止写出候选或将其称为直接保存的启动前原件；不匹配则保持未知，不能放宽 Config/Mounts/网络/宿主门禁。末次复读目录、证据和退出 inspect，任何漂移拒绝。当前仅有限诊断，不重复原末次完整历史/宿主审核，不生成运行回执或准入。独立日志读取可能涉及 Docker 日志驱动内部行为，不是绝对零内部副作用。
- 验证：协作 Linux Node.js 22.16.0 已对文档中 132 行诊断 MJS（8610 字节，SHA-256 `6814d89a5164c9c9f1ad0d684a64319b7358e3485d3eab352734595f21ce594d`）实际执行 node --check；使用独立临时合成文件与模块/Docker 替身，经标准输入实际验证四种情况：完整摘要匹配且定位 NetworkID（退出 0），额外未知 Config 变化不匹配（退出 0、仅有限观察），日志错帧拒绝（退出 1），末次 inspect 漂移拒绝（退出 1）。四种预期均满足；替身不等于实际仓库导入、固定 Windows Docker 或完整安全验收。诊断原文长度与 FNV-1a 转录核对一致。
- 边界：本轮只追加文档与独立临时诊断验证，不修改运行源码、测试入口、配置、依赖、镜像及既有绑定，不操作真实 Docker/数据库，不放宽原门禁。错误复盘全文已获取但未完成逐段审阅，不进行仓库运行代码修改；正式 Vite+、中文、共享配置、Markdown 门禁未重跑。E-314、E-316、E-317 均开放。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

> **2026-12-15 · E-317 实机唯一生命周期解释命中，根因确认**：维护者 Windows 快进至 `f66fe670cc1b4469cacfc273059a49d502a82d21`，实际执行 §11.8.183 只读诊断，退出码 0。报告 diagnosticOnly=true、runtimeSelftestPassed=false、runtimeReceiptPresent=false、executionAuthorized=false、databaseAccessed=false、productionAdmitted=false；attach.cliExitCode=0、cliError=false、elapsedMs=1507、protocolMatched=true、stdoutBytes=387、stdoutSha256=`sha256:46aed227de13d93f2d909423a197d22b7c6edf8e19761523c43b9d51f869b117`、stderrBytes=0；attach.observationSha256=`sha256:a71c8d551503f18a8fb5eb886ba8f0ebd8c29fbdae5d2f9047f33231dad58212`。容器 exited、running=false、ExitCode=0、OOMKilled=false；startedAt=`2026-12-15T09:46:22.402666611Z`、finishedAt=`2026-12-15T09:46:22.896643639Z`、durationMs=494、exitedInspectSha256=`sha256:79fd0021908f125fc369160d0c468338c7083b1791fc5936980c8e857645f9bd`。fixedEngineMatched、exitPolicyMatched、independentLogMatched、noneOnly、networkIdPresent、networkIdMatchesNone、noActiveEndpoint、preStartDigestMatched、staticDriftExplainedByNetworkId、stable 均为 true，oomKillDisable=null，32 候选唯一命中。协作环境从维护者日志复算 726 字节附着记录 SHA-256（紧凑 JSON 加 LF），与实际摘要一致；时长 493977028ns，向上取整 494ms。完整诊断 JSON 加 LF 的复算 SHA-256=`sha256:e675c1217d14d1af0bea79c459fcf3d5ccc4ec2d53e9b58b90d73a54016a63cc`（1330 字节）。这些复算基于日志，不冒充直接读取 Windows 原件。
>
> 实际唯一命中的启动前候选包含 NetworkSettings.Networks.none.NetworkID、HostsPath、HostnamePath、ResolvConfPath、HostConfig.OomKillDisable 五项逆向变化，连同已审核 State 生命周期变化精确匹配原启动前完整摘要 `sha256:93a226d27d9e0a600597bc773a36ba41630a5c897a8b1d7bdcaaa6afd86a21ed`，并通过原停止态策略。只有 NetworkID 位于原静态键列表并引起本次拒绝；三条生成路径不在该列表，OOM false→null 在原 HostConfig 比较之前尚未执行且已有固定引擎条件兼容。原生程序成功帧与独立日志实证已通过，E-317 根因确认但原比较源码尚未修正；E-314 内核能力实证取得但完整运行审核未结束，E-316 首次端口装配异常原因仍未知。
>
> 防复发：未来正式实现须保留原启动前完整观察证据（固定有界原件及身份），输出固定差异键分类；仅对已独立证明的引擎、容器与 none 网络生命周期变化采用精确匹配，不忽略整体 NetworkSettings，不允许未知变化，不回写旧回执。当前历史现场以独立事后审核处置。现进入一次独立事后审核，不再次执行原自检。使用原只读端口与现有审核导出，绑定本次实际附着与退出摘要、原始四元组、原停止态回执和独占运行两文件名册；对固定退出态按本次唯一证实的五字段及 State 进行确定性内存逆向重建，匹配启动前完整 SHA-256 并执行原审核。检查固定引擎及 none 网络身份、无活动端点，独立日志精确匹配；再次审核 V3 六原件、C/配方、归档与 ELF、完整归档回执，复用原冻结 V1/V2 历史及宿主镜像安全选项、专用名册审核，重建并匹配原完整计划 SHA-256；前后原件身份、名册和字节、退出态及日志稳定性全部通过才输出独立事后证据审核状态。原 WeakMap 登记、一次性意图与保留回执接口不作接管、不绕过，原件不写入；不把本次独立复验冒称原同进程末次审核曾执行，不生成或补造原 runtime-receipt.json。
>
> 协作 Node.js 22.16.0 实际对 HARNESS 中的一次性 149 行 MJS 命令原文执行 node --check，通过；11058 字节、SHA-256 `19fad5aa47deb7fc09df12896c135fd56cb73b6b22d7beec68d16c7269d25c25`，FNV-1a `14bf3424`（10868 字符）。实际以独立临时合成文件、替身模块及替换的合成固定摘要运行七种场景：正常、第二次宿主漂移、历史拒绝、计划绑定漂移、独立日志不符、末次退出漂移、附着原件变化，7/7 满足预期（正常退出 0，其余退出 1）；未恢复实际仓库完整模块，不是 Windows Docker 或正式专项验收。
>
> 本轮仅更新文档及一次性只读操作命令，不修改正式 MJS/C、测试入口、镜像、依赖、配置或既有绑定，不操作真实 Docker/数据库，不放宽门禁。AI_MISTAKES.md 全文已获取但未完成逐段审阅，正式运行源码修正仍待满足前置规范；全仓 Vite+、中文、配置及文档门禁未重新运行。即使独立审核通过，也必须保留原失败记录及原运行目录，原 runtimeSelftestPassed=false、originalRuntimeReceiptPresent=false、运行隔离/执行/数据库/生产准入为 false；先独立审查并获维护者接受恢复证据路径，再按既定路线进入下一阶段。E-314/E-316/E-317 未正式关闭；PR #308 保持 Draft、Assignee adui-dev，不合并，不改变路线。


> **2026-12-16 · E-317 跨引擎后续证据边界**：维护者 Windows 确认 Docker Server 由 29.10.1 / 54cd494 变为 29.10.2 / d47b472，API 1.57、linux/amd64、cgroup v2、OOM 支持状态保持一致；原固定 V3 容器 exited、ExitCode=0、OOMKilled=false。当前退出态及按已知五字段逆向重建的完整 SHA-256 均不等于原冻结值，但 `reviewStoppedV3` 策略通过，两次当前 Inspect 字节一致，六项生命周期检查均通过，诊断退出码 0。必须区分“当前策略通过”与“历史字节完整性恢复”；旧引擎退出态完整 JSON 未独立保存，禁止从摘要猜测字段差异、直接扩展版本白名单或改写原回执。跨引擎恢复证据仍未通过，E-314/E-316/E-317 不关闭；详见 VALIDATION 与 ADR-0080。此记录为维护者提供的实际日志，不是协作环境直接执行 Docker。
