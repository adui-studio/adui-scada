# B4 集中验收清单

> 2026-11-28，PR #262 Draft。此文是集中验收候选清单，不是实际授权或验收通过证明。当前协作环境未运行完整 Vite+、原生仓储 Vitest、全部 Docker 脚本及真实 PostgreSQL/Docker。持久化和服务切换必须独立批准，不能因阅读本清单自动执行。C/D/E/F 不提前放行。

> 2026-11-30 最新研发安排：维护者要求停止灾备诊断的连续小步扩展，优先交付 Prisma 8 低权限业务连接、NestJS、Keycloak 和双端业务闭环。实测 TOAST/TOAST 索引源 66、目标 65，其他四类对象图一致，三历史摘要一致。严格恢复权限目录仍未通过，原失败证据、入口和门禁保留；物理从属目录差异归入后续生产灾备专项，不再阻塞不执行数据库修改的 MVP 代码开发。以下历史实机步骤不表示每次代码变更均需重复执行。真实 LOGIN、业务写入、权限核验、生产准入、服务切换仍须按实际目标和独立授权执行，不能跳过。

## 一、集中代码质量门禁

先核对远端 PR 分支及 HEAD，使用仓库锁定的 Node/pnpm 和本机隔离 Docker 环境，保证工作区干净。不跳过任何失败；不得用局部 Node 测试替代 `pnpm run ready`。通过完整 `pnpm run ready`（包含 Vite+、中文、文档、类型、单测、Docker/Prisma 专项及现有工程验收链）后，单独执行 `git diff --check`。任何格式、类型、测试、依赖或契约错误均先修复再进行后续阶段。

## 二、B3.3 实际隔离及 B4 双库原始计划

1. 只读运行 `pnpm run docker:db:status`、`pnpm run docker:db:role:isolation:status`，检查固定 PG 19.0 集群、契约、中文注释以及 `catalogIsolationPersisted=true`，保留实际 B3 计划指纹 I。B3 未实际隔离时停止，按原 B3.3 流程另行批准回滚及持久化，不跳过。
2. 正常既有本机 Keycloak 与 OIDC Discovery/JWKS 可用时运行 `pnpm run docker:db:role:b4:plan`，保存实际计划指纹 S、确认 isolationFingerprint=I，预期 3 专用角色、93 条固定目录语句（E-182 修复后的版本 3，详见第十七节）。
3. 运行 `pnpm run docker:db:role:keycloak:plan`，保存 `keycloak.ownershipPreview.planFingerprint` 为 K。维护者独立核对完整本机实际对象身份、依赖、ACL、实际镜像版本及 101 张目标表；聚合报告与计数不能代替审阅。两库计划、系统标识、部署端口和 B3 指纹必须来自同一固定环境。

## 三、两库回滚演练

以下 S、K、I、SC、KC 是上一步实际报告的 64 位小写十六进制指纹，不是字面参数。演练须由维护者分别确认、禁止并发管理员权限维护。

- SCADA：`pnpm run docker:db:role:b4:rehearse --confirm-rehearse-scada-b4 --confirm-rollback-business-fixtures --plan-fingerprint=S`。仅允许返回 SCADA_B4_ROLLBACK_REHEARSED、93 条目录语句、36 正向、15 精确权限拒绝、夹具回滚、原始独立基线匹配、rolledBack=true、committed=false、admissionPassed=false；记录 catalogFingerprint 为 SC。若真实过期 OIDC 记录存在，探针应停止而不是清除旧记录。
- Keycloak：维护者另行确认并手动进入停止窗口，不自动停止、启动或重启服务。无其他目标库会话、实际对象身份已审阅才执行 `pnpm run docker:db:role:keycloak:rehearse --confirm-rehearse-keycloak-ownership --reviewed-keycloak-objects --confirm-keycloak-maintenance --plan-fingerprint=K`。仅允许返回 KEYCLOAK_OWNERSHIP_ROLLBACK_REHEARSED、101 条变更、投影匹配、独立原基线、rolledBack=true、committed=false、admissionPassed=false；保存 projectionFingerprint 为 KC。
- 任何真实目录、锁、SQLSTATE、回滚、连接关闭或宿主核验异常停止。保留现场，不自动修复权限或重新执行。

## 四、独立批准后才允许持久化

两条 apply 入口属于代码候选，目前未实机验证，也未获实际执行授权。必须先完成一至三节、确认所有真实证据，维护者明确批准对应的每一次实际目录事务；不能将两次提交合并成一个跨库原子事务。

1. SCADA 安装需要既有正式 OIDC 探针可用。恢复既有服务须另外获得批准。原始 B3 及双库计划仍匹配，才可执行 `pnpm run docker:db:role:b4:apply --confirm-apply-scada-b4 --confirm-rehearsal-verified --confirm-rollback-business-fixtures --plan-fingerprint=S --catalog-fingerprint=SC --keycloak-plan-fingerprint=K`。期望 SCADA_B4_PERSISTED_STATE_VERIFIED、committed=true、ownerRolesPersisted=true、businessDataWritten=false、admissionPassed=false、serviceSwitched=false。独立核验：`pnpm run docker:db:role:b4:status --phase=scada-installed --isolation-fingerprint=I --scada-catalog-fingerprint=SC --keycloak-plan-fingerprint=K`。必须保持原 B3 指纹、三个所有者无数据库连接/临时/创建权限、SCADA 目录匹配及 Keycloak 原始基线。
2. Keycloak 所有权持久化需要重新进入独立维护窗口并确认实际镜像、对象身份及无并发连接，另行批准；`pnpm run docker:db:role:keycloak:apply --confirm-apply-keycloak-ownership --confirm-rehearsal-verified --reviewed-keycloak-objects --confirm-keycloak-maintenance --isolation-fingerprint=I --scada-catalog-fingerprint=SC --keycloak-plan-fingerprint=K --projection-fingerprint=KC`。期望 KEYCLOAK_OWNERSHIP_PERSISTED_STATE_VERIFIED、committed=true、ownershipPersisted=true、businessDataWritten=false、runtimeLoginAllowed=false、admissionPassed=false。
3. 保持 Keycloak 停止；`pnpm run docker:db:role:b4:status --phase=dual-installed --isolation-fingerprint=I --scada-catalog-fingerprint=SC --keycloak-plan-fingerprint=K --projection-fingerprint=KC`。独立双库只读目录必须匹配、隔离指纹不变、101 个共享表所有权依赖精确，Keycloak 投影指纹匹配。不同数据库事务快照不是原子快照，必须维持维护窗口并禁止并发管理员操作。双库状态成功仍不允许 LOGIN 或服务切换。
4. 任一 COMMIT 结果未知、提交标签已收到但独立复核失败、关闭失败均停止；先用相应的明确阶段只读入口核查实际状态，不重试、不自动逆向转移或删除角色。未安装、半安装及不符合两个明确阶段的目录必须拒绝，保留现场交由维护者独立评审恢复方案。

## 五、双连接锁与行级权限证据

新增独立双连接探针以维护者实际审阅过、已存在的本机隔离测试工程为夹具。固定文件 `.local/docker/b4-lock-fixture.json` 只含 tenantId、projectId、subjectId、otherSubjectId 四个标识，不放凭据，不提交 Git；两个主体不同且活动，第一主体恰有三项初始权限 project:read、version:read、version:append，第二主体在同一工程无授权。当前不能假定实际夹具存在，若没有须独立批准准备隔离测试数据；本入口不创建、提交、删除业务数据，不自动选择生产行。

在双库安装状态已确认、维护窗口继续保持且已审阅该夹具时，运行 `pnpm run docker:db:role:b4:lock-probe --confirm-reviewed-existing-fixture --isolation-fingerprint=I --scada-catalog-fingerprint=SC --keycloak-plan-fingerprint=K --projection-fingerprint=KC`。要求两个独立连接，同一集群，先取得无冲突排他锁，回滚后运行角色调用身份及授权共享锁例程，第二管理连接 FOR UPDATE NOWAIT 得到两次精确 SQLSTATE 55P03，共享锁事务回滚后排他锁重新成功，其他主体的授权结果为空；两连接回滚并关闭，完整双库目录前后一致。只验证身份与授权行锁冲突及释放，不等于实际撤权、会话撤销、发布事件、OIDC 消费和 CAS 的全部并发证明。

B4 完整行级验收还需在真实隔离环境对原生仓储的可信主体绑定、跨租户访问、禁用/撤权并发、会话及 OIDC 单次消费、CAS/失败原子回滚、不可变历史及发布门禁执行正反向验证。列 ACL 与有参数的锁例程不是数据库 RLS，不能声明 runtime 角色无法直接读取所有其他租户的已授权列。当前 `rowLockConcurrencyVerified`、`rowAuthorizationVerified` 保持 false；不能把双连接两项冲突或模拟测试标记为完整权限验收。

## 六、Keycloak Schema 演进策略

独立双库状态报告生成绑定实际已停止容器本地 image ID 和五个目录指纹的 KEYCLOAK_SCHEMA_POLICY_REVIEW_ONLY 候选。正式正常启动候选使用 validate、initialize-empty=false、auto-create-missing-indexes=false；独立迁移窗口候选使用 manual 及后两项 false，先核对备份恢复、实际固定镜像版本、官方 SQL 输出及对象变更，再按独立授权执行迁移、重新生成所有权指纹并复验。依据 [Keycloak 数据库配置](https://www.keycloak.org/server/db)、[全部 Provider 配置](https://www.keycloak.org/server/all-provider-config) 与 [升级指南](https://www.keycloak.org/docs/latest/upgrading/)。当前 Compose 仍为 latest 和旧共享管理身份，不在本轮改写、拉取或启动；真实镜像版本兼容性和启动 validate 尚未验证。表所有权天然保留自身 ALTER/DROP 能力，不宣称只有 DML 权限。后续正常部署须固定可审阅的镜像 digest、独立角色凭据及 validate 配置，并在隔离环境实际验证运行角色的 Schema 状态；不赋予 public CREATE，不自动恢复旧管理角色运行方式。schemaEvolutionVerified=false、runtimeLoginAllowed=false。

## 七、完整验收关闭条件

全质量链真实通过，B3.3 真实隔离，B4 两库回滚和逐次批准持久化、独立状态核验、真实对象身份评审、真实并发/应用层行级权限及 Keycloak Schema 兼容性证据齐全，全部失败和未知状态已排除，才能由维护者明确确认 B4 完成。当前不满足全部关闭条件。不得以本清单、候选代码、局部测试或目录匹配宣称 B4 完成，不得提前进入 C/D/E/F、合并 PR 或启用发布/运行准入。

## 八、首轮 Windows 失败记录与重新进入条件（2026-11-28）

首轮 HEAD fc658f8336de1def3169746e151c8139a1c7d7e8 的 ready 在两条 Keycloak 中文异常检查处退出 1，已按 E-174 调整为等价模板字符串；完整质量链必须重新执行。Docker 七服务、数据库严格契约及只读 OIDC 通过，但 B3.3 实际报告 catalogIsolationPersisted=false、publicConnectRetained=true；不能继续 B4。重新验证每个阶段时在一个 PowerShell 脚本块中执行，显式检查原生命令退出码和报告字段，失败后整个脚本块停止，不执行末尾成功提示；禁止使用失败后遗留或空的指纹。先通过完整 ready，再只读生成当前 B3.3 计划，按原 [Docker 原生角色初始化方案](docker-native-role-bootstrap-plan.md) 的消费者审阅、独立回滚演练和另行明确持久化审批完成 B3.3 后，才重新生成 B4 双库计划。不得修改安全门禁或使用历史指纹跳过隔离；不自动持久化、不切换服务。

## 九、Windows 完整质量门禁已通过，B3.3 只读计划已复验（2026-11-28）

维护者实测 df3737688f49c6ad9102b6d6c13df29dc7eb6c61：完整 ready 成功、Docker 222/222、单测 969/969、HTTP E2E 71/71、Vite+ 564 格式/402 受检零警告错误、Markdown 100 份及 React/Vue/NestJS 构建通过，git diff --check 通过且工作区干净。React 构建存在非阻塞分块大小提示（591.62 kB）。E-178 已复验关闭。

真实 B3.3 只读状态与计划的指纹一致，五库、19 角色、25 项原 ACL、8 项待移除 PUBLIC ACL、17 项预计保留 ACL、95 项有效权限和 5 条固定 REVOKE；尚未实际隔离。下一步按原隔离方案实际审阅三组消费者（含现有连接、维护/备份/监控工具、模板及未连接任务），维护窗口内禁止并发权限维护，重新确认当前计划指纹与已审阅证据一致，再独立批准回滚演练。演练只允许 DOCKER_DB_ROLE_ISOLATION_REHEARSED、catalogIsolationVerified=true、catalogIsolationPersisted=false、catalogStatementsExecuted=true、publicConnectRetained=true、rolledBack=true、committed=false、databaseWritten=false、businessDataWritten=false、serviceSwitched=false、admissionPassed=false、postVerificationPassed=true；再独立读取原状态和既有 Docker/OIDC 回归。消费者确认参数不是自动认证。实际持久化须另行明确批准，不因质量门禁通过而提前执行。不进入 B4 持久化或 C/D/E/F，不合并 PR。本记录只更新文档，新的文档检查仍待运行。

## 十、B3.3 真实回滚演练已通过，待独立持久化（2026-11-28）

维护者在 5eac0a25bdf15443a1f058a955b3bc2174ee5e0d 通过文档检查（100 份）及 Git 差异检查。三组消费者审阅声明已确认（REHEARSE），真实固定五库计划及回滚演练指纹为 `0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37`；演练实际执行目录语句、验证隔离、确认回滚且 postVerificationPassed=true，独立只读状态确认原 PUBLIC CONNECT 保留、无持久化，回滚后严格结构契约、OIDC 只读检查及七服务状态通过。未执行真实持久化、业务写入、LOGIN 或服务切换。

下一步仅在本机固定隔离 Docker 环境、工作区干净、三组消费者和无并发权限维护再次确认、原始状态及新生成计划指纹与该次实机证据完全相符、维护者独立明确批准持久化时，使用原有入口：

```powershell
pnpm run docker:db:role:isolation:execute --confirm-apply-isolation --confirm-rehearsal-verified --reviewed-business-consumers --reviewed-maintenance-consumers --reviewed-template-consumers --plan-fingerprint=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37
```

预期退出 0 且 DOCKER_DB_ROLE_ISOLATION_APPLIED，原指纹不变，catalogStatementsExecuted=true、catalogIsolationVerified=true、catalogIsolationPersisted=true、publicConnectRetained=false、committed=true、rolledBack=false、databaseWritten=true、businessDataWritten=false、serviceSwitched=false、admissionPassed=false、isolationPassed=false、postVerificationPassed=true。单独执行 `pnpm run docker:db:role:isolation:status`，要求 DOCKER_DB_ROLE_ISOLATION_STATUS_READY、同指纹、catalogIsolationVerified=true、catalogIsolationPersisted=true、publicConnectRetained=false、catalogStatementsExecuted=false、databaseWritten=false、committed=false、rolledBack=true（只读核验事务本身回滚，不代表撤销已提交 ACL），再复验数据库严格契约、OIDC 只读与 Docker 服务。提交结果未知或后置/关闭失败时停止，不重试、不恢复 ACL、不继续 B4，先独立核查状态。只有以上均通过才依第二节重新生成 B4 双库只读计划；仍不自动执行 B4 安装或所有权变更，不提前放行 C/D/E/F。此追加记录不是持久化授权，新提交文档检查待复验。

## 十一、B3.3 持久化通过，进入双库只读计划（2026-11-28）

维护者在 00c1e65315edb41451f15221a4d94320d5227c9c 实际完成独立 APPLY 审批、正式隔离事务及独立后置核验。原计划指纹 I 为 `0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37`，存储指纹与 PG 19.0 保持一致。DOCKER_DB_ROLE_ISOLATION_APPLIED、catalogStatementsExecuted=true、catalogIsolationVerified=true、catalogIsolationPersisted=true、committed=true、publicConnectRetained=false、postVerificationPassed=true；独立状态确认已持久化，原生结构契约、OIDC 只读、Docker 七服务及文档检查通过。业务数据未写入，服务未切换，admissionPassed=false、isolationPassed=false。不得重复执行 B3.3 apply。

第二节前置条件在本次实机验收已满足。同步最新仅文档提交并复验 docs:check、git diff --check 后，重新只读确认 B3 状态及原指纹，正常运行既有 Keycloak，无并发权限维护，分别执行：

```powershell
pnpm run docker:db:role:b4:plan
pnpm run docker:db:role:keycloak:plan
```

每条命令须显式检查退出码；SCADA 预期 SCADA_B4_REHEARSAL_PLAN_ONLY、isolationFingerprint=I、roleCount=3、statementCount=92、expectedPositiveCount=36、expectedDeniedCount=15、planOnly=true、installationAllowed=false、issuerBindingVerified=false、admissionPassed=false、databaseWritten=false。保存其 planFingerprint 为 S。Keycloak 外层预期 DOCKER_DB_ROLE_OBJECT_REVIEW_READY、planFingerprint=I、catalogIsolationPersisted=true、directoryReviewPassed=true、ownershipTransferAllowed=false、businessAclApproved=false、databaseWritten=false、serviceSwitched=false、admissionPassed=false；内层 keycloak.ownershipPreview 预期 KEYCLOAK_OWNERSHIP_PLAN_READY、planOnly=true、tableCount=101、statementCount=101、objectIdentityReviewed=false、ownershipTransferAllowed=false、runtimeLoginAllowed=false、databaseWritten=false、serviceSwitched=false、admissionPassed=false，保存其 planFingerprint 为 K。实际报告必须核验，不以预期代替实测；两份指纹须为实际 64 位小写十六进制值。再次独立核验 B3 原指纹及已持久化状态，确认双库计划未写入。

本轮只允许生成只读计划和审阅实际目录；不自动停止 Keycloak，不执行 SCADA 或 Keycloak 回滚演练，不提交 B4 ACL，不转移所有权。聚合计划不能证明实际 Keycloak 对象身份，须另行核对完整目标表及依赖、当前镜像和 Schema 策略后分别批准演练。B4 完整验收、C/D/E/F 尚未完成，PR 保持 Draft。本次仅文档更新，新提交文档检查待 Windows 复验。

## 十二、SCADA 真实计划通过，Keycloak 目录诊断阻塞（2026-11-28）

维护者实测 29225762d5b2da872a6d354d1a8ecb58d184aa2e 的文档 100 份、Git 差异、B3.3 已持久化状态、严格结构契约、OIDC 只读及 Docker 七服务通过。SCADA 计划指纹 S 为 `aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0`，3 角色、92 条固定语句、36/15 探针预期、hostBoundaryVerified=true、rolledBack=true、databaseWritten=false。Keycloak 返回对象类型、名称、所有者或 ACL 不一致，未取得 K 指纹，脚本中止且本轮后置独立核验未执行。不得使用旧指纹、模拟目录或只通过 SCADA 计划跳过 Keycloak 阻塞。

先独立确认 B3.3 状态及固定集群，使用同一代码版本的 inventorySql 在 REPEATABLE READ READ ONLY 事务中聚合对象校验失败数，分别统计种类、名称正则、大小写差异、父对象标识、所有者、clean；不输出未知对象名、实际 ACL 内容、业务数据、凭据。若 clean 失败再细分目录属性，若存在不符合命名规则的对象，先核对实际 Keycloak 创建来源及安全标识规则。诊断必须确认回滚与连接结束；错误停止，不自动修改对象或 ACL。不预设失败原因，不改变白名单、权限限制、指纹算法或计划执行边界。根因确认后按实际影响决定最小修复及实测验证，再重新运行完整双库只读计划及后置独立核验。当前不得进入 B4 两库回滚演练、持久化或 C/D/E/F。PR 继续保持 Draft。

## 十三、E-179 真实索引名称误拒绝修复，待重新验收（2026-11-28）

同集群真实目录只读诊断通过固定身份、B3.3 已持久化基线及回滚；六类共 687 项：101 表、252 普通索引、101 行类型、101 数组类型、66 TOAST、66 TOAST 索引。仅普通索引 bad_name=4、ascii_case_only=3，其他聚合断言均为零失败，第四个具体名称未取得。根因为普通索引复用了表 SQL 标识符白名单；仅改普通索引名称为非空、无 NUL、UTF-8 无损且不超过 63 字节的目录证据，原名完整参与指纹和投影，不进入表锁、所有权 SQL 或公开报告。其余五类名称、对象种类、OID、父依赖、所有者、ACL、安全属性、普通表固定数量及所有审批门禁不变。

同步修复提交后，先实际通过 Keycloak 完整定向测试、全 Docker 专项、Vite+、中文文案、文档及 Git 差异检查；协作容器已实测纯计划和投影源码片段局部 4/4（修复前 2/4），非完整测试链。再重新执行第二节及第十一节所述双库只读计划与独立后置核验。SCADA 指纹预期保持 aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0，Keycloak 预期取得真实 K 指纹、101 条表候选及六类对象完整计数；若实际对象或指纹变化，先停止并审阅，不自动接受。真实对象身份及第四个索引名称仍需本机审阅；当前不批准回滚演练、持久化、LOGIN、服务切换或合并。完整真实复验通过后才关闭 E-179。

## 十四、E-179/E-180 已关闭，进入 SCADA 真实回滚演练（2026-11-28）

维护者在 d9f05cb411377eec639e24f467333b88035128f2 完成格式修复后的完整集中复验：28/28、225/225、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份及 Git 差异检查通过。B3.3 前后已持久化基线、原生严格契约、OIDC 只读与 Docker 七服务通过。真实计划 I=`0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37`，S=`aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0`，K=`60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb`。SCADA 3 角色、92 固定目录语句、36/15 探针预期；Keycloak 101 表、101 语句、六类 687 项目录对象，原所有者和依赖目录核验通过。实际 K 已生成，未实际安装任何 B4 权限；人工对象身份审阅仍待完成。

本轮同步仅文档提交并复验 docs:check、git diff --check；重新只读确认 B3.3 及 I/S/K、原存储指纹和 PG 版本，保持既有 Keycloak 运行及 OIDC 探针可用。维护者须确认固定本机隔离环境、无并发管理员权限维护、接受短时锁及合成业务夹具的事务内临时写入和强制回滚，再单独运行第三节 SCADA 演练入口：

```powershell
pnpm run docker:db:role:b4:rehearse --confirm-rehearse-scada-b4 --confirm-rollback-business-fixtures --plan-fingerprint=aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0
```

要求 SCADA_B4_ROLLBACK_REHEARSED、原 S、有效 64 位 catalogFingerprint（SC）、statementsExecuted=92、transactionCatalogMatched=true、independentBaselineMatched=true、rolledBack=true、committed=false、databaseWritten=false、businessDataWritten=false、ownerRolesPersisted=false、installationAllowed=false、issuerBindingVerified=false、definerSafetyVerified=false、rowLockVerified=false、rowAuthorizationVerified=false、businessAclApproved=false、admissionPassed=false、serviceSwitched=false。内层 runtimeProbe 要求 SCADA_B4_RUNTIME_STATEMENTS_MATCHED、positiveCount=36、deniedCount=15、fixturesRolledBack=true、runtimeStatementsVerified=true、rowLockConcurrencyVerified=false、rowAuthorizationVerified=false、businessDataWritten=false、admissionPassed=false。再次独立确认原 I/S/K、结构契约、OIDC 只读与服务状态，记录真实 SC，不使用模拟指纹。存在真实过期 OIDC 记录或锁失败时停止，不清除既有记录、不重试。新提交文档检查待复验，本记录不构成执行授权；Keycloak 对象审阅、停止窗口及演练独立批准，两库 apply、LOGIN、服务切换及合并均未批准。

## 十五、B4.2 真实角色目录阻塞，先独立只读恢复核验（2026-11-28）

维护者在 af5d57732284df753a9e62d6fd81cd67fc51c03b 实测文档 100 份、Git 差异、原 I/S/K、严格原生契约、OIDC 只读及七服务前置通过。实际 REHEARSE 后在安装后组合目录核验首组拒绝，报告专用角色属性及依赖不一致和已收到目录事务回滚标签；外部独立后置未执行、未进入 36/15 探针、未取得 SC 指纹。E-181 保留全部 SQL、期望矩阵、精确比较和审批，只追加固定预期角色及字段诊断，不输出实际目录名和值。局部 5/5 不是完整测试或真实权限通过。

同步诊断补丁后先执行 B3.3 独立状态、两库原始只读计划、严格契约、OIDC 只读和 Docker 状态，要求原 I=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37、S=aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0、K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb 完全一致并保持 catalogIsolationPersisted=true、databaseWritten=false、admissionPassed=false、B4 planOnly=true；SCADA 原计划前置须证明三个专用角色未残留。失败保留现场，禁止删除角色、调整 ACL 或重试。完整权限目录定向（预计 10 项）、Docker（预计 226 项）、Vite+、中文、文档及 Git 差异复验后，维护者另行明确批准一次第十四节固定回滚演练，若失败仅收集新的脱敏角色字段诊断并独立只读复验，不自动重试。所有真实成功证据仍按第十四节验证。根因未确认，SCADA B4.2 未通过；不执行 Keycloak 停止、演练、两库 apply、LOGIN、服务切换或合并。

## 十六、E-181 已关闭，E-182 控制函数 ACL 溯源（2026-11-28）

维护者在 1dcb9234e33234983eb4ccc55b9977c4921beee8 实测权限目录 10/10、Docker 226/226、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份及 Git 差异通过。真实演练失败字段仅为 Keycloak 运行角色和三个专用所有者的 clusterFunctionExecute，收到目录事务回滚标签；finally 独立原 I/S/K、严格契约、OIDC 只读和 Docker 七服务均通过。没有 SC 指纹、没有真实业务探针结果，原 92 条计划不得再执行。

已核实 B2 显式授予 SCADA 运行角色 pg_catalog.pg_control_system() EXECUTE，B4 固定候选未撤销该函数的 PUBLIC EXECUTE，预期矩阵仍要求仅 SCADA 运行角色有有效执行权。先仅在固定 SCADA 库的已核验管理身份、REPEATABLE READ READ ONLY 事务中通过 has_function_privilege 与 aclexplode/COALESCE(acldefault) 确认该函数的真实公共、直接与未知授权类别、所有者和授权选项，明确回滚并退出连接。只输出固定类别及布尔/计数，不输出未知名称、原始 ACL 或凭据。维护者同时审阅本库依赖该函数的监控、备份、维护及其他消费者。若确认 PUBLIC 来源，再独立评估增加唯一固定本库公共执行撤销候选；不手工执行 REVOKE，不放宽有效权限预期，不扩至其他库/函数。新增候选必须更新 92 条预期、重新生成 S（旧 S 禁用）、回归测试、文档和独立演练审批；I/K 仍需核验。本轮仅记录文档，实际 ACL 及修复待确认，E-182 和 B4.2 未关闭。

## 十七、E-182 已确证，计划版本 3 与 93 条目录语句（2026-11-28）

维护者在 daa1eb9bc0b237663fc4523fd7480e481d1f7517 通过文档 100 份、Git 差异和真实固定 SCADA 库只读 ACL 诊断。管理者是函数所有者、显式 OWNER/PUBLIC/SCADA_RUNTIME 各一条 EXECUTE、均由所有者授权且无显式 grant option；PUBLIC/SCADA/Keycloak 有效 EXECUTE 均 true，SCADA 无 grant option，其他显式授权为零、残留专用角色为零；ROLLBACK 成功。根因确认。候选修复仅增加本库固定 REVOKE EXECUTE ON FUNCTION pg_catalog.pg_control_system() FROM PUBLIC RESTRICT；前置精确原三项 ACL、安装后精确两项 ACL 及原有效权限矩阵；保留原业务权限、事务和独立回滚基线，原 B3.3 与 Keycloak 不改。

本节覆盖此前关于 92 条和旧 SCADA S 的执行指令：计划版本 3、93 条语句，旧 S aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0 禁止执行。第十四至十六节旧指纹和数量仅为历史证据。同步修复后，先完成四组完整 Node 定向（前置、权限目录、演练、宿主）、Docker 预期 226 项、Vite+、中文、文档和 Git 差异，重新验证 B3.3 I、Keycloak K 及真实新 S（93 条、3 角色、36/15，未写入）。只有维护者实际审阅 SCADA 库监控/备份/维护及其他依赖该函数的消费者、确认固定隔离环境、无并发权限维护，并独立批准新 S 的回滚演练时，才使用原回滚入口及新真实 S。验收第十四节所有真实条件不变，但 statementsExecuted=93；成功或失败后均独立核对新 S 原始计划（含原三项 ACL）、I/K、严格契约、OIDC 只读及 Docker 状态。不得自动接受旧 S、自动重试、手工撤销 ACL、实际持久化或切换服务。新 SC 仅从真实成功演练取得，E-182 仍待关闭；局部 Node 4/4 非完整专项或实机证据。

## 十八、E-182 关闭及 B4.3 Keycloak 独立回滚演练（2026-11-28）

维护者 Windows 在 273d34b4715a4272b9c842e4917ca2d2966e9683 实际通过四组定向 37/37（8/10/12/7）、Docker 226/226、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份、Git 差异。明确输入 REHEARSE 后返回 SCADA_B4_ROLLBACK_REHEARSED、93 条目录语句、36/15 业务探针、夹具回滚及事务/独立基线匹配，rolledBack=true、committed=false、databaseWritten=false、businessDataWritten=false、ownerRolesPersisted=false、admissionPassed=false、serviceSwitched=false。外部 finally 再次独立确认 I/S/K、原三项控制函数 ACL、零残留所有者、严格契约、OIDC 只读与七服务，工作区干净。E-182 关闭、B4.2 通过，不重复原演练。

实际指纹：I=`0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37`，S=`cbfc3852bc860a6e576c933b5247e028d5b8056d408b42bc426cc038324f3314`，K=`60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb`，SC=`2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360`。KC 尚未取得。旧版本 2 的 S 失效。

B4.3 使用既有入口，不新增 SQL。先在七服务正常状态复核原 I/S/K、严格契约、OIDC，维护者实际检查唯一固定 Keycloak 容器、实际 image ID 和版本，以及固定 Keycloak 库原目录的 101 普通表、252 普通索引、66 TOAST、66 TOAST 索引、101 行类型和 101 数组类型（共 687），核对名称、OID/父关系、原所有者和 clean/ACL 证据，不仅审阅聚合数量；不查询业务数据或提交对象清单。明确维护窗口及备份/恢复安排，禁止其他管理员与连接池并发访问。手动停止同一 Keycloak 容器，不拉取、重建、删除或自动停启。现有宿主要求唯一固定容器、状态 exited、running/paused/restarting=false、restart=no、原镜像标记和实际 image ID；目标库事务内多次验证没有其他会话，全目标表 NOWAIT 排他锁。仅在实际对象审阅及独立批准后运行：

```powershell
node apps/server/prisma8-fresh-install.mjs --role-keycloak-rehearse --confirm-rehearse-keycloak-ownership --reviewed-keycloak-objects --confirm-keycloak-maintenance --plan-fingerprint=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb
```

预期 KEYCLOAK_OWNERSHIP_ROLLBACK_REHEARSED、planFingerprint=K、两个真实 64 位 baselineFingerprint/projectionFingerprint、statementsExecuted=101、transactionCatalogMatched=true、independentBaselineMatched=true、operatorObjectReviewConfirmed=true、operatorMaintenanceConfirmed=true、rolledBack=true、committed=false、databaseWritten=false、ownershipTransferAllowed=false、ownerProjectionVerified=false、schemaEvolutionVerified=false、runtimeLoginAllowed=false、businessAclApproved=false、admissionPassed=false、serviceSwitched=false。记录 projectionFingerprint 为 KC（不预填）。成功或失败均在停机窗口内独立只读核验 I/K、两库原目录及 SCADA 原始控制函数 ACL、严格契约；异常保留现场，不自动重试、回收权限或启动。仅在回滚及独立核验明确成功后，维护者另行确认手动启动原容器，不变更镜像或身份；待服务就绪再复核原 I/S/K、OIDC 只读及七服务。此阶段不执行 apply、LOGIN、正式 Schema 迁移或服务切换；B4.3 待实机验收，不进入 C，不合并。

## 十九、B4.3 实测通过，进入 B4.4a SCADA 独立持久化（2026-11-28）

维护者在 77b32f67a163525dc18b2f826691e7f8b2a4ee29 实测文档 100 份、Git 差异、原生严格契约、OIDC 只读通过。实际 Keycloak 26.8.2、image ID sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3、restart=no；固定只读身份确认及 687 项真实对象审阅完成（逐行核对所有者、clean、OID 和父关系）。独立确认 REHEARSE 后，101 条真实所有权语句、事务投影、独立原基线及回滚通过，未提交、未持久化或切换服务。KC=`877ba8254960856e364edd816281f74ab24c4f6fa3a815d9a52fea4fe8192ab9`，原始 Keycloak 目录指纹=`ad6a85a866cffc738b0b1e1c8d7b467382685a786b5150c2ba43386ff40d8879`。外部停机窗口原 I/K、原 SCADA ACL/零专用角色和严格契约复核通过；恢复同一既有容器后前两次 Discovery 连接失败、第三次完整 OIDC、契约、I/S/K 和七服务通过。未取得启动失败根因的独立证据，不修改安全门禁。第十八节 I/S/SC/K 与本节 KC 合为五个真实指纹，双库回滚阶段关闭，不重复执行。

仅 B4.4a：保持既有 Keycloak 运行且 OIDC 只读可用，确认本机隔离集群、备份恢复安排（日志未证明备份可恢复）、无并发权限维护和业务夹具冲突，重新核对原 I/S/K 与已审阅证据一致。维护者独立明确批准 SCADA 目录持久化，而非再次回滚演练；使用既有固定入口：

```powershell
node apps/server/prisma8-fresh-install.mjs --role-b4-apply --confirm-apply-scada-b4 --confirm-rehearsal-verified --confirm-rollback-business-fixtures --plan-fingerprint=cbfc3852bc860a6e576c933b5247e028d5b8056d408b42bc426cc038324f3314 --catalog-fingerprint=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360 --keycloak-plan-fingerprint=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb
```

预期 SCADA_B4_PERSISTED_STATE_VERIFIED、planFingerprint=S、catalogFingerprint=SC、statementsExecuted=93、runtimeProbe 正向 36/拒绝 15/fixturesRolledBack=true、transactionCatalogMatched=true、independentInstalledStateMatched=true、rolledBack=false、committed=true、databaseWritten=true（仅角色及目录 ACL/例程）、businessDataWritten=false、ownerRolesPersisted=true、runtimeLoginAllowed=false、businessAclApproved=false、admissionPassed=false、serviceSwitched=false。确认后独立执行：

```powershell
node apps/server/prisma8-fresh-install.mjs --role-b4-status --phase=scada-installed --isolation-fingerprint=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37 --scada-catalog-fingerprint=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360 --keycloak-plan-fingerprint=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb
```

预期 B4_SCADA_INSTALLED_STATE_VERIFIED、phase=scada-installed、I/SC/K 精确匹配、keycloakCatalogFingerprint 为本节原始目录指纹、b4OwnerRoleCount=3、b4OwnerDatabasePermissionsDenied=true、catalogIsolationPersisted=true、scadaCatalogMatched=true、keycloakBaselineMatched=true、keycloakOwnerProjectionMatched=false、independentConnectionsClosed=true、databaseWritten=false、businessDataWritten=false、runtimeLoginAllowed=false、admissionPassed=false、serviceSwitched=false。此后严格契约、OIDC 只读、七服务复验。安装后原始 B3.3 与原始计划入口不再是安装态检查依据，不能尝试重新执行旧计划；任何提交结果未知、关闭或独立核验失败不得自动重试/逆向变更，先独立只读核查明确阶段并保留现场。

B4.4b Keycloak 持久化必须在 B4.4a 实测完成后另行独立批准，重新进入固定维护窗口；本阶段不提交 Keycloak 所有权，不开启 LOGIN，不切换服务身份，不进入 C/D/E/F 或合并。此次文档提交不代表真实持久化已完成。

## 二十、B4.4a 已正式持久化，进入 B4.4b Keycloak 所有权持久化（2026-11-28）

维护者在 1fb8b8e042fa927014b75cc8270968f177c6149c 实测文档 100 份、Git 差异、严格契约、OIDC 只读、七服务、原 I/S/K 前置通过，明确输入 APPLY-SCADA；真实 SCADA_B4_PERSISTED_STATE_VERIFIED、93 条、36/15 探针、夹具回滚、事务目录及独立安装态匹配，committed=true、databaseWritten=true、businessDataWritten=false、ownerRolesPersisted=true。内嵌与外部 B4_SCADA_INSTALLED_STATE_VERIFIED 均确认 I/SC/K 及 Keycloak 原始目录 ad6a85a866cffc738b0b1e1c8d7b467382685a786b5150c2ba43386ff40d8879、3 专用所有者数据库权限拒绝、SCADA 目录匹配、原 Keycloak 基线匹配、独立连接关闭，无 LOGIN、准入或服务切换。后置严格契约、OIDC 只读及七服务通过，工作区干净。B4.4a 已关闭，现只用 scada-installed 状态核验，不再执行 SCADA apply 或原始计划/隔离状态作为安装态依据。

B4.4b 先在原服务运行状态以 scada-installed 独立复验 I/SC/K、原 Keycloak 目录及严格契约、OIDC 只读，复核此前已审阅的 101 表/687 对象、实际 Keycloak 26.8.2 及固定 image ID sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3，明确备份/恢复安排和独立维护窗口。维护者手动只停止唯一原 Keycloak 容器，不自动停启、不重建、不变镜像；核对 exited、running/paused/restarting=false、restart=no，无其他数据库客户端、连接池或管理员并发访问目标库。停止后重新核验 scada-installed，再单独批准实际 Keycloak 目录提交（不是回滚）。执行既有固定入口：

```powershell
node apps/server/prisma8-fresh-install.mjs --role-keycloak-apply --confirm-apply-keycloak-ownership --confirm-rehearsal-verified --reviewed-keycloak-objects --confirm-keycloak-maintenance --isolation-fingerprint=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37 --scada-catalog-fingerprint=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360 --keycloak-plan-fingerprint=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb --projection-fingerprint=877ba8254960856e364edd816281f74ab24c4f6fa3a815d9a52fea4fe8192ab9
```

预期 KEYCLOAK_OWNERSHIP_PERSISTED_STATE_VERIFIED、planFingerprint=K、baselineFingerprint=ad6a85a866cffc738b0b1e1c8d7b467382685a786b5150c2ba43386ff40d8879、projectionFingerprint=KC、statementsExecuted=101、transactionCatalogMatched=true、independentInstalledStateMatched=true、operatorObjectReviewConfirmed=true、operatorMaintenanceConfirmed=true、rolledBack=false、committed=true、databaseWritten=true（仅所有权目录）、businessDataWritten=false、ownershipPersisted=true、runtimeLoginAllowed=false、schemaEvolutionVerified=false、businessAclApproved=false、admissionPassed=false、serviceSwitched=false。保持维护窗口及 Keycloak 停止，独立执行：

```powershell
node apps/server/prisma8-fresh-install.mjs --role-b4-status --phase=dual-installed --isolation-fingerprint=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37 --scada-catalog-fingerprint=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360 --keycloak-plan-fingerprint=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb --projection-fingerprint=877ba8254960856e364edd816281f74ab24c4f6fa3a815d9a52fea4fe8192ab9
```

预期 B4_DUAL_INSTALLED_STATE_VERIFIED、phase=dual-installed、I/SC/K/KC 精确匹配、b4OwnerRoleCount=3、b4OwnerDatabasePermissionsDenied=true、catalogIsolationPersisted=true、scadaCatalogMatched=true、keycloakOwnerProjectionMatched=true、keycloakBaselineMatched=false、keycloakMaintenanceVerified=true、crossDatabaseAtomicSnapshotVerified=false、independentConnectionsClosed=true、databaseWritten=false、businessDataWritten=false、runtimeLoginAllowed=false、schemaEvolutionVerified=false、rowLockConcurrencyVerified=false、rowAuthorizationVerified=false、admissionPassed=false、serviceSwitched=false。取得实际 dualCatalogFingerprint 及内嵌 KEYCLOAK_SCHEMA_POLICY_REVIEW_ONLY 的 planFingerprint；必须绑定原实际 image ID、正常 validate 候选和维护 manual 候选及两者 initialize-empty=false、auto-create-missing-indexes=false。候选明确禁止自动迁移及 Schema CREATE、保留表所有者 ALTER/DROP 能力，要求独立备份恢复审阅、固定部署镜像及隔离启动验证。不得将候选等同实际 Schema 验证，不声称跨库原子快照。

成功后在停机窗口只读严格契约、固定容器状态及独立目录再次核对；本阶段不执行 OIDC 连通探针作为停机态通过条件，不直接启动旧管理身份 Keycloak。B4.5 真实并发及行级权限和 Schema 演进实际验证仍待完成。任何执行失败、提交未知、独立核验失败或容器身份变化必须保留现场，禁止自动重试 apply、逆向转移所有权、删除角色或恢复旧服务。此文档提交不等于 B4.4b 通过；不开放 LOGIN、服务切换、C/D/E/F 或合并。

## 二十一、B4.4b 实测通过，进入 B4.5 双连接锁验收（2026-11-28）

维护者在 16aa8d548064100ae1fce6e771305406f6ab01c6 完成文档 100 份、Git 差异、严格契约、停机前 OIDC 只读、scada-installed、原容器及 Keycloak 26.8.2/image ID sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3 核验。手动停止原容器、独立明确输入 APPLY-KEYCLOAK，真实 KEYCLOAK_OWNERSHIP_PERSISTED_STATE_VERIFIED、101 条、事务目录及独立安装态匹配、committed=true、databaseWritten=true、businessDataWritten=false、ownershipPersisted=true。内嵌和外部 B4_DUAL_INSTALLED_STATE_VERIFIED 均通过 I/SC/K/KC、三专用所有者数据库权限拒绝、两库目录、维护停机与独立连接关闭。DC=`5327e4a3e6c1abefad8824048c6b5e20af29a866dde348d50085091500524862`，Schema 策略候选 KP=`f4b7ac5a5aac70c21ca38107a1fad8124d11d95992d7a55a5d4309e3aee4097b`，绑定原镜像及 validate/manual 参数。严格契约及原容器停止状态、干净工作区通过。B4.4 两库分别持久化关闭，禁止重复 apply；crossDatabaseAtomicSnapshotVerified、runtimeLoginAllowed、schemaEvolutionVerified、rowLockConcurrencyVerified、rowAuthorizationVerified、admissionPassed、serviceSwitched 均仍 false。

B4.5 先在维护停机窗口以 dual-installed 独立只读确认 I/SC/K/KC/DC/KP、严格契约、原容器身份。只读统计已有 SCADA 工程、活动身份、授权及满足三项精确授权与另一活动无授权主体条件的候选数量，不输出标识、不自动选择或创建业务行。固定 .local/docker/b4-lock-fixture.json 必须是维护者实际审阅的现有隔离测试工程，只含 tenantId、projectId、subjectId、otherSubjectId 四个标识，两个不同活动主体，第一主体恰有 project:read/version:read/version:append，另一主体对该工程无授权；Git 忽略、无链接、无凭据、不提交。若不存在或无法确认，不运行探针，另行批准隔离测试数据准备，不将聚合计数当作对象审阅。

实际审阅并单独批准短时锁探针后执行既有入口：

```powershell
node apps/server/prisma8-fresh-install.mjs --role-b4-lock-probe --confirm-reviewed-existing-fixture --isolation-fingerprint=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37 --scada-catalog-fingerprint=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360 --keycloak-plan-fingerprint=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb --projection-fingerprint=877ba8254960856e364edd816281f74ab24c4f6fa3a815d9a52fea4fe8192ab9
```

预期 B4_IDENTITY_GRANT_LOCK_CONCURRENCY_VERIFIED、sharedLockConflictCount=2、lockReleaseVerified=true、authorizedGrantRowsMatched=true、otherSubjectGrantRowsEmpty=true、identityGrantLockConcurrencyVerified=true、rowLockConcurrencyVerified=false、rowAuthorizationVerified=false、businessDataWritten=false、databaseWritten=false、admissionPassed=false、serviceSwitched=false。实际两个独立会话先验证无冲突排他锁，再验证运行角色共享锁及管理连接两次精确 SQLSTATE 55P03，回滚共享锁后重新取得排他锁；全部事务回滚及连接关闭、内部双库证据一致。成功或失败后均外部只读复验 dual-installed、DC/KP、严格契约及固定维护窗口，不自动重试。仅此两项行锁冲突不构成全部行锁/应用层行级授权或 RLS 证明。仍需真实原生仓储主体绑定、跨租户、禁用撤权并发、会话/OIDC 单次消费、CAS/失败原子回滚、不可变历史、发布门禁和 Keycloak Schema 实际启动兼容性；不得开启 LOGIN、恢复旧管理身份 Keycloak、服务切换、业务准入或合并。本提交只更新文档，B4.5 尚未实机执行。

## 二十二、B4.5 前置实测通过，专用空库合成夹具生命周期设计（2026-11-28）

维护者在 7a0c1454b0aa6a30fc8893aebfa32e43cf505fc7 实测文档 100 份、Git 差异、dual-installed 前后两次独立复验及 I/SC/K/KC/DC/KP、固定维护窗口、严格契约和现有并发锁模拟专项 3/3 均通过。REPEATABLE READ READ ONLY 固定 SCADA 库身份核验为 1，工程/身份/活动身份/授权/合格授权组均为 0，ROLLBACK 成功；固定本机夹具文件不存在。按第二十一节门禁停止，未创建或清理任何业务行、未执行真实双连接锁探针。前置通过，B4.5a 尚未完成；不是权限故障，也不重复任何 apply。

### 专用夹具候选约束（尚未实现）

真实两个独立连接无法读取另一未提交事务内的新行，因此需要单独批准临时合成业务行的提交及后续精确清理；不能把已有回滚探针的合成快照直接持久化。候选须复用现有固定 Docker、严格契约、双库状态读取器和维护窗口校验；读取全部原生业务表的空基线，不能仅凭本次三个业务表的计数推断其他表为空。以随机专用租户标识隔离两个不同活动主体与一个测试工程，不绑定真实 OIDC 身份、不创建会话，不读取或选择已有业务工程。使用共享 Core 的真实快照创建及读取校验，复用已安装的 scada_create_project 例程（仅在管理连接事务内 SET LOCAL ROLE 切换为现有 NOLOGIN 运行角色），不新增生产 ACL 或绕过正式发布安全门禁。需要先验证全部有关表的外键、CHECK 及精确列契约，事务内固定参数化语句、锁超时、语句超时及无其他业务/权限维护；加锁后重新核对空基线，不能用旧报告代替。创建前先保存仅本机的随机标识和独立清理证据，任何文件不覆盖已有夹具、不含凭据且不得提交 Git。

| 业务表                      |                                           唯一允许的夹具增量 |
| --------------------------- | -----------------------------------------------------------: |
| scada_identities            |                                                  2（active） |
| scada_projects              |                                                            1 |
| scada_project_versions      |                                          1（首版及真实摘要） |
| scada_project_grants        | 3（授权主体恰有 project:read、version:read、version:append） |
| scada_project_audit         |                                          1（version:append） |
| scada_project_release_state |                                    1（未发布，generation=0） |
| 其余业务表                  |                                                            0 |

创建与清理须各有独立明确审批、事务内精确回读、独立连接复核、真实提交/回滚标签及关闭证据；维护窗口内先验证原双库指纹。创建完成后独立核对六张表共 9 行及其余表零增量，实际审阅本机四字段 JSON（tenantId、projectId、subjectId、otherSubjectId）与清理清单，才可单独批准既有锁探针，禁止把准备成功当作锁测试成功。探针后不自动清理；保留证据，校验夹具未变化、无任何外部或额外依赖，独立批准后按引用依赖顺序仅删除本次精确行（发布状态、审计、授权、版本、工程、身份；若存在发布事件、会话、外部身份、历史或其他非预期依赖则停止），核对每条语句的预期影响行数，禁止 TRUNCATE、CASCADE、通用租户删除或删除现有业务记录。事务内再次确认所有业务表回到原空基线，提交后独立复验空基线、DC/KP、严格契约、原容器与连接关闭；最后只在清理成功后按本机审阅流程处置夹具文件。

新增工具必须覆盖错误指纹、非空库、非法或重复主体、文件已存在或被链接/替换、额外授权/依赖、真实快照校验失败、影响行数异常、锁冲突、事务失败、未知 COMMIT、回滚及资源关闭失败等离线正反用例，并纳入适用的 Node Docker 测试门禁；另做真实 Windows 验收。未知提交结果或独立核验失败不得自动重试或逆向删除，先保留标识和现场证据，再独立只读确认。备份恢复可用性仍未获实测证据；在真实写入前须另行核对。整个生命周期的创建/清理确实有临时业务写入，不能报告为始终 databaseWritten=false；仅既有锁探针本身无 DML/COMMIT。当前仅为设计与验收记录，无可执行创建或删除入口，不批准任何真实 DML。B4.5a、B4.5b、Keycloak Schema 实际兼容性及 C/D/E/F 仍未完成，NOLOGIN、原 Keycloak 维护停机、正式发布门禁及 Draft 不变。

### 专用夹具生命周期实现候选（2026-11-28）

前述“尚未实现”作为历史设计记录保留；本批新增脚本及 CLI 候选，不代表已实际创建或清理。根命令 docker:db:role:b4:fixture:preflight/create/cleanup 均固定要求 I、SC、K、KC、DC、KP，依次传入 --isolation-fingerprint、--scada-catalog-fingerprint、--keycloak-plan-fingerprint、--projection-fingerprint、--dual-catalog-fingerprint、--schema-policy-fingerprint。预检独立确认 --confirm-readonly-fixture-preflight，使用只读事务检查全部 12 张表、集群身份、维护状态、短时独占核验锁、无其他本库会话及本机两个证据文件不存在，实际生成并校验内存中的空白首版 Core 快照后 ROLLBACK；不保留候选标识，不写业务行或文件。预期 B4_LOCK_FIXTURE_PREFLIGHT_VERIFIED、businessTableCount=12、businessRowCount=0、coreSnapshotVerified=true、businessTablesEmpty=true、fixturePrepared=false、databaseWritten=false、dualCatalogMatched=true、independentConnectionsClosed=true、runtimeLoginAllowed=false、admissionPassed=false。先完成 Windows 定向测试、Vite+、文档/中文及本入口实测，不执行创建或清理。

创建命令的独立确认参数依次为 --confirm-create-isolated-fixture、--confirm-exclusive-maintenance、--confirm-backup-restore-reviewed；清理将第一项换为 --confirm-cleanup-isolated-fixture，并在六项指纹后附加 --manifest-fingerprint=<创建报告的实际 SHA-256>。这两个命令只在维护者审阅备份恢复、真实独占维护环境并分别批准后运行，不将本次开发批准当成实际 DML 授权。独占维护必须包括其他管理员、客户端和本机证据目录写入者；事务锁与前后检查不构成跨库原子快照或对恶意本机管理员的隔离证明。创建使用 READ COMMITTED READ WRITE，先取固定独占事务核验锁、十二表 SHARE ROW EXCLUSIVE NOWAIT 锁、空基线和会话验证，在首次 DML 前独占创建并同步本机 b4-lock-fixture-manifest.json（绑定集群、六指纹、随机标识、真实 Core 首版快照、审计标识和微秒事务时间），不覆盖任何证据文件。管理会话创建两条合成活动身份，SET LOCAL ROLE 调用现有受限 scada_create_project 例程，RESET ROLE 后逐表核对全库九行及全部字段预期；确认 COMMIT 标签、连接关闭、独立只读九行及双库目录复验后才发布既有并发探针需要的四字段 b4-lock-fixture.json。预计 B4_LOCK_FIXTURE_CREATED_VERIFIED、businessRowCount=9、manifestFingerprint=<实际值>、fixturePrepared=true、businessDataWritten=true、databaseWritten=true；仅表示合成夹具，不是实际并发或行级授权证明。

清理在原锁探针完成且夹具未变时独立批准；核对清单 SHA-256、真实 Core 快照、四字段证据、全部十二表精确行数与联合字段、锁和连接身份，在同一锁内按发布状态、审计、授权、版本、工程、身份顺序删除 1/1/3/1/1/2 行，拒绝任何额外会话、授权、发布、历史或其他业务记录；确认空基线后才提交并独立复验。预计 B4_LOCK_FIXTURE_CLEANUP_VERIFIED、businessRowCount=0、fixturePrepared=false、fixtureFilesRetained=true、businessDataWritten=true、databaseWritten=true。两个本机证据文件在清理后保留供维护者审阅，不自动删除；未知提交、失败回滚、连接关闭、证据发布或后置复验失败时保留现场，尤其只有清单没有四字段文件时禁止通过创建重试或手工拼凑后盲目清理。当前清理契约仅覆盖原九行不变夹具；B4.5b 如果需要修改版本、身份或授权，必须在 B4.5a 夹具清理后另行设计可回收隔离用例，不得绕过此精确清理门禁。

真实 PostgreSQL 19.0、实际 Core/CLI、备份恢复、原容器与 Windows Vite+ 尚待实测；禁止开启 LOGIN、启动 Keycloak、执行权限 apply、恢复旧管理身份、切换服务或合并 Draft。

## 二十四、B4.5a 完整实机生命周期关闭与 B4.5b 分批设计（2026-11-28）

维护者 Windows 在 86d9ed21b781bdc1e05fb8e700d00b5cec473168 实测 B4.5a 完整生命周期：Docker 专项 239/239、Prisma 8 专项 34/34（均零失败、零跳过），Vite+ 566 个格式文件、404 个受检文件零警告错误，中文文案 430 个文件、Markdown 100 份通过。首次真实只读预检由常驻 NestJS 连接拦截，五次只读采样均为维护锁可得、其他业务库会话 1、quiet=false；维护者独立确认停止原 NestJS 后会话为零，预检成功（12 表零行、真实 Core 快照、六指纹一致、无 DML）。原 Keycloak 继续 exited/no。三份逻辑备份 SHA-256 经复验，使用原 PostgreSQL 实际镜像的独立无网络实例与新卷恢复全局角色、SCADA 12 表、Keycloak 101 表及 2 个 NOLOGIN 运行角色，恢复实例已停止并保留；仅为逻辑恢复烟测，不证明完整灾难恢复、角色密码、物理备份或恢复目录指纹等价。维护者分别批准创建、锁探针、清理。创建 B4_LOCK_FIXTURE_CREATED_VERIFIED 确认九行合成记录与真实快照、恢复清单及独立回读；真实 B4_IDENTITY_GRANT_LOCK_CONCURRENCY_VERIFIED 确认身份和工程授权两次 SQLSTATE 55P03、回滚释放、授权主体三项授权及其他主体无授权，无 DML/COMMIT；清理 B4_LOCK_FIXTURE_CLEANUP_VERIFIED 精确删除九行并提交，独立只读连接确认全部十二表零行、维护锁可得、其他会话为零。创建与清理各自 databaseWritten=true，锁探针与状态复验 databaseWritten=false，不能混用。I/SC/K/KC/DC/KP 前后保持一致，独立连接关闭，两个本机夹具证据及备份完整性保持，原 NestJS/Keycloak 停止，工作区干净。

前述未实测说明作为历史记录保留，以本节实测证据为准。B4.5a 已关闭，无须重复九行生命周期或双库 apply。保留本机两个已完成清理的证据文件与独立备份恢复实例，不覆盖或删除；未来测试不得重用旧夹具标识及清理清单。

### B4.5b 首批：真实原生查询仓储主体与租户隔离（设计，未实现）

现有 Prisma8RuntimeProjectQueryStore 的 list 使用 readTransaction，getProject/listVersions/read/preflightRelease 由 locked 端口执行并要求 assertWritable；Prisma8ProjectQueryOperations 负责主体、授权及快照检查。Prisma8AuthorizationReadStore 使用真实原生查询联合租户、工程、主体。Prisma8Service 和 readPrisma8Transaction/writePrisma8Transaction 前后边界目前要求 current_user/session_user 都为 adui_scada，不能直接把生产 Provider 置于 adui_scada_runtime 后声称通过完整边界；旧只读 Provider 烟测和 B4.5a 例程锁探针也不能代替真正的仓储调用。列 ACL 与应用主体策略不是 PostgreSQL RLS。

首批候选应复用真实编译后的查询及授权仓储、实际 Prisma 8 Contract、共享 Core 快照和现有参数化例程，而不是新写一份业务查询 SQL 代替待测仓储。先核对独立恢复实例的身份、实际镜像、无网络/端口、独立卷、存储标记、逻辑契约、角色及权限等价性（不能直接比较含集群或对象 OID 的原库指纹）。仅在另行批准的独立测试环境使用受控测试连接/事务适配，明确是否覆盖生产 Provider；不改变原库 NOLOGIN、正式连接 URL/角色白名单、HTTP 装配或 Keycloak。测试实例内的角色切换必须在固定事务边界内并复核 current_user/session_user；如果适配或身份核验无法满足，失败关闭，不通过 Mock 或关闭边界掩盖问题。设计和实现前须按 AGENTS.md 完整阅读错误复盘、相关需求与规范。

首批测试矩阵：同一租户授权活动主体列表/工程详情/版本列表/首版读取成功；同租户无授权主体、跨租户同工程 ID、禁用主体、缺失或非法可信主体及越权版本请求拒绝；非法主体不得产生业务查询，未授权对象不返回元数据或快照。列表过滤与锁内再次授权分别验证，并核对错误类型、实际仓储返回及真实快照摘要。发布预检仅验证读侧权限及拒绝，不执行正式发布。先构造独立可回收的多租户夹具，不使用 B4.5a 已关闭证据；实测前后核查数据范围、事务、独立连接及原库零行和六指纹。若需持久化合成数据，须先给出精确生命周期、清理及未知提交恢复方案并另行批准。首批尚未实现，不能标记授权通过。

后续按风险分批：身份禁用及授权撤销的真实双会话竞争；OIDC 登录事务和会话单次消费；工程 CAS 追加、冲突与失败原子回滚、不可变快照；发布及回滚权限和安全预检（不绕过工业安全）。每批需真实原生仓储、正反向与独立回读证据。完整 B4.5b、Keycloak Schema 实际兼容性、正式低权限连接、真实 OIDC、React/Vue 互通及 MVP 准入仍未完成。原服务继续维护停机，禁止自动重启或合并 Draft。

### B4.5b-1 第一小步：工程查询授权复核候选（2026-11-28）

从上一节测试矩阵审查确认：原列表 SELECT 仅依赖授权行，未同语句过滤活动身份；四项锁内查询虽然锁定工程，但未锁定身份或授权。正式原生追加路径已有工程、身份、授权的锁顺序，本批查询路径保持一致。列表仍走只读事务，只新增身份联合键和 active 过滤；四项锁内读取复用已安装的两项 B4 例程，拒绝缺失/禁用/重复主体后才查询完整授权及业务数据。现有列 ACL 已包含身份三列，不修改任何权限或正式连接身份。

仓储定向测试 9 项调整并新增 2 项，目标 11 项；局部 Node 7 项片段模拟通过，不代表完整 Vitest 或真实 PostgreSQL。先关闭候选源码回归，再开发独立恢复实例的真实原生事务适配与多租户夹具验证，未完成 B4.5b-1。保留 B4.5a 证据、原库零行及维护停机；不复用旧夹具、不执行写库、权限 apply、LOGIN、服务启动或合并。列表同语句活动身份过滤仅保证语句快照内一致性，不等同禁用与撤权双连接并发验证；后者仍属 B4.5b-2。

### B4.5b-1 第二小步：恢复实例宿主预检（候选，待真实 Windows 核验）

上一查询补强在 7577793bf9e9242887e6e6afea0c3042fd4633a6 已通过 Windows 29/29 定向、971/971 单测及 Vite+ 零警告错误、中文、文档和离线契约。E-183 的代码回归关闭，B4.5b-1 实机尚未关闭。

此前宿主预检命令所用 Token、Container ID、标签及派生卷名未经真实 Docker 输出核实，不能作为既有恢复实例身份。若确有已停止的独立恢复容器，必须先由维护者从本机 `docker ps -a --no-trunc` 确认实际完整 ID；没有真实 ID 时停止，不创建或启动容器。只读门禁拒绝远程 Docker 及环境覆盖；绑定本机 Windows Linux Docker 引擎，检查原 PostgreSQL 正常运行与原 NestJS/Keycloak 停机、恢复容器停止、当前原 PostgreSQL 实际镜像 ID、none 网络、无发布端口、非特权、非共享 PID/IPC、无自动重启；从两个容器真实挂载读取数据卷名称，核验 local 驱动、独立挂载点及恢复卷仅被目标容器引用。两次目录一致才输出指纹；不输出原始目录或挂载源、密码等。前后检查不构成原子性或物理卷内容证明，不授权启动、写入或连接。

后续按实测宿主证据再设计独立恢复库 SQL 目录及权限等价复核，避免复用含原库 OID 的指纹；真正原生仓储测试适配与多租户合成夹具需在这些门禁之后，不修改生产 Provider、正式连接身份、原服务、旧夹具和备份，不启用 LOGIN，不执行 DML 或合并。

### B4.5b-1 第三小步：恢复宿主元数据核验修正（候选，待 Windows 复验）

2026-11-30 维护者实测此前候选 Node 恢复宿主 7/7、Docker 246/246；`vp check --fix` 格式化后仍有七条 `no-floating-promises` 警告。e9e2093a 格式提交后没有普通 `vp check`、中文文案和文档检查结果，真实 Docker 预检命令没有执行。回查发现上一版 token、完整容器 ID、恢复标签及派生卷名仅为助手先前提出的计划值，未取得真实 Docker create/run/inspect/volume inspect 证据；不得把它们作为实际容器身份。

修正候选只接受维护者提供的实际完整 Container ID；通过本机 Docker inspect 读取原 PostgreSQL 与目标容器的实际数据卷挂载，分别检查卷名、local 驱动、独立挂载点，并用 Docker ps 核对恢复卷只被目标容器引用。继续要求原服务状态、恢复容器停止、镜像 ID 相同、none 网络、无发布端口、非特权、无共享命名空间/自动重启及两次目录一致。输出仅为宿主元数据指纹，明确 databaseAccessed/databaseWritten/restoreCatalogVerified/rowAuthorizationVerified/admissionPassed/serviceSwitched 均为 false。无真实完整 ID 时停止；不创建或启动容器，不连接数据库，不做目录、ACL 或数据恢复结论。

最新宿主预检候选另外将 Docker inspect 非零退出与 JSON 解析异常分开诊断；Node 回归目标 8 项，协作容器已实测 8/8，Windows Vite+ 与 Docker 实机仍待验收。

### B4.5b-1 第四小步：逻辑目录差异诊断（2026-11-30）

维护者上一轮实机已核对宿主、原库启动前六指纹、独立集群、双侧空业务表、标记和专用角色属性、控制函数权限；Keycloak 逻辑目录 SHA-256 一致，SCADA 与 Globals 不一致。恢复实例已停止，后置宿主指纹通过；原库后置复核失败源于临时 PowerShell $I/$i 变量名冲突（E-188），原库后置六指纹必须重新复核。摘要不一致根因仍未知，不直接修改权限、恢复内容或执行导出 SQL。

新增根命令 `docker:db:role:b4:restore:compare`。必须独立确认 `--confirm-restore-logical-comparison`，传入 `--expected-head`（当前实际受审阅的完整提交 SHA）、`--source-id`、`--restore-id`、`--host-fingerprint` 与六项历史独立确认指纹 `--isolation-fingerprint`、`--scada-catalog-fingerprint`、`--keycloak-plan-fingerprint`、`--projection-fingerprint`、`--dual-catalog-fingerprint`、`--schema-policy-fingerprint`。不得使用未经维护者核实的容器 ID 或指纹；先通过定向测试、Vite+、中文及文档检查，并独立确认原库双库状态。已有恢复实例、备份及原库均不得重建或清理；原应用保持停机。此入口会临时启动且尝试停止指定独立恢复 PostgreSQL，原库只读查询和逻辑导出；不批准真实业务 DML 或角色授权。

报告 comparisons 按 SCADA、Keycloak、Globals 分别输出原始 SHA-256、matched、行计数、首个差异行号、行多重集合是否相同和固定差异类别计数（默认权限、授权、所有权、角色、配置、注释、其他）。这是文本启发式诊断，不是 SQL 解析或语义证明；即便 sameLineMultiset=true，也不允许原始摘要差异通过。导出只在内存中比较，不输出或持久化原文；不导出角色密码。成功要求三类摘要均匹配且恢复停机、宿主与原库后置复核全部成功；不一致返回 B4_RESTORE_LOGICAL_COMPARISON_DIFFERENT，其他失败返回 B4_RESTORE_LOGICAL_COMPARISON_FAILED，均退出非零并保留可用证据。若任一后置边界失败，先确认实际现场，不自动重试或修复；若摘要差异仍在，按固定类别设计下一轮针对性只读目录查询。任何状态均保持 restoreCatalogVerified、rowAuthorizationVerified、schemaEvolutionVerified、admissionPassed、serviceSwitched=false，直到相应独立真实验收通过。协作环境八项模拟回归通过，不代表真实 PostgreSQL 通过；正式低权限事务适配和多租户夹具尚未实施。

### B4.5b-1 第五小步：定向差异证据（2026-11-30）

维护者在 183de7810222cb770423aff43d480b59af53eb13 实机报告 DIFFERENT、退出码 1、failures=[]、原库后置六指纹、恢复停机、宿主前后核验及既有五项数据库证据通过。E-188 控制流问题关闭。SCADA 2594/2594 行（首差 1863，comment 1/1）；Keycloak 4221/4221 行完全匹配；Globals 46/48 行（首差 28，role 0/2）。原始摘要两次结果相同；原先 comment 类包含实际 COMMENT ON 及普通导出注释，不能将其等同无害注释；额外角色语句不等同额外角色数。

下一轮复用 `docker:db:role:b4:restore:compare` 原参数，expected-head 使用新实际审阅提交；先完成普通 Vite+、中文、文档和两组定向回归，另行明确确认临时启停独立恢复实例。新增 differenceEvidence（每侧至多 12 个不同差异行描述，保留重复计数及截断标志）和 catalogDifferenceEvidence。SCADA/Globals 任一原始摘要不一致时才追加固定 SCADA 库的两侧只读查询，返回实际非 pg_ 角色数量、初始化 OID 10 角色类别、额外/缺失角色属性、同名角色变化、成员/设置/共享依赖/数据库所有者计数，以及控制函数所有者、显式 ACL、授权来源、授权选项和准确条目比较。未知名称只在内部比较，外部固定 OTHER；不读取角色密码或配置值，不输出 SQL 原文。OID 10、依赖数量、角色计数及有效权限均不是完整 ACL 或移除角色的许可。Keycloak 摘要一致也不是完整数据恢复、Schema 实际运行或登录验证。

保持原始三类摘要硬门禁和两个退出非零状态；查询失败仍保留原始对照证据，并尝试独立停止恢复实例、宿主与原库复核。真实输出若证实额外 bootstrap 角色及控制函数所有者漂移，再专项审阅如何在保留原恢复证据的情况下建设满足原角色契约的独立测试实例；不得删除现有角色、手工修改权限、自动重建、接受未经验证的豁免或推进多租户 DML。本候选 16/16 Node 模拟回归通过，真实 SQL、Windows Vite+ 与目录实测仍待完成。

### B4.5b-1 第六小步：同名初始化角色的独立恢复候选（2026-11-30）

维护者 e3b9cfbc86e471e97c85b12f0de37718a2b73064 实测定向 16/16、Vite+ 572/410 零警告错误、中文 436、Markdown 100、Git 差异与干净工作区。真实 DIFFERENT、退出码 1、failures=[]、独立集群、空基线、标记、五角色、有效权限、原库后置六指纹、恢复停机与宿主复核通过。SCADA 单行 pg_catalog ACL 对象头所有者变化，独立控制函数真实所有者和 ACL 授权来源也变化；Globals 多两行角色定义，目录非 pg_ 角色 6/7，恢复库额外 OID 10 初始化超级用户，原 adui_scada 在恢复库不再为初始化角色。原角色成员记录数 3/0、共享依赖数 0/19、数据库所有者数 5/2。实际额外角色名未披露；E-189 根因确认，不能忽略或通过手工删角色、改系统对象所有权、重新授权或修改摘要门禁取得通过结果。

选定下一轮方案（待专项批准和执行编排）：保留现有恢复容器、卷、B4.5a 备份和证据，原 NestJS/Keycloak 保持停止。先独立复核原双库六指纹、源完整 ID、旧恢复宿主指纹、十二表空基线和维护窗口。未取得真实历史备份路径及 SHA 清单，不猜测路径、不覆盖旧备份。另行从可信固定原库只读导出全局无密码及两库新逻辑档案，绑定实际源身份、版本、镜像与完整摘要；明确新导出不是旧备份完整性复验。所有档案需安全存储或有界进程内处理，不向日志、Git 或外部传递数据。只有用户明确批准创建及恢复写入后，才以原库实际镜像、新唯一独立本地卷和容器、无网络/发布端口/特权/自动重启、同名 adui_scada 初始化，使用独立随机测试凭据（不复制原密码）。写入前核对目标完整 ID、镜像、独占卷、初始 OID 10 角色、初始三库、其他应用未连接、不同 systemIdentifier，拒绝原库和旧恢复实例为写入目标。不得使用 --clean、关闭 ON_ERROR_STOP、自动删除失败资源或回退至原库。

全局导出使用新的随机限制键及 quote-all-identifiers，仅将两条限制键在摘要投影中替换为历史固定比较键；以实际原库 Globals 摘要 38b49fc8ae00188d8a057e829e5bbfc3b38adcc7e96fdb4ec640e30e443b09ca 校验完整投影。固定六角色且精确一条 CREATE ROLE "adui_scada";，只有在同名角色真实初始化已确认时才在内部恢复材料省略该行，其他 SQL 保留，包括该角色属性与成员授权；实际恢复保留新随机限制键、psql -X、ON_ERROR_STOP=1。两库逻辑档案保留所有权与 ACL，恢复时使用 --create、--exit-on-error，目标只能是新独立实例，不自动重试。依据 PostgreSQL 19 官方 [initdb](https://www.postgresql.org/docs/19/app-initdb.html)、[pg_dumpall](https://www.postgresql.org/docs/19/app-pg-dumpall.html) 与 [pg_restore](https://www.postgresql.org/docs/19/app-pgrestore.html)；固定限制键仅用于比较，不能作实际恢复安全键。

本批实现无副作用的全局材料准备模块及六项合成导出 Node 测试，调用方仍须核验可信来源、固定审批摘要及目标，不能视为 SQL 消毒器、完整 SQL 解析器或实机恢复证明。无实际执行入口。新恢复完成后应核验两侧非 pg_ 角色数 6、adui_scada 均为初始化角色、实际成员/设置/依赖及所有者目录、控制函数显式 ACL 的所有者、授权来源、授权选项、三类逻辑原始摘要、标记、双库及十二表空基线、五角色 NOLOGIN；保留原库、旧恢复宿主及新恢复宿主前后证据，独立停止新实例，后置确认原库未改变。即便三类摘要一致也须独立完整权限契约核验，才进入新隔离实例中的真实低权限 Prisma 8 仓储事务；不提前开放正式 LOGIN、DML、工业控制、生产部署或合并 Draft。E-189 待新实例实际复验关闭。

### B4.5b-1 第六小步代码质量复验及下一执行边界

维护者 d4321834ccfbd2395331c27e03b8320d517fc3d3 的准备模块 Windows 定向 6/6、Vite+ 574/412 零警告错误、中文 438、Markdown 100、Git 差异及干净工作区均通过，首次格式检查失败已复验关闭。未执行新恢复写入，E-189 仍未关闭。下一批集中建设新恢复编排，不再启动旧实例；在创建前以原库固定只读目录核实 OID 10 初始化角色、模板库及两业务库的编码、locale provider、collation、ctype、locale 与版本等实际属性，遇到定制排序规则或不匹配时停止审阅，不猜测初始化参数。先取得经批准的原库新全局和双库导出，源库维护边界、三个原始摘要及新随机限制键准备门禁均通过才允许后续阶段。新实例的创建、初始化及恢复写入须得到维护者明确专项授权；本次提交仅记录代码质量通过，无实际可执行恢复入口。后续应一次性审阅完整受控编排、测试和实机验收步骤，避免重复无意义的旧库差异诊断。

### B4.5b-1 第七小步：同名初始化新隔离实例执行编排（已获维护者专项授权）

维护者明确同意原库只读新导出、新独立容器与本地卷创建、仅新实例恢复写入。禁止修改或删除原库、旧恢复实例和已有备份，禁止启动原服务、修改生产角色或 Provider。新增根命令 `docker:db:role:b4:restore:rebuild`，要求 `--confirm-create-and-restore-same-bootstrap`、既有完整原/旧容器身份及六指纹参数、当前已审阅完整 Git SHA、三类实际原始 SHA-256（`--scada-sha256`、`--keycloak-sha256`、`--globals-sha256`）。`--restore-id` 与 `--host-fingerprint` 在本入口始终指向旧恢复实例，绝不是新写入目标。新目标完整 ID 只来自本次 docker create 成功回执，不允许输入既有实例复用。新容器及卷名称为本次随机生成，不是历史实测 ID。每次执行可能创建一套新资源，禁止自动重试。

先取得已确认原库的完整角色/数据库边界、模板编码及简单 locale、独占维护会话、十二表空基线、原生标记、三类原始摘要；固定 PG19.0、UTF8、五库、两默认表空间，其他输入拒绝。源端新全局随机限制键材料及两库自定义档案（含数据、所有权、ACL）仅在有界内存中，记录实际摘要和长度，在写入前再次核对；不复制角色密码、不输出档案正文、不覆盖历史备份。新导出及两次源核验不是跨库原子快照，维护者须保持维护窗口独占，不并发 Docker 或 SQL 操作。

源核验通过才创建新独占本地卷、新容器，使用原实际镜像、none 网络、不发布端口、非特权、独立随机测试凭据、同名 adui_scada 初始化。宿主内部阶段核验在 created/running/exited 均保留原镜像/维护状态/网络/独占卷检查；旧公开 CLI 仍固定 exited。等待 PID 1 为正式 postgres 且就绪，确认新集群身份不同、初始三库目录一致、OID 10 正确及唯一非 pg_ 角色。所有恢复写入前重新核对新完整 ID、卷、标签、宿主及集群身份；固定 psql -X、ON_ERROR_STOP=1、单事务全局材料，仅省略已确认同名初始化角色唯一 CREATE ROLE，两次 pg_restore --create --exit-on-error；无 --clean、无目标密码回显、无自动删除、无原/旧库写入。

恢复后核对三类历史原始摘要、角色与控制函数 ACL 定向目录、数据库目录、存储标记、十二表空基线。异常保留失败阶段和新资源，停止后核验新宿主、旧宿主及原库六指纹和三摘要。成功 B4_SAME_BOOTSTRAP_RESTORE_LOGICAL_MATCHED / 退出 0；失败 B4_SAME_BOOTSTRAP_RESTORE_FAILED / 非零。若失败或进程中断，保留新资源及现场，不重试或删除；先确认新容器实际运行状态和原服务仍停止。targetWriteAttempted 指新目标初始化或写入可能已发生，不能将 sourceDatabaseWritten=false 解读为新目标未写入。restoreCatalogVerified、rowAuthorizationVerified、admissionPassed、serviceSwitched 保持 false；定向逻辑一致不代表完整权限契约、完整灾备或正式准入。

本批 8/8 编排及 2/2 独立宿主阶段补充 Node 回归实际通过，完整宿主仓库测试因本地传输校验失败待 Windows 执行。先在实际提交完成定向、普通 Vite+ 零警告、中文、文档和 Git 差异；随后真实执行一次已授权新恢复，提供完整 JSON 和退出码，勿输出原始档案或凭据。没有真实 Docker/SQL 验收结果前不关闭 E-189。

### B4.5b-1 第七小步实机初始化失败及定向诊断（2026-11-30）

维护者在 45ddcd3a66a25f5aff6059495011f900aec62bf8 组合回归 39/39、Vite+ 576/414 零警告错误、中文 440、Markdown 100、Git 差异和干净工作区全部通过。实际 B4_SAME_BOOTSTRAP_RESTORE_FAILED、退出码 1，sourceArchivesVerified=true、initialize 阶段初始目录不一致，已创建新独立容器及卷、targetWriteAttempted=true、restoreStepsCompleted=[]，newRestoreStopped、oldRestoreUnchanged、originalCatalogUnchanged=true。未取得具体目录差异，不能认定 ACL 或 locale 为根因。保留新旧容器、卷和备份，不再次运行 rebuild，不手工调整系统目录或角色。

使用根命令 `docker:db:role:b4:restore:diagnose`，要求独立确认 `--confirm-readonly-initial-catalog`、当前实际审阅 HEAD（expected-head）、原 source-id、旧 restore-id/host-fingerprint、新 target-id/target-host-fingerprint 及既有六项原库指纹。新目标和指纹必须来自实际本次失败报告，不在仓库硬编码。该入口无需再次导出档案；仅核对固定宿主隔离并启停该已存在新目标，查询原/新初始三库的 14 项字段及默认展开 ACL，严格原始差异仍保留。未知 ACL 名称脱敏、原始 ACL 与 ICU 规则只输出摘要；默认展开 ACL 不等于角色继承后的有效权限。目标必须仍为一非 pg_ 角色、三库、正确初始化身份；不继续恢复。异常保留各自阶段，尝试停止新实例并独立复核旧宿主、原库六指纹、初始三库及展开 ACL。

诊断完成返回 B4_INITIAL_CATALOG_DIAGNOSED / 0（即便 initialCatalogMatched=false），执行或后置复核失败返回 B4_INITIAL_CATALOG_DIAGNOSIS_FAILED / 非零。databaseWritten=false 表示不执行数据库修改语句，不否认 PostgreSQL 启停内部写入。所有恢复/业务准入/服务切换仍不通过。协作环境 7/7 模拟回归、语法检查通过，真实 Windows Vite+、中文、文档及目录查询仍待验收。根据实际 differences、aclComparison 再决定现有新实例续作方案，不自动重试或绕过门禁。

### B4.5b-1 第八小步：复用已创建的同名初始化实例（2026-11-30）

维护者 3640c1291b2792589f31a9f4f33980f33ac27f58 实测 7/7、Vite+ 578/416 零警告错误、中文 442、Markdown 100、Git 差异/工作区通过。只读诊断退出 0，原库与旧恢复未变、新目标停机；初始三库仅 datacl 差异，目标额外 PUBLIC CONNECT/TEMPORARY（postgres）及 CONNECT（template0、template1）。同名初始化已确认，E-190 诊断关闭。保留现有新目标，不再新建第四套资源。维护者已批准仅向新独立目标恢复写入并同意继续。

根命令 `docker:db:role:b4:restore:resume` 要求 `--confirm-resume-same-bootstrap`、原重建全部实际参数（Git HEAD、原/旧身份及宿主指纹、六项指纹、三个原始摘要）及 `--target-id`、`--target-host-fingerprint`（来自上一真实新实例报告）。该入口拒绝创建确认参数。通过原只读导出及完整安全门禁后仅启停已存在目标；验证新目标创建标签、名称、独占卷、镜像、停止指纹、同名 OID 10、独立集群及固定初始三库。严格要求 source/target 14 字段除 datacl 外一致且精确匹配已观察 ACL；只在目标单事务撤销 postgres 的 PUBLIC CONNECT/TEMPORARY 及两个模板的 PUBLIC CONNECT，事务内前后核验身份及 ACL，事务后再读完整目录，全部匹配才执行原全局和双库恢复。原库完整五库目录在撤权前及后置再复核。任何差异或已经修复的 ACL 都拒绝自动续作；不得重复执行创建入口或续作失败后自动重试。

Windows 先执行更新后的 14 项编排测试、普通 Vite+、中文、文档、Git 差异，然后一次续作。报告 reusedExistingTarget=true、newVolumeCreated=false、initialAclRepairAttempted/Completed=true、restoreStepsCompleted 三步及原有完整逻辑验收与停止状态；任何非零保留现场。原库和旧恢复不可写入；完整权限契约、低权限仓储及业务准入仍未验收。协作环境本地前一候选同逻辑 14/14 通过，最终远端格式化文件与真实 SQL 未验收。E-191/E-189 待真实恢复。

### B4.5b-1 第九小步：已恢复目标的权限目录核验（2026-11-30）

第八小步已在维护者 0e5f053d54f3aa256eecdad52b0befde49d5dfb2 实机通过，定向 14/14、Vite+ 579/417 零警告错误、中文 443、Markdown 100、Git 差异及干净工作区通过。B4_SAME_BOOTSTRAP_RESTORE_LOGICAL_MATCHED 退出 0，三历史摘要全部匹配、三初始 ACL 修复及 Globals/SCADA/Keycloak 完成、目标停机、原库/旧恢复未变；E-189/E-191 逻辑恢复修复关闭。禁止重新执行 rebuild 或 resume。

新增 `docker:db:role:b4:restore:contract`：要求 `--confirm-restore-permission-catalog`、上一轮真实 Git/原库/旧恢复/已恢复新目标身份、两宿主指纹、原六指纹及三个历史摘要，复用原比较门禁。仅启停现有已恢复目标，原库及旧恢复只读核验。原 Keycloak 候选重新生成并严格对应原审批指纹；新目标按自身物理 OID 与集群标识生成新指纹，Keycloak 逻辑对象图保留对象名称、所有者及依赖结构（不使用 TOAST 物理名称），复用原安装后业务目录、全集群隔离、SCADA 权限/例程、Keycloak 角色/所有权/依赖及双库目录投影。四组只读目录各自整批事务复验，核对固定管理身份、独占会话、共享维护锁与结果一致；不声称跨库原子快照。三摘要、权限目录、目标停止、原/旧后置均通过后才输出 B4_RESTORE_PERMISSION_CATALOG_MATCHED 与 restoreCatalogVerified=true。

协作新增纯模块 6/6 实测；比较编排与 Keycloak 候选入口集成测试、Windows 质量及真实目录仍待验收。目标原生严格 CLI、低权限登录、行级授权、Schema 演进及服务切换尚未验证。本轮禁止创建资源、恢复写入、登录授权及原库变更。只有此步真实通过后才讨论后续原生低权限仓储事务验收。

### B4.5b-1 第九小步：真实权限目录拒绝与差异定位（2026-11-30）

维护者在 6ca16022e4068034a5e5b6d39de2b66b1ef6115e 实测定向 47/47、Vite+ 581/419 零警告错误、中文 445、Markdown 100 及 Git 检查通过。三个历史原始摘要仍完全一致，独立集群、空基线、存储标记、五角色/控制函数、原库后置、目标停止和宿主复核通过；唯一失败为目标 Keycloak 逻辑对象图不一致，退出 1，restoreCatalogVerified=false。E-192 记录缺少差异分类，不猜测 TOAST 或其他目录根因，不重建或续作。

诊断候选保持原严格匹配及所有成功条件不变，只有原与目标 Keycloak 已采集目录各自整批只读复验一致，才在既有 permissionCatalog 失败消息的“差异计数：”后输出 JSON。固定六类 table/index/toast/toastIndex/rowType/arrayType；sourceCount/targetCount 为对象总数，graph 为完整逻辑对象关系差异，names 与 parents 为独立名称及父对象投影的多重集合差异；各自记录 sourceOnly/targetOnly，TOAST 两类 names=null，table 的 parents=null。独立投影计数为零并不证明配对关系匹配；完整图仍为硬门禁。若任一侧复验失败，仅报告差异证据未通过只读复验，不公开计数。两侧快照不声称跨库原子；外层仍独立执行原库、旧恢复和目标停机复核。

协作完整模块 Node 9/9 模拟回归通过，尚未真实执行 SQL。维护者在最新审阅提交完成三组定向（预期 50 项）、普通 Vite+、中文、文档、Git 差异及干净工作区后，使用上一实际参数与新 HEAD 执行一次现有 restore:contract，返回完整失败 JSON 和退出码。非零即保留现场，不自动重试；待真实六类差异证据后审阅最小修复，不提前跳过权限门禁。若全契约匹配，仍须后置全部通过才确认 restoreCatalogVerified=true；不开放低权限登录、业务写入、Schema 演进、正式准入或服务切换。
