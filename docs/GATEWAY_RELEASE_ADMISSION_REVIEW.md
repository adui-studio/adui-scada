# ADui SCADA · V0.4 A7 正式发布安全准入专项评审

- 日期：2026-12-02
- 评审基线：PR #263 / `6c14151f04f2a8ac61c00c87fd59953c32b714c1`；main 基线 `1de3108c91302ee91db6b344594aa78fef17d901`
- 关联：[ADR-0002](adr/0002-industrial-io-security.md)、[ADR-0069](adr/0069-release-pointer-atomic-publication-design.md)、[ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)、[正式发布事务评审](RELEASE_TRANSACTION_REVIEW.md)
- 结论：**完成候选源码边界评审；生产准入拒绝，A6 实机验收仍待完成。** 本文件不授予发布、回滚、现场采集、设备写入、部署或数据库操作权限。

## 1. 评审对象与证据等级

A7 只评审 A1–A6b 累计候选和原有正式发布路径，不实现真实网关协议、生产鉴权、准入令牌或放行开关。沿用 ADR-0069 已批准的 R-01～R-08，不新增用户授权。按 ADR-0074，A8 是本机模拟闭环集中验收，不是工业现场安全审批。

- **源码核对**：按固定提交回读实际实现与 Git tree；只能说明当前候选控制流、隔离和文件未变，不能证明运行装配。
- **局部实测**：协作环境 Node 22.16.0 的隔离探针；注明实际源码 Blob、替代依赖、测试范围和结果。
- **前序记录**：引用 [VALIDATION](VALIDATION.md) 中 A2–A6a 的已有局部结果，A6b 尚无完整专项结果，不能把旧结果绑定到最新 HEAD。
- **待验收**：正式工具链、真实 NestJS/浏览器/数据库/现场证据尚未取得；不得用候选代码、Mock、测试数量或本文件代替。

## 2. 固定拒绝与正式业务路径

对 main 与候选基线的完整非截断 Git tree 比对，累计 47 个路径变化；以下 11 个关键文件 Blob 完全一致：默认根模块、正式服务启动入口、工程 HTTP 控制器及异常过滤器、正式发布安全门禁、原生发布仓储、工程 ACL Guard、正式 PublishedRuntime 及其视图、Core 静态发布预检和 pnpm 锁文件。未发现现有服务端非 gateway-lab 源码、Prisma 目录、部署目录、compose、既有正式发布 Runtime、Core 发布/报警/历史文件改动。Web 入口、Core/Runtime 导出及共享 SSE 传输有改动，仍须编译、构建与运行复验。文件未变不等于装配、安全或生产验收。

### 2.1 新发布和内部回滚

1. `ProjectApiController` 公开发布 POST 需可信 ScadaSessionGuard、ScadaProjectGuard 和独立 release:publish；Cookie 写请求核对 Origin、同源 Fetch Metadata、绑定会话的 CSRF。默认 AppModule 不装配业务 API，回滚未注册公开 HTTP 路由。
2. `Prisma8RuntimeProjectReleaseStore.publish` 在原生事务锁内复核工程、活动会话和独立 ACL、发布状态、幂等语义、编辑 head 与发布代次 CAS、不可变快照；`rollback` 同样复核独立 release:rollback、代次、当前事件、同租户工程较早真实 PUBLISH 证明及快照，且不读取或修改编辑 head。
3. 两个新状态切换均进入 `switchRelease`。静态兼容性失败先拒绝；通过后必须调用 `requireProjectReleaseSafety`。该函数无可注入放行参数，无论评估结果如何均抛出 ProjectReleaseGateUnavailableError；评估异常改为固定 SAFETY_ASSESSMENT_UNAVAILABLE。随后才存在发布事件 INSERT、发布指针 UPDATE CAS 和回读核验。现行路径不得执行这些 DML，不得产生新的成功发布/回滚事件、指针或代次。
4. 通过身份、ACL、请求、幂等、CAS 和静态预检的新发布请求，在固定门禁处映射 503、Cache-Control: no-store，响应仅固定状态码及中文消息。不能把其他身份、越权、校验或冲突响应强制改成 503；内部阻塞代码、字段路径和原始异常不得随固定门禁错误响应泄漏。

### 2.2 幂等回执与只读运行

两个仓储入口在当前身份、ACL 和锁内语义匹配后可返回已存在的同主体同动作同语义回执（`findReplay`），该分支在新状态切换前返回，不再次执行安全门禁或写入。它是读取已经提交的事件，不是放开新发布或回滚；不同语义、代次不符等仍拒绝。保留 ADR-0069 的幂等语义，不禁止合法历史回执。

当前发布读取仍须独立 release:read，并核验已发布指针、事件及不可变快照。PublishedRuntime 只读取已验证发布快照，`tagQuality: UNAVAILABLE`，静态 SVG 使用空 Tag 值；不得从编辑 head、草稿、旧演示 SSE 或网关实验回退为正式实时数据。身份/授权失效、断线、坏响应的实际页面行为待 A8 或对应真实安全专项复验。

## 3. 本机实验隔离与生产缺口

| 评审编号 | 准入维度               | 当前候选证据（源码或注明的前序记录）                                                                                                                                   | 生产启用前必需的独立证据                                                                                                                                                     |
| -------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GA-01    | 机器身份与传输         | 固定合成子进程、私有 stdout；实验事件强制 SIMULATION / machineIdentityAuthenticated=false                                                                              | 真实机器登记、批准的可信传输、证书签发/轮换/吊销、身份撤销和错误身份拒绝；不能使用用户 Cookie、UUID 或自报标记代替                                                           |
| GA-02    | 租户、工程及 Tag 映射  | 固定实验 tenant/project/mappingVersion=1，四类合成 Tag；拒绝不匹配作用域                                                                                               | 服务端持久授权映射、唯一有效采集所有者、原子撤销与映射换代，真实跨租户/跨工程拒绝                                                                                            |
| GA-03    | 顺序、完整性及防重放   | Core 单会话完整首快照/连续批次；接收器旧管道失效、内存已用会话集合及平台序列；Runtime 复核                                                                             | 跨进程/平台重启的可信会话登记与撤销、持久水位或等效防重放、丢批/重复/乱序/并发/崩溃证据，禁止从内存夹具推导跨重启安全                                                        |
| GA-04    | 时间、质量与恢复       | 设备源时间 null；平台 lastSampleAt 和质量转换分离；本机 5 秒过期、15 秒传输静默，心跳不算采样，未知类型 BAD/null                                                       | 真实设备时间和平台可信接收时钟、漂移/倒退/迟到/断线/源失效处置；实时质量不等于身份或生产授权，恢复需受信新采样                                                               |
| GA-05    | 已发布工程与运行资源   | 固定实验工程与用户草稿/发布 Runtime 分离；既有静态预检覆盖全部图元（包括隐藏、非首屏）                                                                                 | 以服务端已验不可变快照摘要、租户/工程、映射版本、运行引擎/资源版本绑定安全证据；映射、身份、策略、版本或资源变化时原子失效，不缓存客户端 passed=true                         |
| GA-06    | 工业只读策略           | ReadonlyGatewayDriver 仅 connect/read/close；合成驱动不连接设备，实验 HTTP 只读                                                                                        | 真实协议驱动和网络/设备账号的最小权限、现场白名单、协议层只读及拒绝写入证据、独立风险审批；设备写入继续不在范围                                                              |
| GA-07    | 网络和应用隔离         | 独立 NestJS 入口仅非生产显式参数与回环 4181；模块不导入正式业务模块；React/Vue 4182/4183 固定同源开发代理，移除 cookie/authorization/proxy-authorization，禁用 CORS/WS | 真实 NestJS/Vite/生产构建路由及凭据隔离证明，生产默认不开放实验入口。回环 Host/Origin/Fetch Metadata 和开发代理不是机器认证或租户 ACL，不能对公网或真实设备开放              |
| GA-08    | 资源、背压、可用性     | 本地单活动进程、退出确认及有限重启；1 MiB 帧、256 样本、16 SSE、浏览器 64 KiB 事件检查；慢 SSE 客户端断开                                                              | 真实负载及跨租户配额、网络原始字节和事件接收前的容量限制、长期运行、异常资源回收、限流/告警与故障恢复；本机预算并非 SLA，浏览器事件解析限制不限制 EventSource 已缓冲网络字节 |
| GA-09    | 事务与发布审计         | 正式发布/内部回滚共用固定拒绝；既有原生事务、独立 ACL、CAS、事件/指针原子性设计；拒绝路径 Mock 测试定义                                                                | 当前正式 PostgreSQL 隔离实测、撤权/竞态/失败回滚、持久成功事件与指针一致；可信身份/工程/来源、策略审批与失败审计留存脱敏要求，保持不变式                                     |
| GA-10    | 历史与报警可信接入     | 实验 Receiver/Runtime 私有 TagStore，不进入正式历史、报警或正式发布                                                                                                    | 仅经已认证/授权采样进入归档和报警，质量转换/心跳不计新采样，跨租户隔离、重放防护和审计；生产报警确认/控制需独立设计                                                          |
| GA-11    | 运营审批与证据生命周期 | ADR-0002/0074 为 Proposed；ADR-0069 Accepted 仅设计；本地候选及测试不构成审批                                                                                          | 维护者及现场责任人明确批准、审查版本化证据、失效与撤销、运维/应急责任、上线与停止条件；不得新增万能绕过、环境放行开关或未授权写操作                                          |

以上 11 个维度是独立审查项，不是可由前端提交的审批布尔字段，不是新 API/数据库 Schema。当前生产准入 **0 项可据本轮证据宣告完整通过**；部分候选约束已经实现或局部验证，并不代表其余前置条件成立。

## 4. 当前门禁局部实测和回归定位

协作容器 Node 22.16.0 复制正式门禁源码，`git hash-object` 核验与远端 Blob `beae664dac4c68871fb63efcb0203cd59fd71dc3` 完全一致；临时夹具提供静态预检成功/失败/抛错，执行 `node --experimental-strip-types --test gate-probe.test.mjs` 7/7、失败 0、跳过 0、退出码 0。覆盖：静态预检通过仍拒绝、预检失败仍拒绝、评估异常脱敏、缺失上下文/跨工程、未知绑定及隐藏非首屏规则、破损目录及抛错 getter、伪造放行字段。核验固定错误类型/消息、冻结阻塞、必要阻塞代码、敏感文案不进入阻塞及静态工程不被修改。该临时探针未提交仓库；预检为替身，不是真实 Core 编译/Vitest/NestJS/PostgreSQL。未运行或改变任何业务数据库。

已有正式回归定义：

| 文件                                                                                                                | 需复验的关键断言                                                                                        |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `apps/server/src/projects/project-release-safety-gate.spec.ts`                                                      | 合法模拟、无绑定静态工程、隐藏绑定/规则、未知类型、跨工程、评估异常脱敏均拒绝                           |
| `apps/server/src/projects/prisma8-runtime-project-release-store.spec.ts`                                            | 新发布和符合首发证明的内部回滚均拒绝且 writes 为空；身份/ACL/CAS/完整性失败；合法历史幂等回执零写入     |
| `apps/server/test/projects-api.e2e-spec.ts`                                                                         | 无独立发布 ACL 不进入仓储；Cookie CSRF；固定 503 和 no-store、无内部阻塞细节；此 HTTP 测试使用仓储 Mock |
| `apps/server/test/app.e2e-spec.ts`、`apps/server/test/oidc-module-bootstrap.e2e-spec.ts`                            | 默认根模块隔离、设备写入 404、正式 OIDC 根模块及原生仓储装配                                            |
| `packages/core/test/gateway-acquisition.test.ts`、`packages/runtime/test/gateway-lab-runtime.cases.mjs`             | 采集契约/会话及浏览器实验数据源负向场景                                                                 |
| `apps/server/src/gateway-lab/local-gateway-lab.module.spec.ts`、`apps/server/test/gateway-lab-supervisor.cases.mjs` | 隔离 NestJS provider 生命周期、真实子进程/回环 SSE 和故障夹具                                           |

本轮不重复新建等价的仓库测试、不修改正式代码。默认及 OIDC 业务根模块对新增 /gateway-lab 路径的真实 HTTP 隔离、未注册回滚路由及实际 Vite 非实验模式拒绝尚需专项确认；不能把旧 /api/dev/demo 路由用例误报为已覆盖新路径。

## 5. A8 集中验收入口（部分实测，尚未完成）

按最终候选 HEAD 固定证据，使用仓库要求的 Node 24.18.0、实际锁定 pnpm/Vite+ 与冻结锁文件安装。无数据库重置/迁移/授权/现场连接；已有环境不满足时停止对应真实专项，记录阻塞，不自行创建或修改业务资源。

| 门禁  | 验收方式                                                                                                                                                                                           | 当前                                                                               |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| A8-01 | deps/config/env/messages、Vite+ 格式/Lint/类型、Core/服务端/Web 构建、完整 ready，保留真实退出码 | 通过：`8d0d6969` 完整 ready 退出码 0；最新 `b612c47b` 的 vp check、E2E、docs 增量复验通过，未重跑完整 ready |
| A8-02 | ready 中的 test:unit 与 test:gateway（预期 67 个原生定义，区分平台跳过）、test:e2e:server；核对第 4 节安全负向用例 | 通过：单测 999/999、网关 65 通过/2 个 Windows 平台跳过/0 失败；最新 HEAD 服务端 E2E 7 文件 73/73 |
| A8-03 | 独立 NestJS lab:gateway:sse 实际启动、固定 Host/回环/GET/请求体/未知路径、后台 freshness、正常停止与子进程退出确认；默认及 OIDC 根不暴露实验接口，未注册回滚路由；生产实验入口拒绝 | 部分通过：默认/OIDC 根模块的三条实验路由 404 E2E 已通过；独立服务曾实际可用，进程最终退出码未留档 |
| A8-04 | 分别启动 lab:gateway:react / lab:gateway:vue，执行 test:gateway:browser，真实逐端 TCP 静默、STALE/GOOD、采样时间不被心跳或降级刷新、卸载连接回收；人工检查两端 SVG/四类 Tag/模拟警示与默认模式隔离 | 自动浏览器专项通过：React/Vue 真实 SSE/TCP 故障、STALE、采样时间保护、快照恢复及卸载释放；人工视觉检查未单独留档 |
| A8-05 | Windows Ctrl+C 实际退出、适用的原生真实子进程故障；POSIX SIGSTOP/SIGCONT 若 Windows 跳过则保留已有 Linux 证据并单列结果，不伪装为全平台无跳过 | 部分通过：4181/4182/4183 均无 LISTEN 记录；Ctrl+C/网关子进程最终退出码未留档 |
| A8-06 | 既有适用真实 PostgreSQL、OIDC/HTTPS、跨租户追加拒绝、发布只读及 Docker HTTPS 真实 TCP 故障专项按已确认隔离环境与独立授权执行；不因模拟网关通过而省略，也不重新启动或初始化未获授权的数据库 | 未执行：真实 PostgreSQL、IdP/OIDC HTTPS、跨租户追加与工业现场专项；保留为独立生产安全门禁 |
| A8-07 | 固定拒绝、现有正式发布 Runtime UNAVAILABLE、无业务写入/设备直连、无锁文件或部署变化复核；文档/证据与最终 HEAD 一致 | 部分通过：main 比较 15 ahead/0 behind，11 个关键正式路径未进入 PR 变更，固定拒绝保持；本次文档更新后的 docs:check 待复验 |

实际浏览器测试不属于 ready。A8 结束前必须明确区分实际通过、失败、跳过、历史证据与阻塞；若只完成本机模拟闭环，则仅验收该子范围，所有生产准入项仍保持拒绝。没有维护者明确合并授权前，PR #263 保持 Draft。

### 2026-12-02 · A8 第一轮实际证据

基线 23747e9f2c6743d133edfc7348c01a71b248029e。实际 Node 22.16.0 对哈希一致的原 A6b Node 测试及真实 Core 源码子集执行 9/9、退出 0、无跳过；局部 TypeScript 5.8.3 严格检查退出 0。A6a 相关 19 个路径 Blob 未变化，前序 58/58 不计为本轮完整重跑。隔离 Chromium 144.0.7559.96 首次导航遭 ERR_BLOCKED_BY_ADMINISTRATOR，退出 1，未建立浏览器 SSE；正式双端浏览器未运行，不绕过管理策略。GitHub 直接克隆 DNS 失败，无固定 pnpm/Vite+、完整依赖或当前 HEAD CI 记录。正式工具链、真实 NestJS、Windows、双端联调及适用真实安全专项待实测。A8 未通过完整验收，固定拒绝不放宽。见 [VALIDATION](VALIDATION.md)。

### 2026-12-02 · A8 Windows 实际证据（基线 8d0d6969）

维护者完整 `ready` 退出码 0：619 个格式文件、452 个零警告错误受检文件、999/999 单测、67 个网关原生用例（65 通过、2 个 Windows 平台跳过、0 失败）、71/71 服务端 E2E、102 份 Markdown；React/Vue/Server 构建通过。React 主 chunk 591.62 kB 仅触发非致命分包建议。独立浏览器专项退出码 0，React/Vue 均完成真实 SSE、TCP 静默、采样时间保护、快照恢复和卸载。两个跳过分别为 Windows 不支持的 POSIX SIGTERM 进程信号专项，以及使用 SIGSTOP 暂停子进程的 freshness 专项；不得改写成 67/67 无跳过。Prisma 代码生成报告 databaseAccessed=false。

默认 AppModule 与 OIDC 根模块不应挂载网关实验路径的两项负向 E2E 已新增，尚待复验。独立 NestJS 实验服务在浏览器专项期间提供了正确的固定 SIMULATION 快照及 SSE，但当前没有独立启动日志、Ctrl+C 退出码及端口释放证据。真实 PostgreSQL、IdP/HTTPS 及工业现场专项未执行；生产准入 11 项仍不因本地模拟验收放宽。详见 [VALIDATION](VALIDATION.md)。

### 2026-12-02 · V0.4 A8 最新 HEAD 增量复验与端口释放检查（b612c47b）

维护者 Windows 在 `b612c47b3c5b0614169c46e5ac4eb1a35e1ca46b` 执行增量复验：

- `vp check`：619 个文件格式正确，452 个受检文件零警告、零 Lint 错误、零 TypeScript 错误。
- `pnpm run test:e2e:server`：7 个测试文件、73/73 通过。默认 AppModule 与 OIDC 根模块分别验证 GET `/gateway-lab/tags`、HEAD `/gateway-lab/events`、POST `/gateway-lab/tags` 均返回 404。
- `pnpm run docs:check`：102 个 Markdown 文件通过，退出码 0。该结果对应本次文档提交之前的 b612c47b；文档再次更新后须重跑。
- `Get-NetTCPConnection -State Listen -LocalPort 4181, 4182, 4183` 无输出，确认检查时三个实验端口均无监听。终端 Ctrl+C/网关子进程最终退出码未单独留档，因此只确认端口释放，不推断完整进程树退出。

完整 `pnpm run ready`、单测 999/999、网关原生 65 通过/2 个 Windows 平台跳过/0 失败及 React/Vue/Server 构建仍引用 `8d0d6969` 基线；未在 b612c47b 重跑完整 ready。

A8 状态：A8-01 完整 ready 基线及最新增量检查通过；A8-02 最新服务端 E2E 73/73，单测与网关统计保留原基线及两项平台跳过；A8-03 根模块隔离 E2E 通过但进程退出码未留档；A8-04 React/Vue 自动浏览器专项通过，人工视觉检查未单独记录；A8-05 端口释放通过但进程退出码未留档；A8-06 真实 PostgreSQL、IdP/OIDC HTTPS 和工业现场专项未执行；A8-07 main 与候选分支比较为 15 ahead/0 behind，11 个关键正式路径未进入 PR 变更，固定发布/回滚拒绝保持。本次文档提交后的 docs:check 待复验。

本机模拟闭环不构成真实设备认证、生产发布或现场安全准入。PR #263 保持 Draft、指派 `adui-dev`；不合并、不发布、不连接真实设备、不执行数据库迁移或业务写入。
