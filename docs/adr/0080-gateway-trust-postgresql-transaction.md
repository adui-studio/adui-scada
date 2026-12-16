# ADR-0080：可信采集 PostgreSQL 权威事务与持久化 fencing

- 状态：Proposed
- 日期：2026-12-07
- 关联需求：FR-003、FR-004、FR-009、FR-010、FR-014、NFR-001、NFR-002、NFR-003、NFR-004、NFR-005、NFR-006
- 关联：[ADR-0073](0073-prisma8-fresh-install.md)、[ADR-0075](0075-gateway-machine-identity-and-trusted-uplink.md)、[ADR-0077](0077-multiprotocol-gateway-adapter-architecture.md)、[ADR-0069](0069-release-pointer-atomic-publication-design.md)

## 1. 事实与实施边界

A9-07b 已由维护者 Windows 正式验收 57/57（Core 27、Server 30），增量退出码 0，格式化提交 82e334b9289abc5aad9e6e716d0a14ec6a496c56 已推送。现有 [离线策略](../../apps/server/src/gateway-trust/gateway-trust-policy.ts) 与 [Core 决策](../../packages/core/src/gateway-acquisition.ts) 不访问数据库或验证真实证书。

当前 [原生 Contract](../../apps/server/prisma/contract.prisma) 有 12 张业务表，Windows 原生发射显示原存储指纹、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释不变，databaseAccessed=false。工程联合主键为 tenantId/projectId，不可变版本已有 tenantId/projectId/revision/contentHash 唯一引用。[Prisma 8 事务边界](../../apps/server/src/database/prisma8-read-transaction.ts) 使用 ReadCommitted，在同一事务前后核对真实数据库、角色、集群、Schema、标记、读写模式及角色属性。[B4 固定例程](../../apps/server/src/database/prisma8-b4-routines.ts) 和 [角色计划](../plans/docker-native-role-bootstrap-plan.md) 保持原最小权限与发布拒绝。

本 ADR 为 A9-07c1 设计提案，不创建 PSL、SQL、数据库对象、角色、凭据、例程、监听或运行入口。遵循 ADR-0073，不回放 Prisma 7 迁移、不重复初始化已验收原生库。后续离线增量契约实现和真实隔离数据库操作分别批准。仅面向单平台写入实例、自有模拟器和隔离实验，不宣称生产 HA。

## 2. 候选权威数据模型

以下名称是逻辑实体而非已确定物理表名；具体字段、索引、例程签名与 PSL 表达能力须按固定 Prisma 8 RC 和 PostgreSQL 19 实际发射复核。

| 实体            | 主键或唯一约束                            | 职责                                                     |
| --------------- | ----------------------------------------- | -------------------------------------------------------- |
| 启动围栏        | 单一预置作用域键                          | 持久启动代次、启动身份及运行状态                         |
| 机器登记        | gatewayId 全局唯一；certificateId 唯一    | 租户、登记状态、证书时间、安全代次、当前映射指针         |
| 授权映射版本    | gatewayId/mappingVersion 唯一             | 绑定工程不可变版本和摘要；不覆盖历史版本                 |
| 映射 Tag        | 映射版本/tagId 唯一                       | 固定授权成员及数据类型                                   |
| 活动 Tag 所有权 | tenantId/projectId/tagId 唯一             | 仅当前 ACTIVE 登记拥有；引用精确映射 Tag                 |
| 单次挑战        | challengeId 唯一                          | 绑定机器、证书、连接、登记/映射/启动代次；消费关联会话   |
| 采集会话        | sessionId 全局唯一；connectionId 全局唯一 | 绑定完整作用域和代次；状态、建立时间、水位和末次接收时间 |
| 批次成功回执    | sessionId/batchSequence 唯一              | 不可变语义摘要、作用域、接收时间及成功审计关联           |
| 当前 Tag 投影   | tenantId/projectId/tagId 唯一             | 最近已提交样本、独立平台逐 Tag 序列及来源证据            |
| 安全审计        | eventId 唯一                              | 只追加登记、映射、会话、撤销、拒绝分类及必要成功事件     |

映射须复合引用现有工程和不可变版本（含 contentHash），锁内严格解析版本快照验证 Tag 存在和类型。实验固定批准的版本及摘要，编辑 head 或发布指针变化不自动授权，不与正式 Runtime 接线。关系作用域须通过复合外键或固定锁内例程证明，不以单列 ID 掩盖跨租户漂移，不把跨表不变量误当成普通 CHECK 可证明。

活动所有权不含 mappingVersion；停用、撤销、映射替换及激活必须原子维护所有权与登记代次。ACTIVE 即使证书过期仍保留所有权，不允许其他来源自动抢占。REVOKED 不可恢复；新登记受控分配新身份。历史证书标识、会话、连接、挑战和映射版本不得通过删除再插入规避唯一性。保留策略和防重放墓碑另审，实验配额超限拒绝，不自动淘汰。

建议沿用 BigInt 正安全整数域 1～9007199254740991，水位初始为 0；转换 number 前验证边界。登记代次沿用 A9-07b 末位安全失效；启动代次、映射版本、逐 Tag 序列耗尽拒绝，不回绕或重置。时间采用带时区字段及规范 UTC 毫秒语义，证书与挑战有效期左闭右开，接收时间由服务端生成。物理表、列、常用索引必须有中文元数据注释，PSL 模型、字段及关系均有中文文档注释。

## 3. 权限与原生增量评审

复用现有 Prisma 8 边界、参数化原生查询和固定例程模式，分离安装所有者、登记/授权管理、采集执行及未来只读消费职责。实际角色数量、签名及授权清单待评审；Gateway 不持数据库凭据，OIDC 与工程 ACL 不自动赋予机器登记权限。

A9-07c2 先离线发射增量 Contract、声明、中文注释和权限预览，审查完整存储差异。不得直接调用现有首次空库安装执行器或放松严格标记检查；设计独立可验证的增量入口，证明仅批准的新增对象与必要关系，无原表重建、数据丢失、现有 ACL 漂移或旧迁移。真实 DDL 须另行批准隔离 PostgreSQL 19 Lab 及目标归属。

如低权限角色不能直接获得行锁，不授予整表 UPDATE 绕过权限；评审固定窄例程、列权限、NOLOGIN 所有者、最小 EXECUTE、安全 search_path、PUBLIC 权限和角色成员关系。SECURITY DEFINER 安全性须逐例程证明，禁止动态 SQL、任意对象名、通用 SET ROLE 和新增正式发布 DML 权限。

## 4. 固定事务锁顺序

初期候选为所有可信权威变更共用一个预置持久围栏行的排他事务锁。该锁是启动、登记、映射、挑战、会话、批次、安全失效和对账的第一锁；不在 ReadCommitted 下用若干未锁定 SELECT 拼装不一致授权快照。

固定顺序：围栏行 → 工程及版本（联合键排序）→ 登记（gatewayId 排序）→ 映射与所有权（复合键排序）→ 挑战/会话 → 回执 → Tag 投影（复合键排序）→ 追加审计。所有权威修改例程须同序，禁止绕过写入路径；复核既有工程事务不会反向申请围栏。无法获取锁或权威形状异常则拒绝；锁内不得等待设备、TLS、IdP、前端或慢消费者。

锁内复用 A9-07b 四个纯决策函数；现有策略要求完整一致快照，不能随意截断以假定无重复所有者。Lab 仅有界数据，超限拒绝。粗粒度串行化牺牲并发，只用于隔离实验，后续按等价约束优化并另验容量。

## 5. 启动 fencing 与会话签发

候选采用独立专用连接持有固定会话级 advisory lock，禁止由连接池切换；该锁用于单实例准入，不能替代持久代次。持锁启动者锁定围栏，持久推进 startupGeneration、写入新启动身份并使旧活动会话失效后才允许接收。未知启动提交结果、锁或存储不可用时保持不可用。

每次业务事务比较持久启动代次和启动身份。专用连接失效立即停止新任务并隔离在途会话，不在同一实例隐式重新抢占。若旧事务已先持围栏锁，其提交与新启动须按真实线性化顺序解释；新启动提交后旧启动身份必须拒绝，不声称断网瞬间撤销全部已入事务操作。多副本、自动接管及灾难恢复另审。

挑战由未来可信连接边界提供身份后在锁内签发，绑定证书、连接、作用域及代次，不持锁等待客户端。消费时重新复核权威状态，原子消费挑战、推进登记代次、失效旧会话、签发新会话并追加审计；初始水位 0、WAITING_SNAPSHOT。A9-07c 只使用离线/隔离夹具，随机材料与实际 TTL、PKI、网络留待 A9-07d。

## 6. 原子批次及有效质量

事务外先检查字节预算、严格解码和重复键策略，解析冻结批次；A9-07c 使用已解析夹具，真实传输检查待 A9-07d。进入权威写事务后，锁内核对启动、登记、证书时间、映射、所有者、会话、平台接收时间及完整首快照/连续 delta。计算各 Tag 独立平台序列，验证类型及序列上限，不采用设备时间作为跨来源顺序，不因换源重置平台序列。

成功事务须同时写入全部投影、水位、不可变回执和必要成功审计；条件更新行数异常、唯一冲突、审计失败或后置边界异常须整批回滚。事务 Promise 确认提交之后才返回成功。拒绝不推进成功水位或 freshness；需要重同步、撤销或时钟回退时按预期会话/代次 CAS 单独提交安全失效和失败审计，旧回调不得使新会话失效。

投影原样本与对外有效质量分离：读取必须验证当前启动、登记、映射、所有者及会话一致，样本属于当前完整快照后的有效数据，并按平台时钟判定新鲜度。心跳不刷新时间；重启、撤销、失联时旧样本即使保存 GOOD 也不能对外作为 GOOD。未来跨事务事件需可靠投递及幂等消费评审，本阶段不接 Runtime、SSE、历史、报警或发布。

## 7. 未知提交结果对账

区分确认提交、确认回滚和结果未知。COMMIT 回执丢失、连接断开或超时不能一律视为回滚；立即隔离会话，不盲目重发、不推进水位、不刷新 freshness 或报告成功。

成功回执由服务端计算严格规范化批次、完整权威身份、作用域和代次的 SHA-256 语义摘要，唯一键为 sessionId/batchSequence；不接受客户端自报摘要，审计不保存原始工业值或秘密，摘要不向无权主体公开。对账在同一权威主库确认前一事务结束并取得围栏锁后核对精确回执、摘要、成功审计关联和水位。匹配表示已提交；缺失仅在先前事务结果可判定时才说明未提交；矛盾或无法判定则继续隔离，不从当前投影值反推单批事实。

无论确认已提交或未提交，未知结果后的旧会话不自动恢复；按预期会话/代次安全失效，以新连接、新挑战、完整快照恢复。已提交回执仅用于对账，不重放成功事件或覆盖新投影。会话签发未知同样通过挑战消费和会话记录核对，不复用挑战。有限等待、脱敏审计，不自动循环重试。

## 8. 分批验收

| 子阶段  | 候选交付                                 | 验收证据                                                    |
| ------- | ---------------------------------------- | ----------------------------------------------------------- |
| A9-07c1 | 本设计及需求追踪                         | 模型、锁序、权限与目标评审；文档增量通过                    |
| A9-07c2 | 离线 PSL、约束、注释、增量计划与权限预览 | 固定原生发射和存储差异审阅；不访问数据库                    |
| A9-07c3 | 隔离 PostgreSQL 19 对象和权限            | 另行批准真实 DDL；仅新增、严格验证、无原业务数据或 ACL 漂移 |
| A9-07c4 | 权威事务仓储                             | 复用纯策略、参数化查询、真实原子提交与回滚                  |
| A9-07c5 | 并发、重启及未知提交专项                 | 独立真实连接竞态、回滚对账、持久 fencing、资源回收          |

验收至少覆盖跨租户/错工程/版本/Tag/类型、并发争用同 Tag（含不同 mappingVersion）、批次与撤销/换映射/换会话的两种提交顺序、挑战并发消费、历史 ID 与旧代次、首快照/增量、重复缺口、逐 Tag 序列上限、实际多行回滚（含审计及后置边界失败）、COMMIT 回执丢失的已提交/未提交两类故障、双实例竞争、重启旧回调、低权限真实角色及错库/错指纹/只读拒绝。真实专项不得用 Mock 替代，不把数据库行存在当成机器已认证。

本提案不改存储指纹、数据库权限或任何运行装配。A9-07d/e/f 保持独立审批。Lab 保持 SIMULATION、machineIdentityAuthenticated=false，正式 Runtime UNAVAILABLE，发布及回滚固定拒绝；PR #272 保持 Draft，不合并、不开放设备写入。

## 9. A9-07c2 离线候选实现

维护者 Windows 在 8bfda2bc 上完成 110 份 Markdown、Git 差异检查与退出码 0；Vite+ 552 个受检文件零警告/Lint/类型错误，ADR 纯格式提交 2b5be452370588759271a9049b4dcfb8dfebcc5b 已推送。A9-07c1 文档门禁关闭，设计仍为 Proposed。维护者批准继续离线契约，不批准 DDL。

采用独立 [PSL 增量片段](../../apps/server/prisma/gateway-trust.prisma)、[审核清单](../../apps/server/prisma/gateway-trust-inventory.json) 和 [中文注释](../../apps/server/prisma/gateway-trust-comments.sql)。新增十表、88 字段、46 CHECK、22 非主键索引、12 外键、130 注释（含十个主键索引），均为源码统计，不是官方发射结果。固定原生源和 119 条初始注释保持原指纹。候选组合 22 表，只在 Git 忽略的每次独立 .artifacts 工作目录使用固定 Prisma CLI RC35 / ORM RC25 发射 baseline、candidate 两套 JSON 和声明；环境白名单排除数据库连接、代理及 Node 注入，配置不接收连接，入口不接收额外参数。拒绝原表/原命名空间存储结构改变、额外对象、对象名称及数量漂移，并检查声明哈希；完整原生 JSON 留档，须独立审查实际主键列、唯一索引、外键引用及 CHECK 语义，不以名称和数量断言真实约束已验证。

活动所有权与投影分别固定 tenantId/projectId/tagId 主键；证书、挑战、连接、会话及成功回执保留历史唯一性。挑战连接唯一，单连接仅一次挑战；会话绑定挑战完整身份，登记代次加一及消费状态必须在围栏内复核。当前映射指针不设循环物理外键，须在事务中确认实际映射、归属、状态与代次。回执引用审计事件/会话/批次，事件分类、完整作用域、审计与投影接收时刻、映射成员类型、完整首快照、历史不删除、撤销不可逆及投影有效质量均仍是固定事务和真实权限专项的必验不变量。原始标量采用有界版本化文本候选以保留负零，编码及解码尚未实现。

权限报告只输出拟议四个 NOLOGIN 职责（新增对象所有者、登记管理、采集执行、有效投影消费）、固定新增对象清单及空授权数组，不生成可执行 GRANT/DDL。后续须独立评审例程所有者与对象所有者分离、列级权限、现有不可变工程版本引用与锁权限、PUBLIC/默认 ACL、真实角色成员与同库身份；当前既有角色、对象 ACL 及原生标记均不改变。

离线入口为 `pnpm run db:prisma8:gateway:emit`，静态专项 `pnpm run test:gateway:trust:contract` 纳入 ready，候选实际发射不进入 ready。15 项候选断言使用原文并在协作 JS 环境适配 Node 断言、深比较与 JSON 克隆后局部通过，未实际运行固定 Node 24.18.0、pnpm、Vite+、官方 Prisma 发射、真实数据库或角色。Windows 正式门禁及完整原生语义差异审阅通过前，A9-07c2 待验收；A9-07c3 仍须另行明确批准，不提供实际建表或迁移入口。

## 10. 正式发射通过后的语义审查与 A9-07c3a 隔离准入方案（2026-12-07）

维护者 Windows 在 cd2ab85a 正式通过 22/22、Vite+ 741/556 零警告错误、文档 110、实际固定原生候选发射及退出码 0，三文件纯格式提交 46b62b9aec29eaf1b66a5ea55b9179f5d48ec540 已核对。E-230/E-231 关闭。基准指纹保持 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，候选指纹为 2d92a256136a7a5eba77d08a936fe85e66c1d1632d43bbb759f00b5ddf3d41de。该指纹是本次发射证据，不自动成为正式 Provider 或数据库 marker 的允许值。报告 nativeSemanticReviewRequired=true；实际 JSON 尚未取得，c2 仅关闭发射与结构门禁。

### 10.1 实际原生生成物语义评审

核对同次 baseline/contract.json、candidate/contract.json、review.json，必要时核对两份声明；不得从源码统计或测试替身推断 JSON 内容。固定 RC25 的 [存储结构 Schema](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/2-sql-family/1-core/contract/src/ir/storage-entry-schemas.ts) 规定主键有有序 columns，索引有 columns/unique 等属性，外键有 source/target（namespaceId、tableName、columns）、onDelete/onUpdate，CHECK 有 name/expression，checks 可选而 uniques/indexes/foreignKeys 必须存在。原生审查按 [审核清单](../../apps/server/prisma/gateway-trust-inventory.json) 中模型、映射列及约束定义逐项对照，不把生成物名字或个数当成语义证明。

| 审核维度 | 预期及判定                                                                                                                                                                                |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 基准保护 | 原十二表及其存储命名空间其他对象完整相等；候选只新增十表，不能修改原 ACL、默认值或控制策略                                                                                                |
| 字段     | 新增 88 个物理列逐项核对类型、长度、空值、默认值及控制策略；序列为 BigInt，时间为带时区毫秒精度，标量文本有界且编码待实现                                                                 |
| 主键     | 十个主键逐个核对有序物理列；ownership/projection 严格为 tenant_id/project_id/tag_id，receipt 为 session_id/batch_sequence                                                                 |
| 索引     | 22 个索引核对列顺序、unique、谓词和表达式；证书、连接、挑战与会话历史身份不能借非唯一或部分索引绕过                                                                                       |
| 外键     | 12 个外键核对两侧物理表、列顺序、同 public 作用域、删除/更新限制与实际索引；映射精确引用原工程版本的 tenant_id/project_id/revision/content_hash；挑战和会话、历史投影和回执均保留复合绑定 |
| CHECK    | 46 个逐项比对原生 expression 与批准表达式；ownership 零 CHECK 的字段省略不视作放宽。若官方正规化导致字面不同，须独立解释等价性，不能去掉表达式核对                                        |
| 权限     | 130 条新增注释及四个拟议非登录职责不是实际 ACL；空 grants 仅说明未授予，真实 PUBLIC、默认 ACL、所有者及成员关系仍须目录验证                                                               |

物理约束不负责跨行、跨表时序不变量：历史不可删除、登记代次加一、挑战先消费、撤销不可逆、映射快照成员匹配、批次连续和全量首快照、成功审计事件类型与作用域、时钟回退、有效质量和未知提交恢复仍须 c4/c5 固定权威事务测试。Core 当前限制单批 256 样本、1 MiB UTF-8、单字符串 8192 UTF-16 码元；候选投影 value_text 的 65536 字节上限还需在 c4 定义版本化标量编码及极端转义、NUL、代理码元、负零等往返边界，禁止直接以 JSON.stringify 丢失语义或让超限批次部分提交。暂不修改候选字段。

### 10.2 c3 子阶段拆分与隔离目标

优先选择与现有七服务 Compose、SCADA 业务库、Keycloak 库及原持久卷完全隔离的 PostgreSQL 19 Lab；使用自有无真实业务数据夹具、独立容器/网络/卷和一次性凭据，默认不发布宿主端口。具体固定名称、镜像摘要、连接方式和初始化夹具尚待设计审阅与维护者确认；不得复用旧 Prisma 7 测试库或把当前已初始化业务库当成实验目标。准备独立基准夹具须另行批准，不调用当前业务库首次安装入口，不执行任何清库、复制真实业务数据或全局权限变更。

| 子阶段 | 范围                                                | 准入证据                                                                                                                            |
| ------ | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| c3a    | 本文档隔离方案和验收边界                            | 文档评审；c2 原生语义审核仍是前置                                                                                                   |
| c3b    | 独立 Lab 身份、基准、角色目录只读检查与固定增量计划 | 精确集群、数据库、端点、PG19、基准指纹和 ACL；实际计划仅新增批准对象，无删除、重建、改类型、权限放宽；必须使用固定 CLI 已核实的能力 |
| c3c    | 独立批准的真实 DDL/ACL 回滚演练                     | 同一事务取得维护锁，验证十表、约束、注释与角色权限；明确收到回滚结果，断开连接后独立复核原目录、标记和数据状态                      |
| c3d    | 独立批准的 Lab 持久化与后置核验                     | 同一基线、同一计划指纹、回滚证据及独立授权；事务提交确认与新连接严格核验候选标记、目录、原对象 ACL、既有业务隔离；禁止自动重试      |

每一子阶段都必须先读取实际目录与固定工具链结果，再决定下一步，不能从前置候选哈希推断数据库状态。计划指纹需绑定已审阅源、生成物、操作清单、目标身份、角色 ACL 和计划版本；只读计划不可返回已应用语句。若固定 RC 未能证明增量规划、事务和 marker 更新支持所需边界，停止并评审替代固定原生方案，不直接写 marker、不自动执行 db update、db sign 或迁移。若存在无法纳入同一事务的操作，单独设计不确定状态隔离及恢复方案，未评审前不执行。

### 10.3 真实角色、事务与恢复门禁

复用既有 [B4 角色审查](../plans/docker-native-role-bootstrap-plan.md) 及 [事务边界](../../apps/server/src/database/prisma8-read-transaction.ts) 的前后身份复核思想，不把正式业务角色、现有 SECURITY DEFINER 例程或连接配置直接扩展到 Lab。四个拟议非登录职责保留；后续固定例程的所有者、执行身份、列权限需独立评审，必要时按职责细分专用非登录所有者，不授予运行身份新增对象所有权或整表 UPDATE 绕过行锁。只允许固定限定对象和参数化语句；检查 PUBLIC/默认 ACL、角色属性、成员、grant option、Schema CREATE、跨库访问、函数 search_path 及有效列级权限。Gateway 永远不持数据库凭据。c3 不创建正式 Runtime 入口，不开放通用写入。

回滚演练与持久化必须分别审批。真实操作前后核对同一集群 systemIdentifier、数据库、角色、Schema、隔离级别、readOnly、恢复状态、原 marker/候选 marker 及锁归属；不得只依赖连接串或容器名。对象创建与注释、角色授权、原生标记的一致性必须可独立复核。若 COMMIT 回执、关闭或后置验证不确定，保持隔离并只读核对真实结果，禁止盲目重试、清理或重建。实验资源仅能按本轮明确归属处理，保留失败现场；清理持久卷须独立确认。当前方案为 Proposed，不是实施授权，不提供数据库执行入口。

## 11. 实际原生存储语义终审及 c3b 前置规划（2026-12-07）

维护者在 09d8d0ed 完成 110 份 Markdown 与 Git 差异检查，A9-07c3a 文档验收退出 0。已取得原成功发射目录三个实际文件，未重新发射。ZIP CRC 校验通过、三份 JSON 均可解析且无重复对象键；未收到声明文件，本轮不独立复验声明，先前实际发射时的声明哈希检查证据保留。

原始证据 SHA-256（不提交 ZIP、生成 JSON、凭据或环境文件）：

- gateway-trust-contract-1KsPwn.zip：`cd5dec378164565f8d08ccde325b9e2d198a4db584c01a35beeabe711c41c2eb`。
- baseline/contract.json（110385 字节）：`715e66ae145d69dbce57c56ddad7bf8cb4569b5ae047abc9bd9ffd73d8e0887d`。
- candidate/contract.json（209557 字节）：`263df494f208f9d4d629bcbfe9c17647819c828cd2044eccc93d616bb6708e15`。
- review.json（2472 字节）：`9e08c1ec2a65af6c72646444911e531cc587c603fb440834831595fccbd0ab7b`。

实际文件所载原生存储指纹、十表清单及未访问数据库/未准入写入字段与正式发射记录一致。移除候选十表后完整 storage.namespaces 与基准相等，原十二个 roots 和 domain 模型逐项相等，目标、profileHash、execution 和 capabilities 不变。只有 public 存储命名空间。原生 storageHash 为工具报告值，未独立重实现上游哈希算法。

### 11.1 独立语义比对

从审核清单 Blob 1cffe18e0c6688b68bfacdc6c9833c6af0f371d0 和 PSL Blob 7502d155f5d6348c1562255ec9d8e8cd58071d16 构造预期物理定义，独立核对源中每列、主键、索引、关系及 CHECK 原文与清单一致；原工程版本字段从正式 PSL 映射解析。实际 JSON 由 Python 标准库读取；预期结构由协作 JS 环境从远端原文构造，两侧独立计算 SHA-256。

规范化范围为十表名到完整存储表对象的映射；保留全部列描述、主键、索引、外键、CHECK、uniques 和其他实际属性，仅将固定零 CHECK 表省略的 checks 等价为 []，索引/外键/CHECK 按 name 字符串升序排序，所有对象键排序，以无额外空白的 ASCII JSON 编码。保留主键、索引及外键列数组顺序。两侧完整摘要均为 `e80915ce7498a89ee3c4c5e3c94ef533b374d6edd0844c030074f571fe0a6bb5`。这是独立审核摘要，不是 Prisma storageHash 或数据库标记，不写入运行时允许清单。

分项核验全部匹配：

- 88 个物理列：`dca03e46b1e7aa3b0ecf5468cc8fbfe167b98205d3194de86e9c50c34e65c260`。53 个 varchar、19 个 int8、14 个 timestamptz(3)、1 个 int4、1 个 text；无列默认值，codecId、空值、长度和精度一致。
- 10 个有序主键：`90a7d0bf66a3b00b5949fd584bacb2839d4f522549f95dba3ccc2ece867da25b`。ownership/projection 均为 tenant_id/project_id/tag_id，receipts 为 session_id/batch_sequence。
- 22 个非主键索引（12 唯一、10 非唯一）：`4abf8ff429f6d3ce3e20f1ae594c6218ea6e2184a70d29d629f8156361e9946b`。列顺序、unique 和完整对象一致，无额外谓词、表达式或独立 uniques。
- 12 个外键：`f35c74950f2ca08de4612feaf103cea5c68c73885fc1b3200575c13021853240`。逐一核对源/目标表、public 命名空间、列顺序、onDelete/onUpdate 均 restrict、关联索引或明确省略；独立检查实际目标有匹配主键或完整唯一索引，源目标字段类型及参数相同。原工程版本四列引用与挑战九列绑定均保持。
- 46 个 CHECK：`115190e97bdac13102b80b003d1594afab96d04c817bda4e8f3b9ce40a46cb3d`。全部 expression 与 PSL/清单原文一致，无需推断 SQL 正规化等价。实际 ownership 省略 checks。
- 中文注释原文：130/130（10 表、88 列、32 索引含主键），固定 SQL 对象清单、唯一性及中文覆盖通过，尚未成为实际数据库注释。

复核离线策略及 Core：256 样本、质量 GOOD/UNCERTAIN/BAD、UTC 毫秒和正安全整数范围一致；STALE 是有效质量而非原始采集质量。挑战登记代次与会话代次不是简单相等（消费时推进）；当前映射指针存在性、消费状态、成功审计类型和作用域、投影有效性、不可逆撤销、连续批次、完整快照及编码边界仍须按第 4～7 节固定事务证明。未发现本次原生发射与批准源的存储语义漂移。A9-07c2 本次实际生成物存储语义审核关闭；发射器 nativeSemanticReviewRequired=true 保持，未来生成物变化须重新独立审核，不凭报告布尔值或本次摘要自动放行。

### 11.2 c3b 前置规划：离线增量包与真实只读核查分离

结合仓库 Prisma 8 Skill 的 migrations.md、migration-model.md、migration-review.md：migration plan 为离线命令，默认从 db ref 或空库出发，不读实际 marker，会写本地迁移包；db update --dry-run 为另一条实时差异预览路径，db migrate --show 为迁移路径预览，不存在 db migrate --dry-run。上述为当前仓库技能文档描述，本次未执行固定 CLI 复核实际行为。

优先评审离线增量包，以原十二表发射物为显式 origin、候选为 destination。先核实固定 CLI 版本、帮助、快照装配及 origin 解析能力，再在独立 Git 忽略目录生成和逐操作审核；不沿用正式 migrations/ref 目录、不隐式采用空库、不写正式 db ref、不调用 init、update、sign 或 migrate。若固定工具链不能从精确基准规划则停止，不通过伪造 marker、空库 origin 或放宽数据保护策略绕过。计划只允许新增十表、88 列、10 主键、22 索引、12 外键、46 CHECK；中文注释和角色作为独立评审材料，不假设规划器已包含 ACL。真实 ops.json、migration.json、migration.ts 及成对快照须审核实际语义、依赖顺序和内容摘要，拒绝删除、重建既有对象、改列类型、改既有外键动作、数据变换、任意 rawSql、额外对象和未决占位；未实测固定规划器，不提供可执行命令。

真实 c3b 只读目录核查须在另行批准的独立 Lab 基准准备后执行。固定容器/镜像摘要、网络、卷、数据库身份及专用读取角色尚未确认；不复用现有业务库连接配置或首次安装入口。拟议检查：前后同一 systemIdentifier、数据库与 session/current role、PG19 版本、primary 状态、READ ONLY 事务、明确 Schema 与受控 search_path、原 marker 及完整政策、原十二表和既有 ACL/注释/有效权限、预期新增表和角色不存在。按关系类型调用权限函数，避免旧 42809 类型误用；不以只读目录角色获取行锁或扩大 UPDATE 权限。目录证据与离线计划分别核验，通过后才绑定目标身份、源/目标指纹、实际操作、ACL 与计划版本形成准入摘要。c3c 回滚、c3d 持久化仍独立批准，本次不执行。

本轮仅固化已完成的实际证据与下一步准入设计，不改变 PSL、审核器、CLI、角色、数据库或运行时；ADR 仍 Proposed。实际固定 CLI 增量包、Lab 资源、真实目录、权限和事务均未创建或验证。

### 11.3 A9-07c3b1 首批：批准证据输入门禁

恢复上轮六份文档提交 588a035f。核对 ORM RC25 上游固定提交 e0237714 的 plan-resolution.ts 和 contract-snapshot-store.ts：显式 hash 需能在迁移图/引用及快照中解析，只有已存储 JSON 不能推断 origin 已有效；空图引用还可能触发独立基线包生成。不得把这种行为当作批准增量，也不调用现有业务库初始化。CLI 外层实际 RC35 的帮助、内部装配及迁移包尚未实测。

新增纯 Node [规划输入审核](../../scripts/gateway-trust-plan-review.mjs) 与 [显式入口](../../scripts/review-gateway-trust-plan-inputs.mjs)。只接受 --run 后固定离线发射目录名；锁定第十一节三份真实 JSON 原始 SHA-256 及五份仓库源（基准 PSL、初始注释、候选 PSL、候选注释、清单），单文件 1 MiB 上限，固定文件名、常规文件和真实路径检查，有界读取及句柄前后身份核对，固定阶段与原因码脱敏。再次核对既有十二表及命名空间不变、原生报告和十表完整语义摘要。独立 inputFingerprint 绑定版本、八份原始证据摘要、两原生存储指纹、新增对象清单及语义摘要，尚非实际迁移计划或数据库准入指纹。任何已审核原文改变，包括重新发射产生的不同原始字节，须独立重审后才能更新固定值；不自动批准新产物。

本批不执行任何 Prisma 命令，不验证新声明，不创建迁移包、快照、ref、SQL、数据库或角色。成功只表示实际输入证据满足该离线预检；nativePlannerInvoked、planGenerated、declarationsRevalidated、databaseAccessed、databaseWriteAdmitted 均为 false。后续独立验证固定 CLI 能力及声明，明确 origin 的装配方式，再审核实际 ops.json 和完整包；不能以对象数量或输入摘要替代迁移操作证明。ADR 维持 Proposed。

### 11.4 A9-07c3b1 第二批：固定离线迁移图与候选包生成

92dedc01 的输入预检已确认远端提交，维护者 Windows 正式增量结果尚未收到。本批按累计开发原则推进，不关闭该门禁。固定 ORM RC25 上游 e023771490d318a8586017871db80d4cc9f618d5 的 plan-resolution.ts、plan.ts、Postgres define-config.ts、migration io.ts、control-migration-types.ts、contract-snapshot-store.ts、hash.ts 与 canonicalize-json.ts 已复核：hash 必须解析为图节点或有效引用；迁移图中每条边由 manifest 与 ops.json 标识；快照由官方工具按内容寻址写出；迁移包哈希按元数据（去 migrationHash）与有序操作数组分别规范化求 SHA-256，再对两个摘要数组求 SHA-256。固定 CLI RC35 实际包装行为仍待本机核实。

采用两个显式离线规划步骤，不伪造 ref、marker 或手工迁移包。新 [隔离配置](../../apps/server/prisma8-gateway-trust-plan.config.ts) 不继承父配置，不接数据库连接，迁移目录固定在新 .artifacts/gateway-trust-plan-* 内。先运行固定 CLI 的 migration plan --help 确认 --from 和 --name；第一步只用已审核十二表源及 JSON，从 @empty 生成本地迁移图基线边 null → 原十二表指纹，绝不执行它或用候选二十二表作为空图目标。第二步必须显式以该十二表指纹为 --from，候选为目的；这是解决图节点装配的设计选择，不是允许候选全量建表或重新初始化原业务库。不得使用隐式 origin、db ref、db sign、db update、db migrate、Prisma 7 迁移或数据损失/权限扩大同意参数。

[生成入口](../../scripts/plan-gateway-trust-contract.mjs) 复用八份批准原始字节和环境白名单，复制精确源、JSON 与同次声明至新目录，核对声明的 storage/execution/profile 标识。两次固定 CLI 规划均无 Shell、无 stdin、有界输出与超时。[迁移包审核](../../scripts/gateway-trust-plan-package.mjs) 仅允许 app 与 snapshots，基线后恰一条边，增量后恰两条边且基线五份文件摘要保持一致；空 refs 目录可接受但不得有 ref 文件；核对起止指纹、原生内容哈希、非空 additive 操作数组、无 invariantId、精确 manifest/ops/source 与配对快照文件，拒绝源码显式 placeholder/rawSql/dataTransform 调用。快照 JSON 必须完整深比较相等，声明标识再次核对；原八份输入及隔离副本复核不变。成功保留两个官方输出及五类文件摘要、输入与包证据指纹；失败固定阶段、原因码、官方诊断码及新目录名，不自动重试或删除现场。

操作类别和源码文本检查不能证明 SQL 操作本身只涉及批准新增对象；本批不独立解析原生 ops 内目标、SQL 参数、pre/postcheck、依赖顺序或官方警告。生成报告 GATEWAY_TRUST_PLAN_PACKAGES_GENERATED 必须同时保留 packageSemanticReviewRequired=true、plannerOutputReviewRequired=true、planAdmitted=false、databaseAccessed=false、databaseWriteAdmitted=false。包指纹绑定本轮原始内容（含原生时间戳及输出），不声称不同规划轮次的逻辑指纹必然相同。待实际生成两条边后独立审查增量包全部操作及完整 10/88/10/22/12/46 范围；如果固定版本不支持或形状不符则停止并保留脱敏证据，不放宽约束。c3b2 真实目录、c3c/c3d DDL/ACL 仍不开放。

协作 Node 22.16.0 实际专项 12/12（148.300084ms），既有 8 项加迁移包/图 4 项；使用真实 Node 临时文件和人工迁移包替身，不是官方规划器结果。MJS 语法检查及配置 JS 源语法检查通过（Node 22.16.0 不直接支持该 .ts 的普通 --check，改用 module stdin 检查同一源码，非 TypeScript 类型检查）。无固定 CLI、pnpm 或 Vite+，网络无法解析 npm Registry/GitHub；Windows 正式检查、原始声明及官方实际迁移包待验收。ADR 保持 Proposed。

### 11.5 A9-07c3b1 第三批：增量操作对象与索引、外键 SQL 门禁

固定 ORM RC25 上游 issue-planner.ts 的 buildCreateTableCallsFromNode 将新增表的列、主键、CHECK 内联到 CreateTableCall，索引与外键分别生成。结合 op-factory-call.ts、operations/indexes.ts、operations/constraints.ts 及 index-ddl-rendering.test.ts，按已审阅候选存储定义独立建立预期增量操作清单：十张表、22 个索引、12 个外键对应预期 44 个操作（仍须实际规划产物证实）。仅审核显式十二表到二十二表的增量边，不改变仅供装配的空库基线边。

审核器拒绝非 public、既有对象漂移、未知或重复操作、遗漏、操作目标与身份不符、违反建表及目标唯一索引依赖、额外执行步骤和执行参数。严格比较索引 DDL 的唯一性、有序物理列和外键 DDL 的两侧表列、更新删除动作；建表仅核验固定入口与单语句外形，未完成 88 列、10 主键、46 CHECK 的 SQL 正文审核。前后检查仅核验步骤形状，不证明其查询或期望语义，migration.ts 仍须独立审查，不运行生成源码。deltaScope 记录范围、已核对索引及外键 SQL 数量，并保留 tableDdlReviewRequired 和 prePostcheckReviewRequired。原 packageSemanticReviewRequired、plannerOutputReviewRequired、planAdmitted=false 及两项数据库门禁不变。真实固定 CLI 输出未取得，遇到不符应保留证据，不自动放宽或执行迁移。ADR 保持 Proposed。

### 11.6 A9-07c3b1 正式离线规划及范围验收

维护者 Windows 实际运行通过 17/17、Vite+ 748/563 零警告错误、110 份文档及实际固定 CLI 规划，退出码 0。目录 gateway-trust-plan-vnYGIk：基线 46 操作、候选增量 44 操作，增量范围十表、22 索引、12 外键。原生起止指纹保持第十一节批准值；packageFingerprint 为 2f0d0855be29560bf8875c6c3c418e8b2de51743d5dab6377e2355738cff109e，已从控制台报告独立复算一致。该证据不等于原始包语义终审。原始 ops.json、manifest、migration.ts、配对快照及官方输出尚未收到，完整建表正文、检查查询、源码和警告审阅合并为下一次集中审核。

维护者授权将已验收的离线候选源码纳入主线，不授权执行基线、增量迁移或任何真实数据库变更。保留 packageSemanticReviewRequired=true、plannerOutputReviewRequired=true、tableDdlReviewRequired=true、prePostcheckReviewRequired=true、planAdmitted=false 和两项数据库门禁，后续隔离 Lab 与生产许可仍独立。ADR 保持 Proposed。

### 11.7 A9-07c3b1 实际迁移包集中语义终审

已取得维护者上传的同次 gateway-trust-plan-vnYGIk.zip（SHA-256：767a7f84e24143cd81c0a5ca50f6c2d14b77ad6a98f181783c3c783061946c0a）。十九个实际文件，ZIP CRC 全部通过，无重复路径；两原始契约 JSON 字节指纹及配对快照完整对象一致，移除十个新增对象后原存储命名空间完整相等，新增表语义摘要仍为 e80915ce7498a89ee3c4c5e3c94ef533b374d6edd0844c030074f571fe0a6bb5。两条边的五类文件摘要、原生双部分 migrationHash、两个官方输出及 packageFingerprint 均从实际字节或原生算法独立复算，与报告一致。两份原始声明及快照声明的 storage/execution/profile 哈希标识一致；去注释及空白后的声明文本相等，不代表已执行 TypeScript 类型检查。

协作环境使用 Python 标准库独立从已批准契约生成期望 SQL 及迁移源码词法序列，不导入或执行生成的 migration.ts。两条边 90/90 操作完整匹配：基线 46（1 个 Schema、12 表、20 索引、13 外键）；增量 44（10 表、22 索引、12 外键）。全部 22 表、173 列、22 主键和 82 CHECK 精确 DDL 匹配，字段类型、长度、精度、空值、原表默认值及表达式均无漂移；42 索引和 25 外键的列顺序、唯一性、引用对象和动作与各自契约一致。外键依赖先于引用建立。两份 TypeScript 完整词法序列（基线 4648、增量 4737 个词法单元，忽略注释、空白和尾逗号）与独立生成结果一致，未见额外调用。两个官方输出零诊断、appliedStatements 为空，SQL 预览逐条与 ops.json 相等；输出内建议的 Apply the migration 命令不属于已批准操作。

全部 178 个实际 precheck/postcheck 的查询、参数和 expectation 与独立期望一致。注意建表 postcheck 只确认表关系存在，不能证明列、主键或 CHECK 的实际目录语义；基线 Schema 操作无前后检查，基线包始终仅供本地迁移图装配，不执行。索引和外键 postcheck 核对定义及动作，但不能替代真实库完整目录、权限及事务复验。c3b1 本次实际离线产物语义审核关闭，不重跑同一包；原生成报告的待审核字段保持原样，独立审核结论不改写报告，不令 planAdmitted=true。c3b2 隔离 Lab 身份、基准与 ACL 核查及 c3c/c3d 操作仍未获准，不连接数据库，不修改标记、角色或生产门禁。

### 11.8 A9-07c3b2 · 隔离数据库目标及只读准入实施方案（2026-12-09）

依据维护者 RC-20261209-01 的生产研发优先级，恢复本 ADR 既有工作线。本阶段只证明权威事务开发所依赖的目标数据库、已审阅基准及权限边界，不增加工业协议模拟器，也不重复 c3b1 已完成的离线包审核。设计初稿以 `fb63371a14dbc38b9e67c545e6a73e8af6dd72e5` 为基线独立开展；路线治理 PR #305 已 Squash 合入 main `e2d94322cb46e23e356d9ec4660b2b17d172ac7f`，本分支同步该基线并保留双方文档，不引入未验收的 PR #303/#304/#306 代码。

#### 11.8.1 固定隔离目标（待维护者批准）

| 项目                | 候选约束                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker Compose 项目 | `adui-scada-gateway-trust-lab`，独立于正式七服务项目                                                                                                                                                                |
| PostgreSQL 容器     | `adui-scada-gateway-trust-postgres`，固定自有标签及容器身份                                                                                                                                                         |
| 独占网络与数据卷    | `adui-scada-gateway-trust-net`、`adui-scada-gateway-trust-data`；独立 internal 网络与非 external 新卷，无其他项目挂载                                                                                               |
| 数据库              | `adui_scada_gateway_trust_lab`；只允许本库与 PostgreSQL 初始系统库，不复制业务、身份、审计或 Keycloak 数据                                                                                                          |
| 版本与镜像          | 以此前实测 PG 19.0（server_version_num=190000）为首选基线；实际官方镜像平台、manifest digest、image ID 和可用性须单独核实后锁定，禁止以 latest 或未经核实的 digest 运行                                             |
| 连接方式            | 不发布宿主端口；目录取证候选为受控 Docker exec 的 psql 非交互模式，使用固定容器 ID、固定库/角色、无 Shell、标准输入传入固定查询。需要原生 Prisma 严格验证时使用独立同网一次性受控验证进程，不调用宿主正式业务库配置 |
| 凭据                | 独立随机秘密、仅本地 Git 忽略目录或受控挂载；不得继承根环境业务 URL、Keycloak 密码、历史卷、生产凭据或任意用户连接参数                                                                                              |
| 安装身份            | `adui_scada_gateway_lab_owner`，仅隔离集群安装与受控目录审核，绝不装配至 Server/Gateway                                                                                                                             |
| 只读检查身份        | `adui_scada_gateway_lab_inspector`，LOGIN、NOINHERIT、NOSUPERUSER、NOCREATEDB、NOCREATEROLE、NOREPLICATION、NOBYPASSRLS；不拥有数据库、Schema、业务表、函数或默认权限，不得成为安装身份或未来运行角色成员           |

以上名称为本次待批准的实施选型，不是现有资源或创建授权。现有 `deploy/docker/compose.yaml`、`adui_scada`、`adui_scada_keycloak`、宿主 15432 及 `freshConnection` 专用正式业务库白名单保持原样；不得通过扩展白名单、复制正式连接 URL 或把库名改为候选名来复用正式初始化入口。先确认独立资源不存在或属于本次已批准创建记录，任何同名未知资源、非本机 Docker context、共享网络/卷、已发布端口、未知容器 ID 或镜像不一致均拒绝，不自动接管或删除。

#### 11.8.2 独立基准与权限职责

基准严格复用 [十二表 Contract](../../apps/server/prisma/contract.prisma)、[119 条初始中文注释](../../apps/server/prisma/initial-comments.sql) 及已审阅的原生指纹 `9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436`，不包含十张可信采集候选表。已审核基线迁移包仅供离线图装配，不能因本节而成为实际初始化命令。独立空库准备须另行批准，先确认目标身份并使用实际固定原生工具能力设计合法的十二表初始化及标记生成，禁止直接写入 marker、运行已有业务库初始化入口或应用未经授权的迁移。完成基准后保留实际目录、原生严格校验、注释、身份、ACL 及空数据的独立证据；初始化失败保留现场，不重试、不清卷。

只读检查身份候选只获得目标库 CONNECT、必要 Schema USAGE、marker 的 space/core_hash 两列 SELECT 及精确集群身份函数 EXECUTE；实际授予对象、授权者、有效 PUBLIC 权限和角色设置须先逐项评审。不得授予业务表 SELECT、INSERT、UPDATE、DELETE、TRUNCATE、REFERENCES、TRIGGER、MAINTAIN、列权限、数据库 CREATE/TEMP、Schema CREATE、广泛监控角色或 grant option。系统目录公开读取与安装身份专用敏感目录检查分离：安装身份只在隔离库的固定只读事务内核验密码存在性布尔值、全集群角色、默认 ACL 和所有者证据，不返回 pg_authid 密码字段、业务行或任意 SQL；只读检查身份另行验证真实有效权限和集群/marker 查询，不能以管理员查询模拟低权限会话。四个已定义的 `adui_scada_gateway_owner`、`adui_scada_gateway_admin`、`adui_scada_gateway_ingest`、`adui_scada_gateway_reader` 在基准阶段均应不存在；它们仍是后续 NOLOGIN 职责候选，当前没有授权清单或运行身份。

#### 11.8.3 真实只读核查的最小检查矩阵

复用 [既有角色目录核查](../../scripts/docker-db-role-review.mjs)、[B4 权限审核](../../scripts/docker-db-role-b4-permission-review.mjs) 和 [原生事务边界](../../apps/server/src/database/prisma8-read-transaction.ts) 的经验，不调用其绑定正式业务库的入口，也不改其数据库名、角色名或允许清单。检查器设计分为固定宿主身份核查、安装身份目录证据、独立低权限事务和固定证据汇总四个部分。实际执行入口尚未实现。

- 宿主：检查本机 Docker context、资源 ID/标签/镜像/挂载/网络/无发布端口，登记固定集群 systemIdentifier；命令前后匹配同一资源。不仅凭容器名称或自报 JSON 判定归属。
- 事务：两种身份各自新建一条连接并使用 REPEATABLE READ READ ONLY，固定短 statement/lock timeout 和 UTC、UTF8、standard_conforming_strings=on；search_path 明确限定 pg_catalog，所有 public、prisma_contract 对象均全限定引用。前后核对 session_user=current_user、数据库、版本、集群 ID、非恢复状态、实际只读和隔离级别、search_path、原生标记及角色状态；必须收到 ROLLBACK 与连接关闭确认。两身份的快照不是同一原子快照，要求独立维护窗口、首尾证据一致，不能声称消除全部外部并发。
- 基准：按已审核十二表完整集合逐项核对 85 列、12 个有序主键、36 CHECK、20 非主键索引、13 外键、119 注释及原生严格存储校验；数量只作补充证据。核对字段类型、长度、空值、默认值、约束表达式及 validated 状态、索引列序/唯一性/有效性、外键列序和动作、表与索引所有者。只允许实际官方已审核的 marker 结构、系统对象及业务对象；新增十表、额外用户 Schema、未批准触发器、RLS/策略、例程、扩展、FDW、发布/订阅或序列均按未批准漂移处理。不得仅凭 marker 或表数放行。
- 目录与权限：使用 pg_catalog 的 pg_database、pg_roles、pg_auth_members、pg_db_role_setting、pg_namespace、pg_class、pg_attribute、pg_constraint、pg_index、pg_proc、pg_default_acl、pg_shdepend 等固定目录查询；保留完整对象身份与引用，检查所有者、角色成员及 ADMIN/INHERIT/SET、隐式 PUBLIC、直接及有效权限、列级权限、默认授权、跨库 CONNECT/CREATE/TEMP、grant option 与角色依赖。ACL 为 NULL 时按对象类型 acldefault 展开，显式空 ACL 不替换为默认权限。不同 relkind 使用 CASE 或独立查询调用类型正确的权限函数，避免已发生的 42809；不得读取任意函数体、订阅连接串、密码哈希或业务数据。
- 负向：错误容器/集群/库/角色、同名异物、marker 缺失/重复/漂移、主从、可写事务、基准对象定义漂移、未知或重复目录项、候选表/角色提前出现、所有者/成员/PUBLIC/默认 ACL/有效列权限或跨库权限异常、前后漂移、查询超时、回滚/关闭未确认均固定脱敏拒绝，不自动重试。低权限实际连接必须证明允许的读取成功、有效写权限不存在；不得为了测试真实拒绝而向正式库或未授权目标发出 DML。

#### 11.8.4 证据与下一步准入

候选汇总报告采用版本化确定性结构，绑定已审核源、实际离线增量包指纹 `2f0d0855be29560bf8875c6c3c418e8b2de51743d5dab6377e2355738cff109e`、目标资源 ID/镜像 digest/集群身份、实际基准语义、角色及直接/有效权限、两次事务边界和回收证据。只从实际固定查询生成，不接受操作者提交的任意目录 JSON 或任意预期哈希作为权威。原始稳定排序及 SHA-256 的规范化方案需实现时明确版本；指纹不等于签名、权限或批准。公开报告仅固定状态、检查类别、计数、批准对象摘要、失败阶段，不输出秘密、连接 URL、业务行、完整原始异常或未经审阅的对象名称。

c3b2 成功最多证明本次独立基准只读目录和权限审核通过；仍保持 `planAdmitted=false`、`databaseWriteAdmitted=false`、`productionAdmitted=false`。c3c 在独立授权后才能对同一确认目标实施真实 DDL/ACL 回滚，c3d 持久化另行批准；c4/c5 继续权威事务、并发与未知提交恢复，d/e/f 继续机器身份与可信上行。本节不批准新增数据库资源、连接、角色、迁移、证书、监听、生产部署或设备操作。

本轮实际交付为具体隔离目标和核查矩阵的 Proposed 设计，不包含可执行数据库工具。协作已读取当前路线、ADR-0080、相关现有基准/角色/事务实现和错误复盘相关原文；错误复盘全文虽已获取，尚未逐段读完，按 AGENTS.md 不开始编写或修改代码。真实镜像 digest、容器和数据库均未取得，未执行实际连接、目录、DDL、ACL、Vite+ 或正式文档命令。

#### 11.8.5 固定宿主身份核验实现候选

维护者本机 `desktop-linux`、`linux/x86_64`、PostgreSQL 19.0-trixie OCI index `sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e` 与 AMD64 manifest `sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e` 已由实际清单查询核对，同名容器、网络、卷当时为空；证据见 [PR #307 维护者日志登记](https://github.com/adui-studio/adui-scada/pull/307#issuecomment-7543784053)。固定平台镜像配置摘要 `sha256:d4bc84774caeb69f85d1453368c340824392d6ca9bca20ba8594b7f47ffa39e2`、数据卷目标 `/var/lib/postgresql`（PGDATA `/var/lib/postgresql/19/docker`）来自 [官方镜像目录](https://github.com/docker-library/repo-info/blob/master/repos/postgres/remote/19.0-trixie.md)，不是本机实际镜像 ID；本批实际本地拉取或 inspect 未执行。

新增 `scripts/gateway-trust-db-host.mjs`，复用既有 Windows 本机 Docker Runner，固定镜像引用为 AMD64 manifest digest，区分传统配置 ID 与 containerd 平台描述符 ID，不自动拉取或接受 index ID 代替实际平台。新建前分别按固定名称和 Compose 项目标签查询容器、网络、卷，检查本地固定镜像与前后证据；已有运行态核验仅作为未来受控创建入口的内部函数，要求实际完整容器、网络 ID、卷创建时间及镜像 ID，核对固定 Compose 标签、独立 internal bridge、唯一网络成员、无端口发布、无特权/附加能力及设备、唯一独占本地卷与 `/var/lib/postgresql` 实际挂载；两次目录严格一致后按固定 UTF-16 键序规范化实际投影并计算 SHA-256。公开报告不返回外部目录原文、路径、凭据。没有创建记录的同名资源一律拒绝，不支持操作者通过 CLI 传入 ID 或 JSON 接管已有目标。宿主取证不等于原子资源锁、实际数据库身份/权限、安全签名或操作授权，须由后续受控创建流程生成可信记录并在真实操作前后复核。

报告版本 1 为宿主子证据，`GATEWAY_TRUST_HOST_PREFLIGHT_PASS` 与 `GATEWAY_TRUST_PREPARED_HOST_VERIFIED` 仅表示对应宿主检查通过。独立准备流程仍须另行授权、生成实际创建记录；当前候选未装配该流程。实际 Docker CLI、PostgreSQL、Windows 固定 Node/pnpm/Vite+、全仓中文、配置和文档检查尚未执行；新增质量链只运行离线专项，实际宿主预检入口保持独立。`databaseAccessed=false`、`databaseWritten=false`、`databaseAdmissionPassed=false`、`planAdmitted=false`、`databaseWriteAdmitted=false`、`productionAdmitted=false`。没有创建/删除资源、DDL/DML、数据库连接、权限变更或生产部署；尚未实现独立基准安装、两种真实身份事务、完整目录与 ACL 核查，不关闭 c3b2，不重新审核已验收 c3b1。

#### 11.8.6 固定双身份只读事务边界实现候选

新增 `scripts/gateway-trust-db-boundary.mjs`，复用宿主模块固定数据库与角色，不增加依赖或真实连接入口。内部连接工厂依次提供安装、检查两个独立连接；固定 REPEATABLE READ READ ONLY、statement/idle timeout 5s、lock timeout 1s、UTC、pg_catalog search_path、UTF8 及 standard_conforming_strings。每个连接前后核对固定库名、实际集群 ID、版本、角色、主从、后端 PID、只读设置及唯一 app marker（原十二表存储指纹）；检查角色须无高权限及成员关系、不是数据库所有者，四个未来采集角色不得提前出现。检查角色仅允许目标库 CONNECT，四库完整集合、跨库连接、CREATE/TEMP 与授权选项异常拒绝。安装角色的属性与成员状态仅检查布尔形状及事务内一致性，不据此宣称安装身份完整权限审核。两次读取的标量身份快照独立复制；查询或命令标签异常仍尝试 ROLLBACK 与独立关闭，错误脱敏并汇总，首个身份未完成不进入下一身份，无 COMMIT、重试或任意 SQL。

协作 Linux Node.js 22.16.0 实际执行两份新增 MJS 的 node --check，并联合 `node --test scripts/gateway-trust-db-boundary.cases.mjs scripts/gateway-trust-db-host.cases.mjs`：23/23（新增边界 12/12、宿主 11/11），零失败/取消/跳过，114.395675ms。覆盖固定连接与事务命令、身份与权限负例、marker 缺失/重复、后置漂移及共享行对象、打开/查询/回滚/关闭故障与诊断脱敏。新增代码 Git Blob `b5d74f0b7475310f0c080fda3c54f1d60c97bfe8`、测试 `1685956dd9ddfe471124961f1b37330988710bbf` 与本地实际测试文件一致。测试使用连接与 Docker 替身，不是真实 PostgreSQL 查询。两份新增文件按仓库中文扫描主要规则局部核对无问题；TypeScript 5.8.3 局部 checkJs 在补充 Node 类型路径后仅报原宿主模块未恢复的 Docker Runner 动态导入，不能视为正式类型检查。正式 Vite+、全仓中文、配置和文档检查未执行。

本增量仅实现边界子模块，尚未绑定真实创建记录、宿主首尾复核、真实连接传输和打开/关闭硬截止，未完成十二表逐对象结构、完整 ACL、所有权、默认权限、原生严格校验或空数据核验。内部子报告的 `baselineCatalogVerified`、`baselineAclVerified`、`databaseAdmissionPassed`、`planAdmitted`、`databaseWriteAdmitted`、`productionAdmitted` 均为 false；不将替身子报告当作实际数据库证据。无资源创建、数据库连接、DDL/DML、授权或工业现场操作，不关闭 c3b2，不重复已验收 c3b1。

#### 11.8.7 十二表物理目录及选定 ACL 核查候选

新增 `scripts/gateway-trust-db-catalog.mjs` 并接入既有双身份只读事务；不新增真实连接、CLI 或依赖。固定十二表和 85 个物理列逐名与既有 B4 审阅清单一致。两身份各自在事务前后读取四库直接 ACL、两个用户 Schema、十二表及 marker 关系、物理列和固定 pg_control_system 函数。检查角色的有效权限分别由安装身份按固定角色查询、检查身份按 current_user 查询；不允许整表访问、业务列访问、CREATE、TEMP、跨库 CONNECT、额外授权或授权选项。仅允许固定目标库 CONNECT、两个 Schema USAGE、marker 的 space/core_hash 列 SELECT 与固定控制函数 EXECUTE；ACL 仅允许所有者自身及上述明确的检查角色授权，不接受 PUBLIC 或第三方授予。NULL 使用对应对象 acldefault 展开，显式空 ACL 不替换，表/列权限函数以 relkind CASE 保护。具体权限安装仍需真实目标审核和独立授权；不输出授权 SQL。

安装身份单独检查两固定自定义角色具有密码（仅布尔值）、无默认 ACL/角色设置、未批准例程/触发器/策略/FDW/发布订阅/扩展或删除列。共同目录证据按标量键序与行序规范化为 SHA-256 指纹，立即复制查询结果，事务内及两身份间必须一致；ROLLBACK 与关闭确认保持原门禁。指纹仅绑定本轮投影，不是完整目录、ACL、原生存储签名或并发锁。marker 其他列暂仅要求唯一且检查身份无权限，并纳入指纹；尚未证明其完整固定定义。索引、PK/CHECK/FK 的精确语义、注释、角色共享依赖、系统对象 ACL、实际原生严格验证和空数据仍未完成。候选的无额外角色设置及 PUBLIC 授权规则是待真实隔离基准核验的严格条件，不能据此自动改变现有数据库。

本轮 Linux Node.js 22.16.0 实际运行三份修改/新增 MJS 的 node --check 通过，宿主 11/11、事务和目录 16/16，共 27/27，零失败/取消/跳过（390.932275ms）。新增四项含 17 个目录/ACL 负例、11 个安装身份守卫负例、行序及双身份漂移和 CASE/ACL SQL 结构检查。实测目录 Blob `f8b70f7dbb8d901ad25533501b7c12b8fbb0735a`、事务 `d38410752cd58d356aff9b21230cbd9535cea66d`、测试 `f3549c08c1fc107cdeba50dbd339ab2a66257ab5` 与远端候选一致。首轮 SELECT 后换行导致旧测试断言失败，修正断言并复跑；局部 checkJs 对 owner 字段收窄后仅报未恢复的 Docker Runner 动态导入缺失，未通过正式类型检查，见 E-256。PostgreSQL 权限函数与默认 ACL 参考 [官方文档](https://www.postgresql.org/docs/18/functions-info.html)，实际固定 PG19 SQL 未运行。错误复盘已重新获取全文并按本次 ACL、事务与类型相关条目核对；本轮未重新逐段通读，承接上轮同一 PR 的连续工作。

子报告增加 physicalInventoryChecked、selectedAclChecked、ownerCatalogGuardChecked 与 catalogFingerprint，完整 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 仍 false。未连接数据库、创建资源、执行 DDL/DML 或改变权限。Windows Vite+、全仓中文、共享配置、文档与真实 Docker/数据库验收待完成，不关闭 c3b2。

#### 11.8.8 十二表基准定义及注释核查候选

本轮将固定十二表契约和 119 条初始注释源分别绑定 SHA-256，在既有两身份只读事务内前后复核。新增 85 列物理类型、typmod、空值及固定数据库默认值核查（77 个非空列，11 个数据库默认值；运行时生成规则不当作数据库默认值）、12 个主键、36 个 CHECK、13 个外键、32 个物理索引（含主键索引）及 119 条注释的逐项候选检查。包含 PostgreSQL 19 的 NOT NULL 目录约束、约束生效状态、索引列序和排序规则；目录查询拒绝缺失、重复、额外或语义变化。固定有限默认值与原生表达式表示仍须真实 PG19 核验；不把替身结果当作实际数据库证据。

本轮实际取得固定基准源，在协作 V8 中执行候选纯解析函数，得到 61 项 PK/CHECK/FK、32 索引、119 注释、85 列；非空 77、数据库默认值 11（bigint-zero 2、now 8、active 1），并验证改坏模型名、默认值会拒绝。协作 Linux Node.js 22.16.0 对与候选片段 FNV-1a 校验一致的列解析、精确行比较及规范排序函数，执行两份片段语法检查及四项独立 node:test，4/4（126.49262ms），覆盖正常映射、非法默认值、缺失/重复、字段漂移及有序数组；使用独立合成输入，不是完整仓库回归。四份候选在移除 ESM 导入导出并替换 import.meta.url 后通过 V8 语法解析，不冒称完整 MJS 的 Node 检查。原两套专项预计 31 项（宿主 11、事务 20）；完整 Node 专项、Windows Vite+、全仓中文/配置/文档检查和实际 PostgreSQL 查询均未执行。协作环境无法解析 GitHub 域名，未完整克隆仓库；错误复盘重新获取全文并按相关条目核对，未逐段重新通读。

继续在 PR #308 集中开发，不新增依赖、不改变正式 Provider、迁移包、生产准入或路线。marker 完整定义、角色共享依赖、系统 ACL、独立基准准备、真实连接、原生严格核验和空数据证据仍待完成；baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。未执行数据库连接、DDL/DML、创建资源、授权或现场操作；不要求维护者本轮单独验收，不合并。

#### 11.8.9 原生标记与角色共享依赖、选定系统 ACL 核查候选

固定 Prisma PostgreSQL Provider RC25 的 [control-bootstrap.ts](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/3-targets/postgres/1-target/src/contract-free/control-bootstrap.ts) 中签名标记 DDL：九个物理列（space、core_hash、profile_hash、contract_json、canonical_version、updated_at、app_tag、meta、invariants）、space 主键及唯一有效 B-tree 索引、非空/类型/默认值和数组维度。meta 按 DDL 为非空 jsonb（不能以运行时可空读写类型替代 DDL），invariants 为非空 text[]；space 默认 app，updated_at 默认 now()，meta 与 invariants 分别为空对象和空数组默认值。候选只允许 marker 表，不允许提前引入 ledger/contract/序列；先完成 marker 目录和 ACL 核对，再读取固定 space/core_hash 两列，拒绝同名异物、额外字段和约束/索引定义漂移。标记中 profile、meta 策略、contract_json 内容的实际完整核验仍需合法原生基准及明确政策证据，不读取其原始数据、不直接改写 marker。

依据固定 PostgreSQL 19.0 [pg_authid.dat](https://github.com/postgres/postgres/blob/REL_19_0/src/include/catalog/pg_authid.dat)、[pg_auth_members.dat](https://github.com/postgres/postgres/blob/REL_19_0/src/include/catalog/pg_auth_members.dat) 和 [pg_auth_members.h](https://github.com/postgres/postgres/blob/REL_19_0/src/include/catalog/pg_auth_members.h)，安装身份须为 OID 10 的固定初始化角色且拥有预期角色属性；两种身份核验全集群恰有三项预定义 pg_monitor 成员关系（无 ADMIN、有 INHERIT/SET，授权者为安装角色）。两身份查询 [pg_shdepend](https://www.postgresql.org/docs/19/catalog-pg-shdepend.html) 的全部检查角色依赖，按 dbid、目录、对象及子对象号分类，只允许目标库 CONNECT、两个 Schema、marker 两列、固定 pg_control_system 函数对应的六项 ACL 依赖；其他库、未知对象、OWNER/INITACL/POLICY、重复或遗漏均拒绝。引用 pg_authid 的 regclass 仅用于目录标识，不读取其敏感行。固定初始化角色属于 pinned role，不能靠缺少共享依赖证明其所有权完整，仍核验明确的对象所有者与角色属性。

安装身份另在前后只读查询中，将当前库系统 Schema、关系、列、例程、类型、语言的 ACL 与 [pg_init_privs](https://www.postgresql.org/docs/19/catalog-pg-init-privs.html) 或对象默认 ACL 展开后的授权集合进行双向 EXCEPT ALL 比较；保留 NULL 与显式空 ACL 差异，固定控制函数的明确额外授权继续由既有单独查询核对。不输出原始 ACL、未知对象名、密码或业务数据。该检查仅为当前库选定系统目录的初始 ACL 差异检测，依赖 initdb/扩展初始目录的真实性，并非独立系统对象金样、全集群 PUBLIC/有效权限证明或系统目录恶意篡改检测；其他 ACL、所有者、系统对象完整清单和实际耗时仍需隔离 PG19 实机审核。

协作环境实际 Node.js v22.16.0，但 git ls-remote 无法解析 GitHub 域名；尝试精确公开 raw 文件读取亦不可用，未恢复完整工作区。使用 GitHub 实际候选 Blob 与固定仓库 PSL/注释原文，在 V8 中适配执行全部 24 项事务回归（ESM 导入及 Node assert/fs/crypto/structuredClone 使用受限适配，SHA-256 标准向量及两个固定源摘要核对通过）；首轮 23/24，修正将目录身份引用误认作敏感表读取的旧断言后 24/24，零失败，见 E-257。最终基准 Blob 相对适配测试版本仅追加中文 JSDoc 元组类型，已逐字验证去掉注释后源码一致。四份代码未执行完整 Node 原生测试/正式 Vite+、全仓中文、配置、文档及真实 PostgreSQL SQL。现有两组原生专项预计 35 项（宿主 11、事务 24），本轮不另行要求维护者立即执行。错误复盘全文已重新取得并核对相关原文，但未逐段重新通读。

新增内部子报告 markerDefinitionChecked、inspectorSharedDependenciesChecked、clusterMembershipsChecked、selectedSystemAclChecked；完整 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均保持 false。不新增依赖、连接入口或数据库操作，不创建资源、不连接数据库、不执行 DDL/DML、不改变授权、不切换 Provider。继续 A9-07c3b2 原 PR #308；独立基准准备、真实连接的硬期限与资源回收、完整 marker 政策、原生严格校验、空数据和真实 ACL 证据仍未完成。

#### 11.8.10 固定持续连接装配及空数据核查候选

新增 gateway-trust-db-psql.mjs，复用原双身份事务，按角色从既有固定 SQL 构造精确白名单。使用同一 psql 子进程连续收发 BEGIN、SET LOCAL、SELECT 和 ROLLBACK；禁止额外 SQL、同时在途请求、Shell、TTY、自动重试与用户连接参数。每个 SELECT 由固定 SQL 包装为 row_to_json 单列输出，以随机会话 nonce 加递增序号及 psql 的 SQLSTATE/ROW_COUNT 完成帧校验；非 SELECT 保留实际 psql 输出的命令标签，SELECT 标签来自固定语句及已核验结果帧，不声称取得 libpq 原始 SELECT CommandComplete。依据固定 PG19 [common.c](https://github.com/postgres/postgres/blob/REL_19_0/src/bin/psql/common.c)、[mainloop.c](https://github.com/postgres/postgres/blob/REL_19_0/src/bin/psql/mainloop.c) 与 [startup.c](https://github.com/postgres/postgres/blob/REL_19_0/src/bin/psql/startup.c) 的输出、SQLSTATE、ROW_COUNT 与启动选项实现，不使用 quiet 隐藏命令标签。原生 psql 输出形态仍待实际固定镜像验证。握手与单查询各 8 秒、关闭及强制终止确认各 3 秒、每帧 1 MiB / 1685 行上限，严格 UTF-8、命令标签、行数及 JSON 行对象核对；stderr、提前退出、超时、超限、格式异常均固定中文诊断且尝试终止，仅正常 close 事件、退出 0、无信号/异常才接受进程关闭。原始输出与异常不写日志。内部测试可收紧而不可扩大预算。

新增内部 verifyPreparedGatewayTrustDbReadBoundaries：由未来受控创建流程提供实际资源/集群记录，宿主首次、每次打开及成功/失败后独立复核固定指纹，发现变化拒绝并保留失败阶段；同一 Windows 本机 Docker Runner 新增管道启动端口，绑定原已核验命名管道，清除连接覆盖与业务/PG 环境变量。固定完整容器 ID，直接执行容器内 /usr/bin/env -i 与 /usr/lib/postgresql/19/bin/psql，固定操作系统 postgres、127.0.0.1:5432、数据库名、两独立数据库角色、只读会话初始设置；仅传固定角色专用 /run/adui-scada-gateway-trust/*.pgpass 路径，不传明文口令、URL，不继承正式业务凭据。该路径、权限及 SCRAM/pg_hba、容器内程序可用性尚待独立准备和实机核验；当前无创建者、凭据文件或对外 CLI，不接受操作者 JSON。宿主 CLI 正常退出与远端 psql/数据库后端已消失分别证明：汇总 transportProcessesClosed=true 只表示本机传输端口正常关闭，connectionsClosed=false、databaseBackendsReclaimed=false，强制终止绝不作为正常关闭或真实准入证据。

安装身份在已核验目录及权限之后，事务内前后以固定十二表的 NOT EXISTS (SELECT 1 FROM ONLY public.固定表) 核对空数据；只返回固定表名及布尔值，拒绝任何非空、缺失、额外、重复或异常字段；检查身份仍无业务表读取权限。ownerEmptyDataChecked 只表示对应内部检查完成，不是实库空数据验收。独立基准准备下一步复用已验收正式业务库使用的固定原生能力（db update --dry-run、空库及实际资源二次核验、原生初始化、119 条注释、db verify --strict），但需单独配置与实际目标授权、原生输出语义/marker 政策评审、一次性创建记录、秘密租约及后端回收证明；不修改或调用绑定正式业务库的初始化入口，不直接写 marker，不擅自应用离线迁移包。

协作 Linux Node.js 22.16.0 实际执行两份新增 psql MJS 的 node --check 和 node --test scripts/gateway-trust-db-psql.cases.mjs：7/7、0 失败/取消/跳过（1003.086249ms），使用真实 Node 子进程与 STDIN/STDOUT/STDERR 管道模拟 psql 帧，覆盖 UTF-8 分片、固定命令/参数、打开及查询超时、提前退出、坏标签/SQLSTATE/行数/JSON/编码、输出超限、并发拒绝、关闭超时及资源回收。TypeScript 5.8.3 对两份新增文件局部 checkJs 退出 0；新代码及测试 Git Blob 分别 e34d55b80e432643c1e0a47b02ea65103b34291b、8555d1295866fb0d7f479b2436f36d69808a6fbd，已与本机实际测试字节核对一致。协作环境无法解析 github.com、无 Docker/psql/pnpm/Vite+，未完整克隆；实际远端候选原文及固定源摘要在 V8 适配执行事务 25/25、宿主 12/12（宿主原 1 项真实子进程测试未运行），37 项通过、零失败，使用有限 Node 内置替身，不是原生完整套件；包含 SQL 白名单与实际事务语句集合对照、空数据负例、连接前失败/后置宿主漂移。现有 test:gateway:trust:boundary 已包含新增 psql 套件，ready 复用该入口；正式累计专项预计 45 项（宿主 13、事务 25、psql 7）。未执行完整 Node 套件、共享 Docker Runner 正式回归、Windows Vite+、全仓中文、配置、文档或真实 PostgreSQL 查询。错误复盘全文已重新取得并核对相关条目，未逐段重新通读。

保留 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 全部 false。未创建/删除实际资源、拉取镜像、连接数据库、执行 DDL/DML、改变权限、启用生产或设备写入；不增加依赖，不改变路线，不创建新 PR，不合并。集中验收仍待准备编排、固定认证、完整 marker 政策、实际原生严格核验与真实后端回收完成。

#### 11.8.11 独占资源登记与两角色独立凭据租约候选

新增宿主内部 reserveGatewayTrustDbResources / verifyGatewayTrustDbReservation，沿用固定镜像与本机 Docker 预检。先确认项目标签及名称对应容器、网络、卷全部不存在，再生成本进程随机 128 位创建标签，仅按固定命令创建 internal IPv4 bridge 网络和 local 数据卷；创建网络后双次确认完整 ID、标签、驱动、隔离属性、唯一成员为空及镜像身份，再创建卷。实际读取卷创建时间、固定名称、标签、驱动、选项、挂载点及无容器引用；双次目录一致，核对网络/镜像前后不变后生成 SHA-256 指纹与冻结记录，通过 WeakMap 绑定原 run 端口。后续容器创建前只接受本进程生成的同一记录对象，拒绝复制、JSON 恢复、切换端口、未知或同名资源及后置漂移。创建结果未知或中途失败均停止，保留实际资源，不自动重试、接管、启动或删除；当前尚无真实准备 CLI，不创建容器，不把未挂载卷当作已通过物理空卷或空库证明，不声称解决同用户恶意并发或提供 Docker 原子锁。

新增 gateway-trust-db-secrets.mjs 和独立可信采集 Windows NTFS 守卫，复用现有 PowerShell 固定本机磁盘/重解析点/所有者及当前用户与 SYSTEM ACL 核查，不放宽 MQTT 或 Sparkplug 文件契约。秘密目录随机、仅 owner.password 和 inspector.password 两个文件，独占创建、先保护目录并核对全部空文件后才生成两个独立 32 字节随机口令（43 字符 Base64url），通过原句柄写入、精确回读、身份/硬链接/长度/内容摘要校验。写入后及每次受控使用前后再次调用固定 file-current 动作只读核对目录和文件 ACL 与 43 字节长度；不向外返回路径、口令或摘要，内部 withPassword 仅传临时 Buffer 给固定角色消费者，拒绝并发与使用中回收，完成或异常时清零本次读取缓冲；消费者仍须由后续受控传输实现硬期限，不能保证其不复制口令。回收按实际目录/文件 dev、ino 和单硬链接身份，仅删除本次已登记文件及空目录，未知对象或替换对象不得删除，失败保留现场并固定脱敏诊断。逻辑删除与缓冲清零不等于安全擦除，不抵御本机管理员、同用户恶意竞态、外部复制、备份或进程强制终止。真实入口仅允许 Windows 本机 NTFS，不以 POSIX 文件模式代替 ACL。尚未实现容器内引导凭据文件传输、SCRAM/pg_hba、两角色 pgpass 装配、真实认证、实际集群 ID 记录或原生初始化。

协作 Linux Node.js 22.16.0 对两份独立凭据 MJS 实际 node --check 通过，node --test scripts/gateway-trust-db-secrets.cases.mjs 最终 8/8、零失败/取消/跳过（86.316611ms），使用真实临时文件、随机数、读写缓冲及硬链接/替换操作和受控权限替身；两份实际测试文件 Git Blob 3dc08b6b07516383631b6186c3162b635cdfa3bc、9b6d07a8b06e8aba1ce41bb89eae1a7c89824bfd 与远端一致。使用最终候选源码在 V8 适配执行资源 6/6 和 NTFS 3/3，共 9 项零失败；随机数、摘要、Node 断言、Buffer 编码及 win32 路径使用受限替身，未运行 Docker 或 PowerShell。既有 MQTT、Sparkplug 的生成 ACL 脚本按原字符串与候选逐字比较一致。没有将适配执行当作完整 Node 测试或真实 Windows ACL 证明。扩展原 test:gateway:trust:host 入口包含三组新增测试；同步 config:check 的宿主及上轮遗漏的事务入口精确命令断言，静态确认与 package.json 一致（E-258），未实际运行正式 config:check。累计正式可信数据库专项预计 62 项（宿主 13、资源 6、凭据 8、NTFS 3、事务 25、psql 7）。协作环境仍无法解析 GitHub 克隆，未执行完整 Node、真实 Windows ACL、Docker、PostgreSQL、Vite+、全仓中文及文档检查；错误复盘已重新取得全文并核对适用原文，未逐段重新通读。

本轮仅编写及验证独占资源创建子模块与独立凭据租约，未连接 Docker 或创建、删除实际容器/网络/数据卷，未执行数据库连接、DDL/DML、授权、原生 Prisma 初始化或生产操作。继续原 A9-07c3b2 / PR #308 Draft；正式业务库初始化入口、正式 Provider、固定离线迁移包、生产权限和计划均不改变。后续须绑定本次资源记录完成固定容器创建、引导凭据与真实集群记录、独立空库 23 类核查、原生预览/初始化及中文注释、固定 ACL 与严格验证、两身份回归及真实后端回收。baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 继续 false。操作须独立授权，不因代码提交或替身测试视为资源创建许可。

#### 11.8.12 固定停止态容器及 SCRAM 引导候选

新增 createStoppedGatewayTrustDbContainer / verifyStoppedGatewayTrustDbContainer，在原资源登记及双次复核基础上，消费同进程同 run 端口的一次性网络/卷记录，使用固定 AMD64 manifest、--pull never、固定网络 ID、项目/服务/本次创建标签、本地数据卷及 volume-nocopy、唯一非持久凭据 tmpfs 创建停止态容器。显式限制 0:0 初始用户、STDIN、无 TTY、无端口发布、无额外 bind/设备/权限、no-new-privileges=true、无重启、log-driver=none、固定 env -i 引导命令；不传任何口令、连接串、外部 SQL、路径或自定义参数。复核实际返回完整容器 ID、创建标签、created/未启动/零重启、入口及参数、挂载配置与独占引用、网络身份和镜像；对 Docker 停止态尚无实际 endpoint 的目录表示，只接受空网络成员或唯一已登记成员，容器网络设置只能为空或固定网络；不声称这一候选已覆盖运行态。两次快照和原网络/卷/镜像的稳定部分须一致；记录冻结并以 WeakMap 绑定原端口，成功、失败或不确定结果均消费原记录，不重试、不接管、不删除。

新增 gateway-trust-db-bootstrap.mjs 固定引导程序。依据官方镜像 19/trixie [Dockerfile](https://github.com/docker-library/postgres/blob/431640c75318610961eabb6417cd3ea8140c643f/19/trixie/Dockerfile)（postgres UID/GID 999、en_US.utf8、固定程序路径）与 [docker-entrypoint.sh](https://github.com/docker-library/postgres/blob/431640c75318610961eabb6417cd3ea8140c643f/19/trixie/docker-entrypoint.sh) 的初始化语义，本候选不调用默认入口的宽泛 host 授权及 POSTGRES_PASSWORD 导出。固定 env -i Bash 脚本仅作为容器内部受审阅入口，不允许宿主 Shell 或任意用户脚本；先核验空数据卷、内存目录 tmpfs 类型/所有者/0700/空目录（find 失败即停止，不视为目录为空），两次有界 read（每行 20 秒、最多 44 字符）及两个独立 43 字符 Base64url 口令检查通过后才写入固定文件。64 KiB tmpfs 采用 noexec/nosuid/nodev、固定 UID/GID 999，不新增持久秘密卷；四个秘密文件独占创建、0600、postgres 所有，原变量不导出、不回显，清除变量，initdb 仅通过临时 pwfile 创建固定 bootstrap owner，UTF8/en_US.utf8 保持官方镜像默认 locale 选型。initdb 后移除 pwfile；临时服务器固定容器回环 5432、禁用 Unix socket/SSL、SCRAM，HBA 只允许安装身份连接 postgres 维护库，createdb 使用固定维护 pgpass 创建隔离目标库后正常停止临时服务器，移除维护 pgpass 和临时日志，替换为只允许 owner/inspector 连接固定目标库的 IPv4 回环 SCRAM 规则，其他 IPv4/IPv6 及 local 一律拒绝。脚本不创建检查角色或授予权限，检查身份 pgpass 仅是候选装配；最终 GATEWAY_TRUST_BOOTSTRAP_HANDOFF 只是进程交接信号，不能当作 PostgreSQL 启动、认证、空库或准入成功。默认无 Docker 日志驱动，固定脱敏失败标识，不输出原始初始化或服务器日志；是否提供独立脱敏诊断待实机评审。

本轮没有受控 docker start 及附着进程/STDIN 租约桥接，未传输任何真实口令；未执行引导、initdb、createdb 或实际 Docker/PG19。新增 tmpfs 是明确的候选实现决策，不是持久挂载或实际 Windows/Docker 证据。既有运行态宿主门禁的单一持久卷投影未放宽，下一步必须严格装配已登记的固定 tmpfs 与运行态参数核验（不能将任意额外挂载放行），并验证实际 Docker 停止态/运行态字段及 tmpfs 规范化、附着通道生命周期、失败与后端回收、实际 SCRAM 与集群 systemIdentifier、四库及 HBA 证据。当前仅回环连接，原生 Prisma 同网一次性验证进程须另行设计受控目标连接并评审，不因本引导候选而放宽 HBA 或公布端口。随后补齐 23 类空库预检、原生预览/初始化、119 条注释、检查角色/ACL、marker 政策及原生严格验证。

协作 Linux Node.js 22.16.0 实际执行两份新增 MJS node --check、node --test scripts/gateway-trust-db-bootstrap.cases.mjs：5/5、0 失败/取消/跳过（61.914397ms），包含真实 /bin/bash -n，仅解析固定脚本而未执行；TypeScript 5.8.3 对两份新增文件局部 checkJs 退出 0。最终代码 Git Blob b1e88a2c39a89ffb8dedb9ad5d8d80b00ac8aa44、测试 5dd7e91d1486f7db8aa35eb6bf9218a052836f27 与实际本机测试字节一致。最终远端候选资源测试 V8 适配 10/10（含新增停止态四项，Node 随机数、SHA-256 和断言使用受限替身、Docker 替身），零失败；不冒称原生 Node 或真实 Docker 回归。既有 test:gateway:trust:host 与共享配置精确断言同步更新，实际 JSON 与精确字符串一致；ready 沿用该入口，正式累计预计 71 项（宿主 13、资源 10、凭据 8、NTFS 3、引导 5、事务 25、psql 7），Windows 本机 Bash 语法项按平台明确跳过，待固定 Linux 镜像内验证。协作环境无法解析 GitHub 克隆，缺 Docker、psql、pnpm/Vite+；未执行完整 Node、全仓类型、正式 Vite+、Windows ACL、配置、中文及文档门禁。错误复盘全文已取回并核对相关条目，未逐段通读。

保留 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 为 false。只修改候选代码和测试，未创建、启动、停止或删除实际资源，不连接数据库，不执行 DDL/DML、授权或原生 Prisma 初始化，不改正式业务库、Provider、离线包或既定研发路线。继续原 PR #308 Draft，真实资源/数据库操作仍须独立授权。

#### 11.8.13 固定受控启动、凭据传输及运行态宿主核验候选

新增 `gateway-trust-db-start.mjs` 及六项启动传输回归。固定凭据租约在同进程仅消费一次；按 owner、inspector 顺序在受控回调内读取两份独立 43 字节 Base64url 口令，拒绝格式、长度及重复口令，以 88 字节缓冲（两个 43 字节口令各加 LF）通过独立 STDIN 传入固定附着进程；前后复核租约并清零本次传输缓冲，不把口令写入命令参数、环境或诊断。引导等待上限 120 秒、本地附着回收上限 3 秒为候选内部预算，测试仅可收紧；固定交接标识逐字节比较，拒绝提前退出、额外输出、stderr、管道异常及超时。交接后迟到输出使附着失效。仅等待本机子进程 close，不将此视为远端 PostgreSQL 停止、回收或认证成功。

宿主新增 `startGatewayTrustDbContainer` / `verifyRunningGatewayTrustDbContainer`。同一 run 端口的已登记停止态记录在异步操作之前消费，复制记录、更换端口、失败或结果不确定后重试均拒绝；实际启动前再次双次复核停止态快照，以固定容器完整 ID 执行 `docker container start --attach --interactive`，不提供用户命令或 CLI。交接后复用停止态严格命令、标签、镜像、独占卷、网络、权限、无端口发布、无重启、无日志驱动和唯一固定 64 KiB tmpfs 配置核验，并要求运行态及非零启动时间、独占网络唯一成员和固定网络 ID。Docker inspect 的 Mounts 只接受一个固定数据卷和至多一个精确匹配的 tmpfs 投影；HostConfig.Tmpfs 必须精确匹配固定路径和选项，不接受任意额外挂载。实际容器内部挂载及选项规范化仍待实机核对。启动前后镜像/卷及网络稳定字段一致，运行态两次快照一致；冻结记录绑定原 runner、租约及附着，后续核验前后检查附着、租约和指纹，漂移永久废止记录；本地关闭显式废止记录，不自动停止或删除远端资源。现有 `verifyPreparedGatewayTrustDbHost` 与事务装配保持原拒绝边界，下一步须接入新运行态记录与实际集群身份，不能把交接直接视为 preparedHostVerified 或数据库认证成功。

协作 Linux Node.js 22.16.0 已按上轮两个未提交 Git Blob 精确恢复字节（实现 6731553042796347e5dc193e68383b21b2062af6、测试 be8ddc885357402ae5e58c9dd71f4a16658177cf），两份 node --check 通过；实际 node --test 启动传输专项 6/6，0 失败/取消/跳过，606.432311ms；真实 Node 子进程使用合成口令、固定输出及故障夹具，未启动 Docker。TypeScript 5.8.3 使用本地 Node 类型局部 checkJs 两份启动文件通过。实际候选宿主 Blob 8e7ca66cd5950379dc04326ba7f63b8bf8c12af0、资源测试 Blob d82bb4e5587daf51d1bd7238d885d29a3c63ff03 连同固定引导及启动源在 V8 适配执行资源回归 14/14（含新增 4 项及 9 个启动后漂移子场景），Node 随机数、指纹摘要、断言、Buffer 和子进程均使用受限替身；适配器首次两次装配错误（模块同名标识及导入别名）已修正后执行，未声称完整 Node 资源回归或 SHA-256 实测。已同步 test:gateway:trust:host 与共享配置精确命令并静态比较，ready 沿用现有入口；集中预计 81 项（宿主 13、资源 14、凭据 8、NTFS 3、引导 5、启动 6、事务 25、psql 7）。未执行正式 Windows/Vite+、全仓类型、配置、中文与文档命令；本机 GitHub 域名无法解析，未恢复完整工作区。已重新取得错误复盘全文并核对本轮相关条目，未逐段完整通读。

真实 Docker 附着与 STDIN EOF 语义、运行态 tmpfs/宿主核验、实际 SCRAM 及 systemIdentifier、四库/HBA/23 类独立空库、原生预览/初始化、检查角色及完整 ACL、原生严格校验与数据库后端回收待完成。六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 仍为 false；不创建、启动、停止、删除真实资源，不连接数据库，不执行 DDL/DML、授权、正式业务库初始化或生产操作，不改离线包、依赖与既定路线。继续原 PR #308 Draft，真实操作仍须独立授权。

#### 11.8.14 安装身份 SCRAM、实际集群登记及二十三类独立空库核验候选

新增 `gateway-trust-db-initial.mjs` 固定初始只读核验，使用原独占运行态目标、安装身份及 PostgreSQL 19 固定参数。psql 环境增加 `PGREQUIREAUTH=scram-sha-256`，服务端以 `SYSTEM_USER` 比较认证方法及当前身份，核对 IPv4 双端回环、端口、事务及固定运行设置，读取实际 pg_control_system().system_identifier，不接受外部预期集群 ID；两次查询核对同一集群及后端身份。固定初始集群查询只返回布尔量，核对安装身份 OID 10、角色属性及 SCRAM 验证器前缀、仅一个可登录角色、四库名称/所有权/编码/locale provider/模板及连接属性、无额外客户端会话/角色设置/预备事务/复制槽。不得返回口令验证器或不受检对象名称。四条 HBA 文件规则按文件、顺序、地址、掩码、数据库、角色、方法、无选项及无解析错误逐项核对；pg_hba_file_rules 仅是磁盘内容证据，不代表每条当前生效或拒绝路径已经实际验证。独立复用既有全新库 23 类固定目录 SELECT 与冻结字段集合，不调用正式业务库初始化入口；两轮必须全部 false、无缺项或额外字段。查询失败仍尝试回滚和关闭，未确认任一环节则拒绝登记，固定脱敏诊断。

新增 `gateway-trust-db-initial-session.mjs`：同进程有效运行态记录仅消费一次，先复核实际宿主，再以固定 owner psql 命令及白名单打开连接，回滚和本地传输关闭后独立复核宿主，冻结集群记录并通过 WeakMap 绑定原 runner、运行态及实际查询结果。伪造、复制、序列化、不同端口、运行态漂移均拒绝；失败或不确定结果不得自动重试或删除。历史初始空库证据不代表随后状态未改变。既有双身份只读事务装配改为从内部登记恢复目标及 systemIdentifier，并在打开连接前、各身份连接前后复核原运行态绑定；两种身份均增 SCRAM 与回环门禁，不再接受调用方自报的普通容器/集群对象。未创建检查角色或授权，仍未实现实际原生基准准备及远端后端回收。初始核验返回的 transportClosed 只表示本地 psql 传输关闭，databaseBackendsReclaimed 保持 false。

协作 Linux Node.js 22.16.0 实际执行新初始核验两份 MJS 的 node --check 及 node --test，最终 7/7、0 失败/取消/跳过（78.56358ms）。使用查询替身和从仓库精确投影的固定引导配置、既有 23 类 SELECT 及字段集合；投影 FNV-1a c4658331 与候选实际导出一致，本机实测代码 Git Blob e68482d489f77b2beed5f134fd9df7275e5d1ac9、测试 3dfae206d6fd0cd318bab7666260279b4a793502 与远端一致。以实际候选宿主、引导、启动、psql、初始核验、登记及资源测试原文执行 V8 适配回归 18/18，含四项新登记专项（复制/重复消费、安装身份异常、连接后宿主漂移、登记永久失效）；Node 随机数、摘要、Buffer、TextDecoder、断言、子进程及 Docker 目录均为受限替身，未声称原生完整资源测试、实际 SHA-256 或数据库认证。新增集中 test:gateway:trust:boundary 项目并同步共享配置精确命令静态断言；正式累计预计 92 项（宿主 13、资源 18、凭据 8、NTFS 3、引导 5、启动 6、事务 25、psql 7、初始核验 7）。原宿主两项连接测试改为拒绝普通自报对象；正式完整宿主、事务、psql、资源及原业务空库回归、类型/Vite+、配置、中文、文档检查尚未执行。本机无法解析 GitHub 域名克隆，未恢复完整工作区；错误复盘全文已取回并核对相关条目，未逐段完整通读。

PG19 实际 SQL、SYSTEM_USER、PGREQUIREAUTH、HBA 行号/路径/掩码表示、初始化 locale provider、角色与四库目录及附着生命周期仍待独立实机验证；引导交接与最终数据库就绪存在时间差，当前不做自动登录重试，失败保留现场。后续继续独立原生预览/初始化、固定十二表基准与 119 条注释、检查身份及完整 ACL/marker 政策、原生严格校验、真实后端回收；六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 保持 false。未执行真实 Docker、数据库连接、DDL/DML、授权、原生 Prisma 初始化或生产操作，不改依赖、离线包或既定研发路线。继续原 PR #308 Draft，真实操作仍须独立授权。

#### 11.8.15 独立原生基准工具隔离、实时预览及初始化边界（待评审）

本轮依据维护者继续研发授权，仍处于 A9-07c3b2，不重新生成或执行已审阅 c3b1 离线包，不修改正式业务库配置、Provider、依赖、HBA 或监听地址。对 HEAD 3f81a0dedb1f55b6cb995528e065f2cd66ac4148 的实际源码进行原生准备专项设计审查，尚未开始原生连接/执行代码。

**一、基准材料及工具固定。** 继续使用已经人工审核的十二表原生契约，不采用二十二表候选或历史迁移。固定 PSL SHA-256 为 `e35bc6e946220df310ce39bdc61e3072ac00630c76efdbb449770e6606e8d61b`，初始中文注释 SQL 为 `06a47418f3477c263cb19c7a3550a6be3810a4ffd9c22afada7ecd28f6322fb7`，已审阅原生 baseline/contract.json 原始字节为 `715e66ae145d69dbce57c56ddad7bf8cb4569b5ae047abc9bd9ffd73d8e0887d`，存储指纹为 `9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436`。复用 gateway-trust-plan-review.mjs 的有界常规文件读取和固定指纹、reviewFreshContract 以及声明标识核验，不接受报告自报的哈希、任意路径或新发射物自动替换批准原文。已审阅基线 JSON 和声明的实物仍须在维护者原受控产物中读取，当前协作仅取得固定摘要、源码与既有审核记录。现有 Catalog 锁定 prisma@8.0.0-rc.35 和 @prisma/orm-postgres@8.0.0-rc.25；沿用 resolveFreshCli 的包入口核验原则，固定 Linux AMD64 原生验证工具镜像的实际摘要、Node/pnpm/锁文件及镜像内容须独立取得并评审，禁止拉取或选择浮动版本作为兜底。正式 Dockerfile.server 的 Node 24.18.0 bookworm 系列及 pnpm 12.23.0 是可参考的已提交配置，不等于已经批准的隔离原生工具镜像；不直接运行正式 Server 镜像入口。

**二、连接方案及必须处理的宿主门禁。** 已有 gateway-trust-db-bootstrap.mjs 固定 listen_addresses=127.0.0.1、5432、禁用 Unix Socket、IPv4 回环 SCRAM；普通同 bridge 网络的独立容器无法访问该回环地址。freshConnection 和 apps/server/prisma8-fresh.config.ts 只允许本机 15432/adui_scada 正式目标，不得修改白名单复用。依据 [Docker 容器网络说明](https://docs.docker.com/engine/network/) 与 [PostgreSQL 19 监听配置](https://www.postgresql.org/docs/19/runtime-config-connection.html)，优先评审一次性独立原生工具容器共享**本次 PostgreSQL 完整容器 ID**的网络命名空间（container 网络模式），仍通过容器内部 127.0.0.1:5432 访问固定隔离库。不使用 host 网络、不发布端口、不扩大 listen_addresses 或 HBA、不共享 PID/IPC、数据库数据卷、凭据目录、Docker Socket、宿主目录或额外设备；独立非 root、只读根文件系统、仅明确非持久工作区、无额外 capability（候选全部 drop）、no-new-privileges、无日志驱动、无自动重启、不自动删除。该模式会共享网络栈，并不证明进程隔离或网络绝对安全；工具镜像信任与运行期独占维护窗口是先决条件。共享网络方案仅是候选选型，不代表维护者已授权创建、启动或改变当前宿主门禁。

现有 requireResources 通过项目标签及固定名称核验只有一个 PostgreSQL 容器，registeredSnapshot 又核验唯一 bridge 成员及独占卷。原生工具容器存在期间会增加项目容器清单；不得通过另一个无关项目标签隐藏工具、跳过宿主检查、允许任意附加容器或把网络模式直接放宽。须为原生阶段单独建立一次性工具创建记录（原运行态、实际工具完整 ID、实际镜像摘要、固定标签、网络命名空间引用、命令及隔离配置）；先验证原唯一数据库，再严格验证唯一已登记工具和数据库的组合，按实际 Docker inspect 语义确认无新增独立端点、卷仍唯一引用；退出后独立证明工具和后端回收，恢复原单容器门禁。Docker Desktop Linux 容器共享命名空间、inspect 投影、停止态/运行态与回收语义需实机独立验证。原生工具进程只通过受控标准输入获得安装身份租约，进程内构造固定连接，不传口令到 Docker 环境、命令行、镜像层、普通挂载或诊断。现有 psql 的 PGREQUIREAUTH 不能自动推导原生 Prisma 驱动具备相同强制认证能力；须核对固定原生工具 API/实际连接行为，并以其真实会话身份、集群、回环、SCRAM 及只读设置证明目标。若无法证明原生连接本身的目标或认证方法，则拒绝，不用另一条 psql 会话的结果代替。

**三、实时预览与独立执行授权边界。** 复用既有初始登记，但 verifyRegisteredGatewayTrustDbInitial 仅重新证明宿主/集群记录归属，不能证明历史空库仍为空。原生预览前后及未来写入前需要重新打开固定安装身份只读连接，比较原 systemIdentifier 并复核实际初始目录、HBA 文件、无其他客户端/事务和全部 23 类空库；另补固定四个系统 Schema 的实际存在性、public 所有权/必要权限及实际初始化 locale 证据。既有 extra_schema 检查只拒绝集合外名称，不证明 public 必然存在，不能仅凭 23 类全 false 得出完整初始目录结论。HBA 文件内容仍与实际生效认证区分。

先实现独立固定原生配置及只读预览候选（不继承父配置、不加载根 .env、不接受任意 URL），使用既有实际验收的 `db update --dry-run --json` 命令与安装身份默认只读连接；核查官方成功封装、无未审阅诊断、目标存储指纹、仅完整 45 个新增对象 ID（12 表、20 索引、13 外键，前置已确认 public 存在）、无数据损失/访问变化/已执行语句/临时值/marker 写入。历史离线空图基线含额外 Schema 操作，共 46 项，仅用于离线图装配；不能拿来当作该实际空库预览，更不能执行原离线迁移包。reviewFreshUpdate 当前主要比较 ID 集合、操作类别和目标指纹，不等于完整操作参数和依赖语义审核；须结合固定 RC 的真实机器结果核对有序操作、实际定义及前后检查。为实际预览形成独立版本化指纹，绑定批准材料、工具身份、实际宿主与集群、初始空库证据以及真实完整预览结果，失败不缓存为通过。不得自行假设固定 RC 存在可提交的预览 token、原子应用旧预览或任意 plan 文件接口。若官方实时 apply 重新规划，则预览/写入非原子，必须在独占维护窗口重新核对前置证据、实际结果和完整后置目录；不能保证对抗恶意 Docker 管理员的并发。

真正 `db update --json` 初始化须在只读预览完成并获得维护者独立明确批准后设计执行入口，不能由普通“继续开发”或 PR 合并推导批准。仅允许固定十二表目的，不重复初始化、不运行历史 SQL 或离线迁移包，不直接构造原生 marker。其后按既有固定 119 条注释原文在受控事务内写入并逐条核验，再运行官方 `db verify --strict --json`，同时核对实际物理目录和原生 marker 完整政策；检查角色创建、ACL 收紧及真实双身份查询、后端回收必须分别验证。任何超时、退出不确定、计划/集群/宿主/权限漂移、未确认回滚或回收均保留现场，禁止自动重试、自动删除、生成伪成功证据或降低既有门禁。当前不提供可执行初始化命令。

**四、本轮实际取证与未完成项。** 通过 GitHub 连接读取当前仓库两份固定源，在协作 V8 中独立计算 SHA-256（空字符串、abc 两个标准向量通过），两份摘要逐字匹配上述锁定值；提取并执行现有 gateway-trust-db-baseline.mjs 的原解析函数，得到 12 表、85 列、12 主键、36 CHECK、13 外键、20 非主键索引（32 物理索引含主键）、119 注释。此为当前源码的局部静态/纯逻辑取证，不是新测试套件、真实 Node 完整仓库回归、原生 CLI 生成或实际 PostgreSQL 目录。现有集中测试仍预计 92 项，本轮未添加测试，未重新运行此前报告的通过项。协作 Node 22.16.0 可用，但 git ls-remote 实际报 GitHub 域名无法解析，且未找到 pnpm、Docker、psql；GitHub 仓库连接可读写。错误复盘全文已重新取得，已阅读部分及相关索引/记录，尚未逐段完整通读；按 AGENTS.md 强制规则，本轮只提交文档设计与证据，不开始修改代码。正式 Vite+、类型、配置、中文、文档和实际固定 Prisma/Docker/PG19 验证未运行。

ADR 保持 Proposed；保留 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 为 false。未创建/启动/停止/删除资源，未连接数据库、执行 DDL/DML 或授权。下一步在完成仓库强制阅读及明确原生工具隔离方案后，实现上述独立工具身份和只读预览装配，后续初始化及角色 ACL 仍保持独立操作授权；不改变既定路线或另开 PR。

#### 11.8.16 当前空库复核、固定原始材料及四十五项原生预览审核候选

本轮实现初始目录及空库复核候选，固定基准输入与原生实时预览机器结果的范围审核。初始核验增加四库 libc locale 目录字段、四个 Schema 的准确集合及所有者、public 初始 ACL 的精确展开检查，继续保留两轮证据比较及 23 类独立空库检查，不宣称已核验排序规则版本或完整 ACL。实际 PG19 目录字段、初始 ACL 及 SQL 仍须实机验证。

新增 refreshGatewayTrustDbInitial：仅原运行态记录及同一 runner 可以重新打开固定安装身份的只读连接，复核原 systemIdentifier、宿主身份及当前空库，回滚和关闭传输后才返回有限证据；同一记录并发复核拒绝，失败永久废止原登记，不自动重试。成功的复核报告不是新登记。仍不允许附加原生工具容器，不放宽原宿主唯一数据库容器门禁。

新增 loadGatewayTrustBaselineOperationIds，从固定 SHA-256 十二表 PSL 独立推导 12 表、20 非主键索引、13 外键的 45 个唯一新增对象 ID，不接受外部预期清单。readGatewayTrustReviewedBaseline 复用既有目录名和有界文件读取门禁，检查原源、发射副本、注释、已审阅 baseline/contract.json 原始字节摘要及声明读取；reviewGatewayTrustNativeBaseline 复用既有原生契约和声明标识核验，比较独立对象 ID，记录四份材料摘要及输入指纹，声明标识通过不代表完整声明语义审核通过。实际已审阅 JSON/声明原件在本环境不可取得，正向原件审核未运行。

reviewGatewayTrustNativePreviewOutput 仅接收非空且至多 16 MiB 的 Buffer，严格 UTF-8、JSON、官方结果封装、零诊断、plan 模式、固定存储指纹、45 项新增对象 ID，拒绝额外 schema.public、非新增操作、已应用语句、临时值、数据损失、权限变化、marker 与实际执行结果。原始输出字节 SHA-256 绑定顺序和内容；仍须独立审核真实操作语义、顺序和前后检查，合成或自报机器输出不证明实际连接、进程退出或数据库准入。未提供任何数据库执行 CLI。

实际验证：从本轮候选 Git Blob 在协作 V8 适配执行初始核验 8/8、原生预览范围审核 6/6（共 14/14，Node fs/Buffer/assert 等替身，SHA-256 JS 实现通过 abc 标准向量并核对实际仓库 PSL 固定摘要）；资源及登记组合 20/20（使用 Docker 目录、子进程、随机数、摘要等替身，资源适配摘要并非实际 SHA-256）。合计 34/34 V8 适配回归，无失败，非原生 Node 或真实数据库测试。集中预计 101 项（宿主 13、资源 20、凭据 8、NTFS 3、引导 5、启动 6、事务 25、psql 7、初始 8、原生审核 6）。test:gateway:trust:boundary 同步新增原生审核专项，共享配置精确命令及 package.json JSON 解析静态一致；完整 Node、正式 Vite+、类型、中文、配置与文档检查未运行。协作容器有 Node 22.16.0，但 GitHub DNS 解析失败无法克隆完整仓库，缺少固定 pnpm、Docker、psql、Prisma RC 和原件。错误复盘全文 2316 行已重新取得并对全文程序化扫描，阅读首段及相关原文，未逐段完整通读；仓库强制全文阅读要求仍未完整满足，不宣称已完成。

未实际创建、启动、停止、删除资源或连接数据库；未执行 Prisma 命令、DDL/DML、授权。独立工具镜像固定摘要、供应链证据、双容器阶段宿主核验、STDIN 安全凭据装配、真实原生会话身份与 SCRAM、实际只读预览、后端回收、原生初始化、完整 ACL 和严格验证待完成。六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均保持 false；不改依赖、正式业务库白名单、HBA、监听地址或已审核离线迁移包。不另开 PR、不合并。

#### 11.8.17 原生工具镜像元数据与候选双容器隔离审核

新增独立纯审核模块 scripts/gateway-trust-db-native-tool.mjs：只接受调用方提供的有界原始元数据 Buffer（单份 2 MiB），核对 UTF-8、JSON、清单/配置/目标索引的 SHA-256 与字节大小、Linux AMD64、层描述符及配置 diff_ids 与 inspect 层标识。区分传统存储 CONFIG_DIGEST 和 containerd TARGET_DESCRIPTOR；后者支持平台清单及唯一 AMD64 平台的索引，额外条目仅允许形状符合并指向该平台清单的 Buildx 证明描述符，不证明其内容或签名。传统存储候选不接受索引。参考既有 Sparkplug E-235/E-236 及 OCI 1.1.1 清单和配置规范。

工具镜像候选默认 /bin/false、无实际执行命令、非 root（本轮选定 UID/GID 10000:10000）、工作目录 /workspace、无卷/端口/OnBuild/活动健康检查、固定 scope 标签及最小环境白名单。NODE_VERSION 字段只是配置匹配，不证明 Node、pnpm、Prisma 或依赖实际内容。双容器停止态纯审核绑定同一模块的冻结镜像报告对象，拒绝复制报告、重复/额外资源、错名错标签、错误共享网络目标、已启动状态及越权配置；仅允许数据库独占网络端点与卷引用，工具候选使用 container:<完整数据库容器 ID>、只读根、无额外能力/设备/绑定、禁止端口发布、禁止重启与自动删除、日志驱动 none；本轮选定仅 /tmp 的 64 MiB 非持久 tmpfs（noexec/nosuid/nodev/0700）。这些候选值及真实 inspect 表示尚待实际 Docker 证据复核。输入名册与元数据可由调用方合成，不能认证宿主归属、真实隔离或供应链；不接入旧单库宿主门禁，不增加任何真实执行入口。

实际验证：协作 Linux Node v22.16.0，对两个新增完整文件 node --check 通过，node --test 专项 7/7 通过（0 失败、0 跳过；合成 OCI/Docker 字节和资源快照，真实 Node SHA-256/assert，无 Docker 或数据库）；TypeScript 5.8.3 局部 checkJs 首轮夹具回调形参与联合类型属性两处诊断，修正为显式回调形参及 annotations 存在性收窄后局部 checkJs 退出 0（E-259）。源码与测试本地 Git Blob SHA 分别 428e9f93bca3323b8950c21e230b88444d11f704、f54bcbf6b6b8ed205fdddf1fc03228f1b056cd60。package.json 与共享配置检查器同步精确命令，预计集中专项 108 项（原 101 + 新增 7），未执行完整联合专项、正式固定工具链/Vite+/配置/中文/文档检查。编写代码前已按当前分支逐段完整阅读 docs/AI_MISTAKES.md 原文 2316 行（父提交 Blob f571b6c225e924afee3360b4c0d35a2d827e0f9f），并核对适用仓库规范。

本轮未取得或构建真实独立原生工具镜像，未固定新工具镜像摘要、核验镜像层/供应链、创建/启动/停止/删除容器、传入真实凭据或连接数据库，未执行 Prisma、DDL/DML 或授权。继续固定工具镜像材料和内容证明、实际双容器阶段宿主登记及复核、固定命令和安全 STDIN 装配、真实 SCRAM 与原生只读预览及回收，随后按独立授权完成基准初始化、检查角色、完整 ACL 与严格核验。六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 保持 false。无依赖或原 PostgreSQL 宿主门禁变更，不改变路线，不另开 PR、不合并。

#### 11.8.18 固定原生工具构建材料及同连接认证证据审查（候选）

本轮仍处于 A9-07c3b2，只完成源码、锁文件与构建材料的证据审查，不签发工具镜像身份或启动许可。沿用原 PostgreSQL 19 隔离目标、两身份和回环 SCRAM，不重新生成 c3b1 离线包，不调整 HBA、监听地址或正式业务库配置。

**构建材料与依赖范围。** 当前父提交 `533fb7f6322a680c59d8b97ab80a558dc85c90d1` 的 `pnpm-lock.yaml` Git Blob 为 `c84d33e449f228fee0e2818966603a8713d78efb`，`pnpm-workspace.yaml` 为 `1a57797921592a12c6e86d990cd88bffa5fd26dd`。锁文件包含两个 YAML 文档：第一份锁定包管理器及其平台包，第二份锁定 workspace 依赖。必须保留完整两份原文及已配置补丁，不能手工裁剪成单份 YAML 或按包名重新解析。Node 固定 24.18.0；CLI prisma@8.0.0-rc.35 的锁记录要求 Node ^22.18.0、^24.11.0 或 >=26.0.0，本协作 Node 22.16.0 不符合其要求。Server importer 中 prisma 是 devDependency，@prisma/orm-postgres@8.0.0-rc.25 与 pg@8.23.1 为 dependencies。仅使用 --prod 会遗漏 CLI。锁快照还含 @prisma/cli-engine@0.10.4、@prisma/composer-cli@0.40.0、@prisma/compute-sdk@0.43.0 以及 Nest Terminus 的可选 Prisma 7 peer 解析痕迹（@prisma/client@7.10.1）；这些是锁定依赖图事实，不表示上述包均安装进入候选镜像或启用云服务、旧库迁移。不得恢复历史 Prisma 7 业务入口。须保留 E-216 的 tar 精确补丁与现有覆盖、安全审计和安装许可，不以仅生产审计替代实际工具依赖审计。

可复用原已提交 OPC UA 镜像的官方 Node 基础索引：bookworm 为 sha256:5711a0d445a1af54af9589066c646df387d1831a608226f4cd694fc59e745059，bookworm-slim 为 sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d。它们是固定仓库输入而非本轮重新取得的平台清单或本机镜像；仍须核对 linux/amd64 实际平台 manifest、config、层和本地存储身份，禁止浮动标签兜底。第一份锁文档明确记录 pnpm@12.23.0 tarball SHA-512 integrity 及 @pnpm/exe.linux-x64@12.23.0（linux/x64/glibc）独立 integrity，后续工具构建须以这些锁定字节为材料来源，实际校验二者及运行版本；单独 npm install --global pnpm@12.23.0 并不自动证明使用了该锁记录。首选沿原 workspace 锁及受控 server 范围安装包含 CLI 的依赖集合，实际核对 peer、Linux 原生包及安装脚本要求；尚不确定过滤安装能否保留完整 CLI 解析，不能把候选过滤命令或忽略脚本当成已验证可运行方案。

工具镜像的构建上下文应只包含受控 Git 源、完整锁/配置/补丁、必要 workspace 清单与本次专用工具材料；根 .env、本机 node_modules、数据库凭据、Docker Socket、历史离线包及正式服务启动代码不得进入最终运行载荷。实际原件由已审阅基准审核按固定原始字节绑定，不在构建时替换已审核合同。将依赖获取与后续不联网的装配、版本/CLI 入口检查分离；使用与固定平台一致的真实包产物。最终镜像仍应保持原 11.8.17 元数据契约的 /bin/false、无 CMD、10000:10000、无端口/卷及最小环境；不使用现有 Server 镜像的 3001 服务入口。不新建 workspace、不改 lock/Catalog、不增加依赖或禁用供应链门禁。实际 Buildx 目标、平台及配置摘要、层内容、载荷哈希、依赖实际 SBOM、审计和镜像风险仍待取得；在取得证据前不创建数据库共享网络工具容器。

**同一原生控制连接的 SCRAM 证据。** 已核对固定 Provider rc.25 上游提交 e023771490d318a8586017871db80d4cc9f618d5 的 [控制组件](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/3-targets/postgres/9-facade/src/config/components.ts)、[控制 Driver](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/3-targets/postgres/3-driver/src/exports/control.ts) 和 [会话配置](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/3-targets/postgres/3-driver/src/session-settings.ts)：固定 Driver descriptor 创建一个 node-postgres Client 并连接，PostgresControlDriver.query 转发至同一 client；会话配置通过固定连接参数和启动选项装配，连接参数白名单没有 requireauth。实际锁定 [pg@8.23.1 client.js](https://github.com/brianc/node-postgres/blob/pg%408.23.1/packages/pg/lib/client.js) 同时注册明文、MD5、SASL 认证处理器，[connection-parameters.js](https://github.com/brianc/node-postgres/blob/pg%408.23.1/packages/pg/lib/connection-parameters.js) 和 defaults.js 未发现 PGREQUIREAUTH/requireAuth 处理。因此不能把 psql 的 PGREQUIREAUTH 或连接串增加 requireauth 当成原生 Driver 强制 SCRAM 的证据；并未运行固定 SDK 或观察到实际认证降级。固定 [Postgres 配置工厂](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/3-targets/postgres/9-facade/src/config/define-config.ts) 展开 controlComponents，公开 PostgresConfigOptions 没有任意 driver 选项；固定 [控制客户端实现](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/1-framework/3-tooling/cli/src/control-api/client.ts) 由私有 driver 生命周期管理 dbUpdate。公开 facade 提供 connection/extensions，不能假定直接暴露私有 client。该标签控制源码不是对已安装 CLI rc.35 的完整实测。

后续优先核对实际已安装 RC 的公开 driver/control 导出、配置和可组合控制接口，在受控实际 Driver 上构造同连接身份校验候选，必须在原生规划首条目录查询之前和规划结束后核对同一后端 PID、current/session user、SYSTEM_USER 的 SCRAM 方法、固定数据库、实际 systemIdentifier、IPv4 两端回环、只读启动参数及实际事务状态；任何未知新建连接、身份漂移或认证非 SCRAM 均拒绝结果。不得猴子补丁私有 Client、替换公开入口为未经验证的内部路径、关闭认证或用另一个 psql 会话冒充同连接。原 Driver close() 对 end() 拒绝的处理不构成数据库后端回收证明，必须独立核对后端已经消失。若固定公开 API 无法承载上述约束，保持实时原生预览入口关闭，另行评审合适的官方接线方式，不能改用自写 DDL 或取消认证门禁。

**实际取证与边界。** 本轮通过 GitHub 连接取得上述当前仓库两个锁文件、Dockerfile、Server Manifest、固定 CLI 解析器、包内 Skills 与固定上游源，核对实际锁文件 9692 行、两个 YAML 文档分隔、包管理器及 Server importer、相关快照与完整固定版本；核对固定 Provider 与 pg 的认证调用链。协作容器实际 Node v22.16.0，git ls-remote 无法解析 github.com，未安装 Docker、pnpm、psql，无法取得真实构建、镜像层、SDK、数据库或原件证据。已取得当前错误复盘全文 2322 行并重新阅读前段及本轮适用条目，但未重新逐段完整通读；遵守 AGENTS.md，本轮只修改文档，不开始编写代码。集中验收仍预计 108 项，未重复运行此前 7 项或完整 Node、Vite+、共享配置、中文、文档检查。不增加测试数量，不宣称构建或认证通过。保持六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false；无真实资源、口令、连接、Prisma、DDL/DML 或授权操作。原 Draft、阶段及独立操作授权不变。

#### 11.8.19 独立原生工具固定构建上下文与离线装配候选

固定父提交 `380b605e2f292128df17b0db56c5062bd3f4bf08` 的 20 个 Git 普通文件（17 个 Manifest、完整双文档 pnpm 锁、workspace 配置、既有补丁），从 Git 对象读取原始字节，逐项核对 Git Blob、长度并记录独立 SHA-256。固定两份包管理器归档的锁定 SHA-512，拒绝空、超限、缺失或被替换归档及材料目录中的额外文件和链接。仅在独立新建临时上下文装配固定材料、构建定义与检查器，不读取工作区业务源码或本机秘密。当前根 Manifest 后续新增测试命令不改变该已固定构建输入；更新输入版本必须重新审核整个名册。

新增独立 Dockerfile，固定 Linux AMD64 的 Node 24.18.0 bookworm/bookworm-slim 官方索引；归档先离线完整性检查再解包，使用固定 Linux glibc pnpm 12.23.0 二进制。依赖获取与禁网冻结装配分离，Server 范围保留开发依赖以包含 Prisma CLI，候选忽略安装脚本，装配后再次核对固定输入。最终镜像只复制依赖目录、Server Manifest 和输入证据，不装配正式服务启动源码、数据库配置或历史离线包；以 UID/GID 10000:10000 禁网检查 Node、Prisma CLI 8.0.0-rc.35、Provider 8.0.0-rc.25、pg 8.23.1 的实际清单与官方入口，记录节点及 CLI 文件和版本探针输出摘要。默认 /bin/false、空 CMD，无数据库执行入口。上述为构建候选，不是实际依赖安装、版本命令、完整文件载荷、镜像安全或运行隔离已通过的证据；过滤安装、虚拟存储布局、安装脚本要求及最终镜像环境仍须实机验证。

本轮承接上一轮已上传但未提交的三个 Git Blob，保持源码及测试字节不变。协作 Linux Node 22.16.0 重新实际执行两份 MJS 语法检查及新增专项 8/8（114.370454ms，零失败、取消、跳过），覆盖固定 Gateway Manifest 原始字节、SHA-256/SHA-512 标准向量及替换、额外文件、链接、安装后输入漂移与静态 Dockerfile。未取得两份真实 pnpm 归档、未成功装配真实完整构建上下文、未执行实际 Docker 构建或 Prisma 版本探针。另从远端固定 Git Tree 核对全部 20 项路径、Blob、长度与普通文件模式。实测源码、测试、Dockerfile Blob 依次为 `cab5685cba0ba75f321c96b9d3a0f1183e743cb5`、`2a6c67cd38bd97ea3e4928a596d742a7a7eec915`、`bb0c11dd73791f66d668e0fc2a75bd8b4ba779a3`。新增测试接入既有 test:gateway:trust:boundary，精确共享配置同步，集中预计 116 项（108+8）。正式固定 pnpm/Vite+、完整 Node、中文、文档与真实镜像均未验收。当前没有实际构建 CLI、自动清理编排或完整镜像归档身份审核；后续继续固定构建入口、内容及 SBOM 证据，再实施精确双容器宿主登记。同连接 SCRAM、只读预览、基准初始化、ACL 和生产准入不变，六项准入标志保持 false。不操作真实数据库、容器或凭据，不执行 DDL/DML，不改变锁文件，不合并。

#### 11.8.20 原生工具构建报告身份绑定及检查器权限修复

先复核当前分支 AI_MISTAKES 全文 2322 行（Blob deed5c4c5af4e648b2cb59c1ecdb9681a39da9a9）及相关仓库规范。E-260：专用构建上下文的 build.mjs 以 0600 写入；Docker 本地上下文 COPY 保留模式且默认 root 所有，最终 UID/GID 10000 的只读 bind 版本探针可能无法导入。依据 [Dockerfile COPY 与 chmod](https://docs.docker.com/reference/dockerfile/)，仅对检查器在镜像阶段使用 COPY --chmod=0444，保留宿主私有 0600、非 root、禁网及只读 bind。协作 Linux 以实际 UID/GID 10000 对独立 root 所有模块进行读取：0600 拒绝，0444 可导入；不是实际 Docker 构建失败或构建通过证据。

新增 reviewGatewayTrustNativeToolBuildOutput：限定原始有界 JSON，复用原镜像审核，Buildx containerimage.digest 与 containerimage.descriptor 必须绑定原始目标 manifest/index 的 SHA-256、长度及确切媒体类型；目标存储的本机 inspect 描述符媒体类型同时绑定。传统 CONFIG_DIGEST 必须提供且匹配配置摘要；TARGET_DESCRIPTOR 允许真正缺省，缺省报告 null，显式 null、空值或不匹配拒绝，若描述符有配置摘要注解亦须匹配实际配置原始字节。记录构建报告 SHA-256，全部诊断固定脱敏，所有内容、安全、启动及数据库准入标志保留 false。该函数仅比较调用方提供的原件，不能认证其来自同一真实构建，不能代替实际层内容、基础镜像固定平台与供应链审查；新组合报告不加入既有停止态审核的私有镜像登记。实际 exporter 如转换原始清单或缺少证据，保守拒绝，后续按实机契约评审，不把标签、配置摘要与目标摘要互换。

实际局部验证：从 GitHub 恢复原两份镜像审核 MJS，另核对现有本地构建模块、测试和 Dockerfile 的父提交 Blob，基线两专项 15/15；修复后 Node 22.16.0 两完整专项 20/20（123.734583ms，零失败、取消、跳过），新增一项权限定义及四项构建元数据正反回归；三个变更 MJS 语法检查通过，四个原生工具 MJS 局部 TypeScript 5.8.3 checkJs 退出 0。最终审核模块、审核测试、构建测试和 Dockerfile Git Blob 分别为 1bfa1402860d4bdb47e40c68abd53ed5c52158fb、c14529e4b4c2d25b86c234919e55ca9042eca637、e1cc3ee6da452626c3ad5090d0de172ef3498a60、5ec7335892d146701eac357049b4fea3dd523dc3，与本地实测完全一致。未调整 package.json 与共享配置，因为仍在原两个已注册用例文件中增加测试；集中预计 121 项。协作无 Docker、固定 pnpm/Vite+，未执行真实构建、实际 Prisma 版本、完整质量链或数据库操作。下一步固定实际构建入口与临时材料回收、完整 OCI 层和载荷/供应链证据，再实施双容器宿主登记与实际同连接认证；不打开任何启动、初始化、写入或生产准入，不合并。

#### 11.8.21 固定原生工具构建执行及本地回执候选

新增独立 `db:prisma8:gateway:native-tool:build` 入口（唯一确认参数 `--confirm-build-gateway-trust-native-tool`），不进入 ready。复用 Windows 本机 Docker Desktop Linux 命名管道 Runner，仅接受固定默认内置 Docker builder；按上游 inspect 实际展示字段核对唯一节点、驱动、端点及运行状态，不允许外部构建器、证据配置覆盖。输入固定为仓库忽略目录 `.artifacts/gateway-trust-native-tool/bootstrap/` 的两份官方归档 `pnpm-12.23.0.tgz`、`exe.linux-x64-12.23.0.tgz`；仅接受普通有界文件、准确名册及固定 SHA-512，不自动下载、替换或修改。仍从固定 Git 对象装配二十份材料。独立上下文使用失败回收，构建元数据及 iidfile 位于独立临时目录，不进入 Docker 构建上下文。

固定 build 参数为 linux/amd64、默认内置 builder、pull=false、load、metadata-file、iidfile、默认网络及明确空的大小写代理参数；保留原 Dockerfile 分阶段联网/离线限制，15 分钟构建超时，外部输出不回显。按同次 iid、Buildx 目标/配置摘要及本机 inspect 核对存储形态、平台、非执行配置、环境白名单及层标识。成功仅记录 GATEWAY_TRUST_NATIVE_TOOL_BUILD_RECEIPT_RECORDED，localBuildReceiptMatched=true，buildMetadataBound=false；原始 OCI 字节未取得，不宣称上一阶段原始清单绑定或内容审查已通过。仅在同次独立证据目录 `.artifacts/gateway-trust-native-tool/build-evidence-*` 保存四份原始/输入记录及逐项 SHA-256，目录与文件不覆盖；Windows mode 不等于已核验 NTFS ACL，原件仅本机保留，不共享原始构建元数据或配置。上下文及临时报告独立回收，失败移除不完整证据，不自动删除镜像、重试或启动容器。外部 Dockerfile frontend、基础平台清单、实际构建器与 CLI/SDK、层内容、完整依赖/SBOM 和安全均须继续独立审核。

实际协作 Linux Node 22.16.0 对原两个完整专项及新增八项固定编排专项执行 node --test，28/28（136.554776ms，零失败、取消、跳过）；四份变更 MJS 语法检查通过。TypeScript 5.8.3 局部 checkJs 首轮因测试准备器返回类型推宽而失败，已使用真实准备器签名修复；最终六份 MJS 局部检查通过，其中缺失的既有 Docker Runner 使用独立结构化声明替身，不代表真实仓库类型检查。四份代码最终 Git Blob 分别为 055ff2389af4869c9f83198eb4ac5987a79fd6f4、702f02198b1e102dcbee2e2e012201a452516eaa、79b262e45faf9441ee069297d74567b4be051ae1、606f385fa81780332dc92efebac32bc1d24408b6，与本地实测字节一致。同步原只读边界专项及共享配置精确入口，JSON 解析和脚本字符串一致性检查通过，集中预计 129 项（121+8），未实际执行完整 config:check、Vite+、中文及文档。承接紧邻上轮完整错误复盘阅读，本轮重新取得当前全文并核对新增 E-260 和相关条目，未在本轮逐段重读全部 2328 行。协作环境无真实 Docker、固定 pnpm/Vite+，没有真实镜像构建、归档下载、镜像内容/供应链或数据库执行证据。继续原 Draft PR #308，所有六项数据库及生产准入仍 false，原始 OCI 内容审核、双容器宿主及同连接 SCRAM 仍待完成，不合并、不改变路线、实际构建与数据库操作须独立授权。

#### 11.8.22 原始 OCI 归档、基础层与链接语义取证设计审查

保持 11.8.21 已完成的构建回执入口及原独立操作授权。本轮核对父提交 `817661729821b9df3c2c31174aeb3664b92897e3` 的实际代码、锁文件与固定上游导出实现，不重复实现回执或离线迁移包。

**原始身份与导出形态。** 固定 Moby 提交 [containerd 导出实现](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/daemon/containerd/image_exporter.go#L29-L115)（Blob `83e3d9490d65f9e14dc4a09c27f3e398246626d9`）区分完整目标与单平台导出；后者会改用对应平台目标，不能用于证明原始 Buildx 目标索引。其 vendored [containerd WithSkipMissing](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/vendor/github.com/containerd/containerd/v2/core/images/archive/exporter.go#L158-L192)（Blob `d736949fbef2ef42ff3ccb9e0a87a05dd375b40d`）明确允许在本地缺少内容时仍导出索引或清单而省略后代 blob。因此 docker image save 退出 0、外层 index.json 存在或原始目标摘要匹配均不等于所有层及证明材料存在。固定 [传统镜像存储导出](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/daemon/internal/image/tarexport/save.go#L218-L303)（Blob `daaa165fb6f360a9904c3cc72c96eb636932cf68`）则使用实际配置与导出层描述符重新 JSON 序列化 manifest 并计算新摘要；不能用这个重建清单的摘要冒充 Buildx 原始目标。首次实现只对能够取得原始目标字节且与既有 reviewGatewayTrustNativeToolBuildOutput 严格绑定的归档报告原始身份匹配，保留传统存储候选及回执能力；若其原始目标不可取得则保持绑定未完成，不降低审核、重新打标签或强制切换存储后端。本轮未测本机 Engine 的实际导出形态。

**后续最小实现边界。** 独立读取已登记的本机 build-evidence 四件套，核对实际字节、名册、受控目录及固定材料和构建定义摘要；回执目录是本机来源记录，不是签名或对抗同机恶意修改的信任根。仅按已核验的完整本地镜像 ID 导出到新建临时目录，目标镜像 inspect 前后绑定，不使用可变标签、不传单平台筛选参数、不自动 pull、load、构建或启动。参照仓库已验收的 Sparkplug 取证方式，有限读取普通文件，按 [OCI Image Layout 1.1.1](https://github.com/opencontainers/image-spec/blob/v1.1.1/image-layout.md) 严格核对 layout、外层索引、原始目标、唯一 Linux AMD64 平台 manifest、config 及 blob 的 SHA-256 和大小，拒绝重复、缺失、外部 URL/内联替代、错误平台或摘要；每个可执行镜像层的压缩原字节描述符和解压 tar 的 DiffID 按顺序分别核对，并在独立预算内校验完整解压。证明描述符允许与原 11.8.17 契约一致的非执行条目，但不将其存在视为签名或 SBOM 已验证，必须独立记录其内容是否实际存在及被验证，未知额外引用保守拒绝。最终 bookworm-slim 基础镜像须取得当前固定官方索引、AMD64 平台 manifest/config 及完整 DiffID 序列，再核对候选基础层前缀；bookworm 构建阶段证据独立核对，不把两个基础镜像互换。不能用候选自身的 inspect 代替独立基础来源，也不能凭当前 Dockerfile 推断实际层数。

**载荷语义不可直接套用 Sparkplug。** 现有 `scripts/sparkplug-broker-image-content.mjs`（Blob `3130d6edc3cdac9c221d24cbd923bb8e1b97b3e6`）为五个基础层、两个新增层及 15 个固定普通文件设计；其 TAR 遍历器验证链接扩展记录是否合法但未将链接目标交付给访问者，且记录 xattr 仅为布尔值。因此不得仅改变白名单就复用其完整载荷通过结论，或将链接目标当成普通文件内容。依 [OCI layer 1.1.1](https://github.com/opencontainers/image-spec/blob/v1.1.1/layer.md)（Blob `a5c692f41feede849110beb03732d1ebbebcab92`）及 [pnpm 链接布局](https://pnpm.io/symlinked-node-modules-structure)，后续需在不向宿主解包、不执行归档文件的独立审核中明确保留并验证普通/长名称/PAX 链接目标，按层处理或明确拒绝未支持的 whiteout、覆盖、硬链接和 xattr 语义，拒绝目录链接逃逸、循环、跨出批准依赖区域、设备节点、额外可执行/提权语义、秘密及超限数据。不能把简单禁止所有符号链接当作能够运行 pnpm CLI 的已验收方案。解析预算须覆盖实际工具镜像体积，超限须有固定脱敏诊断且不自动放宽既有 Sparkplug 限额。

**实际锁及候选装配缺口。** Server Manifest Blob `58880a329e51501bbcb4b72d0288da1f4e30d2af` 声明 @adui/scada-core、@adui/tsconfig 的 workspace 依赖；当前固定完整锁 Blob `c84d33e449f228fee0e2818966603a8713d78efb` 的 apps/server importer 分别解析为 link:../../packages/core、link:../../packages/tsconfig。当前最终 Dockerfile 只复制根 node_modules、Server node_modules、Server Manifest 和证据，不复制 /workspace/packages。由此确认需独立审核实际安装与最终层中的工作区链接；若固定 pnpm 确实保留这些链接，它们可能悬空。尚未实际构建，不能宣称已发生悬空链接或其影响。后续验证官方 Prisma CLI/Provider/pg 的完整实际依赖闭包及固定入口，在确认两条链接与原生工具无关后才评审精确剔除；不为修复悬空链接擅自复制 SCADA Core/正式服务源码、不改锁、放宽目录边界或忽略未审核链接。即使三个 Manifest/CLI 版本探针匹配，也不代表整个依赖闭包或供应链安全。

**实际验证与边界。** 本轮核对当前 GitHub 父提交实际文件；协作 Linux Node 22.16.0 的六份原生工具 MJS 与 Dockerfile Git Blob 均和父提交记录一致，重新实际执行三组现有专项 28/28（155.51259ms，零失败、取消、跳过），未增加测试数量。未逐段重读当前错误复盘全文 2328 行，按 AGENTS.md 不开始本轮代码、测试或配置修改；以上为源码证据及下一步审核设计，不是实现完成。未取得真实工具镜像、固定平台清单、Docker 归档、实际安装链接、SBOM、漏洞或许可报告；无 Docker、固定 pnpm/Vite+，未执行正式全仓质量链或数据库操作。集中计划仍为 129 项，六项数据库及生产准入与工具内容、安全、启动标志均保持 false。继续原 Draft PR #308，不改变路线，实际构建、数据库操作与权限审批仍独立。

#### 11.8.23 原始 OCI 归档身份与文件系统层摘要审核候选

延续 11.8.22，仅新增纯内存审核器 `scripts/gateway-trust-db-native-archive.mjs` 和独立十项 Node 回归，不调用 Docker、不解包到宿主文件系统、不加载归档内程序、不连接数据库。外层初次候选固定 USTAR 普通文件及三个目录（根、blobs、blobs/sha256），明确校验头校验和、数据边界、零填充、双结束块、重复路径、条目数及白名单；未知扩展（PAX、GNU 长名、链接等）拒绝，不影响后续内层文件系统独立语义设计。外层上限 512 MiB、单层解压 512 MiB、累计 1 GiB、JSON 2 MiB、外层条目 1024、执行层 128、索引条目 16、每份证明层 32；这是未获得真实工具镜像时的保守候选预算，实机超限或格式变化须单独审阅，不自动扩大预算或改变既有 Sparkplug 审核器。可含 Docker 辅助清单 manifest.json/repositories，但不以其内容或名称证明原始目标，亦不宣称已审核辅助清单语义。

由 Buildx 原始描述符定位外层唯一目标，读取目标 Blob 原始字节；核对实际大小、SHA-256、媒体类型、平台 manifest、config，复用既有 reviewGatewayTrustNativeToolBuildOutput 严格绑定原始 Buildx 证据与 inspect 的传统配置摘要或 containerd 目标摘要。传统存储只有真实保留原目标才可通过，不接受重建清单冒充。逐层按 manifest 顺序校验实际 Blob、解压及 config DiffID（原始 tar、gzip、Zstd），只比较解压字节，不宣称已解析内层 TAR 语义。拒绝缺失/额外 Blob、外部 URL/内联描述符、错误大小/摘要、层顺序漂移及未知额外引用。索引允许既有身份审核规定的非执行证明描述符；校验其 manifest/config/in-toto Blob 实际存在与大小摘要，证明数量及已核对字节与可信签名/SBOM 审查分离。只接受实际完整单个 Zstd 普通帧、无外部字典，按 [RFC 8878](https://www.rfc-editor.org/rfc/rfc8878.html) 核对帧、窗口、块与校验尾部边界；其他 Zstd 帧形态保守拒绝，解码限制及消费长度分别验证。

实际协作 Node 22.16.0 首轮新增 8/8；局部 TypeScript 5.8.3 checkJs 报两条解压 info 返回类型诊断（TS2339），修改为 unknown 及实际结构收窄后通过。独立 Node 探针观察到 Zstd 带校验帧截断最后 1、2、4 字节仍可返回完整解压内容且报告全部截断输入已消费，不能只靠该返回值证明完整帧；新增单帧边界门禁及回归，详见 AI_MISTAKES E-261。最终原三组与新归档专项实际 38/38（207.319446ms，零失败、取消、跳过），两份新增 MJS node --check 与局部 checkJs 通过；测试使用合成 OCI 及真实 Node 哈希、gzip/Zstd 压缩/解压，不是实际 Docker 归档。最终新增源码 Git Blob c0dd435bf2c889a7a62e73fb74aafafc98efcff1，测试 07b7c071f0e0fd5431192e37e07276e260b789d0，与本地实测字节一致；既有六份原生工具文件与已核验父提交 Blob 不变。同步根只读边界专项与共享配置精确入口，JSON 及字符串一致性检查通过，集中预计 139 项（129+10）；正式 config:check、Vite+、中文及文档检查未执行。编码前重新读取错误复盘至 E-260。协作无真实 Docker、固定 pnpm/Vite+、真实工具镜像及实机存储证据。

本轮仅产出原始目标/层摘要审核纯函数，`layerDigestsVerified` 不代表 `imageContentVerified`；完整基础镜像前缀、内层文件及 pnpm 链接语义/依赖闭包、实际构建回执目录读取与 docker save 前后身份绑定、完整 SBOM/供应链/许可及漏洞审查、双容器隔离和原生同连接 SCRAM 仍待完成。真实工具内容、安全、启动及六项数据库/生产准入均保持 false。独立操作授权、原路线及 Draft PR #308 不变。

#### 11.8.24 原生工具构建回执四件套独立复验

原 Draft PR #308 新增 `scripts/gateway-trust-db-native-receipt.mjs` 及七项回归；仅从标准输入读取独立保留的原构建报告，固定确认参数 `--confirm-review-gateway-trust-native-tool-receipt`。严格限制随机证据目录名、普通有界单链接文件、四件名册及原报告 SHA-256，重新执行原 Buildx/inspect 回执审核并逐字段比较，再独立核对 20 项固定 Git Blob、两份包管理器归档和当前 Dockerfile/构建检查器字节摘要；读取后再次核对原始四件字节，不搜索任意路径或覆盖证据。Git 读取请求禁止延迟拉取，不自动下载材料；固定对象缺失或当前构建定义变化应拒绝。报告仅证明与独立提供的原回执及固定材料一致，`sourceAuthenticated=false`，不是签名、同机恶意修改防护或实际镜像证据。未调用 Docker、数据库或写入原证据。

协作 Linux Node 22.16.0 五组实际 45/45（264.964054ms，零失败、取消、跳过），三份修改/新增 MJS 语法通过，TypeScript 5.8.3 局部 checkJs 通过（未恢复的 Docker Runner 仅用局部声明替身）；首次检查发现测试报告字面类型推宽，使用实际准备器返回类型修复，见 E-262。七项新增回归使用实际本机临时文件、原构建回执编排和 Node 子进程；Docker 及正向固定材料加载为替身，不代表两份真实 bootstrap 归档或固定构建已实测。三个实测 Git Blob：receipt e7c84c130e723fa4b41d7176088ab9dd6d39ef0a、cases 817d514525614edcf1c4bc3cbe68939777662e9b、build-run bf1814960afff18fbe2dcb54b7f0a264c904360f（后者仅导出两个既有文件读取 helper）。编码前重新分段读取当前错误复盘至 E-261。同步根脚本及共享配置精确命令，JSON 与入口接线静态核对通过；集中预计 146 项（139+7），未实际运行完整 config:check、Vite+、中文及文档检查。下一步接入完整本地镜像 ID 的实际 docker save 和导出前后 inspect 绑定；独立基础层、内层文件系统及 pnpm 链接/完整依赖、供应链和 SBOM、实际双容器隔离与同连接 SCRAM 仍待完成。内容、安全、启动及六项数据库/生产准入保持 false，不合并、不初始化、不改变路线或独立授权。

使用时由维护者另行保留原构建输出 JSON 并通过标准输入交给 `pnpm run db:prisma8:gateway:native-tool:receipt --confirm-review-gateway-trust-native-tool-receipt`。实际入口不进入默认 ready；只有离线回归进入原只读边界专项。无原回执不得自动重构、选择最近目录或直接启动后续动作。

#### 11.8.25 原生工具镜像导出及前后身份绑定候选

独立入口 `db:prisma8:gateway:native-tool:export` 仅接受固定 `--confirm-review-gateway-trust-native-tool-export`，从标准输入读取独立保留的原构建报告。先复验原四件套及固定输入，再复用共享本机 Docker Runner 的同一命名管道，按完整镜像 ID 执行 inspect、image save、inspect，不使用可变标签、平台筛选、pull、load、构建或启动。两次 inspect 的完整解析对象均须与构建原快照深相等；分别记录原始字节 SHA-256，不要求 JSON 排版相同。原始二进制 stdout 流按 512 MiB 上限写入独占普通临时文件，同时记录长度与 SHA-256；检查输出 2 MiB、诊断 1 MiB，分别设置 30 秒及 900 秒进程截止，超时或超限终止并独立确认关闭，任何额外 stderr、空输出或非零退出拒绝。复读归档核对管道长度及摘要，复用原始 OCI/逐层 DiffID 审核，再复验原回执，删除本次临时归档后才可报告 GATEWAY_TRUST_NATIVE_TOOL_IMAGE_EXPORT_REVIEWED。原构建材料不覆盖、不清理，候选镜像保留。

协作 Linux Node 22.16.0 已恢复上一轮两份本地候选，先实际复跑原 12/12，再增加正确确认参数下的真实 CLI 子进程回归。旧回执模块未导出 readOriginalReport，新增用例复现 0/1（退出 1，通用脱敏错误），仅补齐该函数 export 后完整新专项实际 13/13（916.252931ms，零失败、取消、跳过）。三份 MJS node --check 通过；TypeScript 5.8.3 对新增两份 MJS 局部 checkJs 通过（四份依赖声明替身）。CLI 回归使用真实导出和回执源码，其他五个未恢复模块使用调用即退出 97 的局部运行替身；无真实 Docker、固定 Git 材料或数据库访问。三个最终实测 Git Blob：export 35f88675e7ab6f499db71365bc48bc37d0a1604f、cases 3990f26760be3df0cc20c07c870f36c0cfbbcacb、receipt 2bf0eccb4cc9c0d61918f20f2220914b0b36654d。共享配置精确入口及 package JSON 静态核对通过，ready 原命令不变；集中预计 159 项（146+13），本轮仅实际执行上述 13 项，不把上轮历史实测累加为本轮通过。正式 config:check、Vite+、中文、文档、真实 Docker 归档尚待维护者集中验收。 接线遗漏见 AI_MISTAKES E-263。原错误复盘已重新取得全文并筛查相关条目，未逐段重读全文；本轮恢复既有候选并仅补齐入口、回归和文档。

此次仅完成本机镜像原始归档导出和前后身份绑定代码候选。全量 inspect 对比采取保守策略，标签或其他目录字段变化也拒绝；不自动重新打标签或放宽字段。进程关闭未确认仍失败；临时文件逻辑删除不承诺物理安全擦除或抵御同机管理员。传统存储若不能取得 Buildx 原始目标仍拒绝。基础镜像前缀、内层文件系统及 pnpm 链接、完整依赖闭包、SBOM/许可/漏洞、双容器隔离及同连接 SCRAM 仍待完成。所有内容、安全、启动及数据库/生产准入保持 false；不初始化、不执行真实数据库写入、不合并、不改变 ADR-0080 原路线及独立操作授权。

#### 11.8.26 独立基础镜像元数据及候选层前缀复验

固定锚点与现有 Dockerfile 一致：构建 bookworm 索引 sha256:5711a0d445a1af54af9589066c646df387d1831a608226f4cd694fc59e745059；最终 bookworm-slim 索引 sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d。依据 [OCI Image Index](https://github.com/opencontainers/image-spec/blob/v1.1.1/image-index.md)、[Manifest](https://github.com/opencontainers/image-spec/blob/v1.1.1/manifest.md) 和 [Config / DiffID](https://github.com/opencontainers/image-spec/blob/v1.1.1/config.md)，先按固定索引原文 SHA-256 绑定索引，再选唯一 Linux AMD64 无变体平台；核对清单/config 描述符媒体类型、长度、原文摘要及配置平台，拒绝外部 URL/内联描述符、重复或歧义平台、非法 DiffID、数量或顺序错误。索引限制 64 项，基础层 1～127、候选最多 128；未知索引形态或实际超限先拒绝，按取得的原始证据独立评审，不自动放宽。构建阶段 bookworm 元数据仅独立审核，不推导其实际执行身份。未来真实取证应由固定官方 `library/node` Registry API 按索引摘要取得原始响应字节，按其中 AMD64 描述符摘要取得 manifest，再按 config 描述符摘要取得 blob，分别原样保存于以上目录；禁止使用重新序列化的 JSON、浮动标签、候选 inspect 或伪造摘要代替。当前未取得这六份官方原始字节，未增加自动联网下载或改变镜像版本。

新增 `scripts/gateway-trust-db-native-base.mjs` 及独立入口 `db:prisma8:gateway:native-tool:base`，唯一确认参数 `--confirm-review-gateway-trust-native-tool-base`，标准输入仍为独立保留的原构建报告。固定两组原始证据分别为 `.artifacts/gateway-trust-native-tool/base-evidence/bookworm/` 和 `.artifacts/gateway-trust-native-tool/base-evidence/bookworm-slim/`，每组严格只允许 `index.json`、`manifest.json`、`config.json` 三个普通单链接文件，每份最多 2 MiB，复用原固定目录/文件身份读取器；已有目录被 Git 及 Docker 构建上下文忽略。先于 Docker 读取并审核两组证据，原构建报告和候选归档沿 11.8.24/25 同次复核，按完整 ID 导出，不使用标签或平台筛选；只在同次真实归档的 buildMetadataBound、layerDigestsVerified 均成立、层数一致且存在新增层时，对运行基础镜像的完整有序 DiffID 与候选归档前缀逐一比较。压缩层描述符摘要及大小是否完全相同另行报告，不将正常重压缩等同于 DiffID 漂移。基础前缀失败仍让原只读导出完成回执后置复核及临时归档回收，随后拒绝；原导出失败不冒称回收完成。成功返回前再次读取并比较两组六份原始字节；任何漂移、额外文件、身份或摘要异常均拒绝。

协作 Linux Node 22.16.0 首轮新增 12/12；强化正确确认参数下真实 CLI 空回执的固定诊断后，实际复跑新增基础层 12 项与既有导出 13 项，共 25/25（1014.674464ms，0 失败、取消、跳过），两份新增 MJS node --check 通过。真实 Node 子进程、临时文件、硬链接拒绝、既有 readBounded/fixedDirectory、原镜像导出编排及原回执读取入口实际执行；正向基础元数据为独立合成 JSON，候选 OCI 审核端口、Docker 与正向回执为替身，真实材料和归档尚未取证。局部 TypeScript 5.8.3 checkJs 通过（四份依赖声明替身），原中文检查器实际扫描新两文件加六个空配置占位，8 个受检文件通过，不能代替全仓 messages:check。实测新增源码 Blob 375649292e1e6b228d90c2da55450082c48a0432、测试 Blob 93af1824ca22533a43657028c0111e965849135c；既有导出源码 35f88675e7ab6f499db71365bc48bc37d0a1604f、导出测试 3990f26760be3df0cc20c07c870f36c0cfbbcacb、回执 2bf0eccb4cc9c0d61918f20f2220914b0b36654d、构建读取器 bf1814960afff18fbe2dcb54b7f0a264c904360f、Dockerfile 5ec7335892d146701eac357049b4fea3dd523dc3 与当前父提交一致。未恢复的模块仅用于无副作用拒绝替身，不纳入 Git。同步根 package 与共享配置精确断言，ready 原命令不变，真实入口不接入默认质量链；集中预计 171 项（159+12），本轮实际仅 25 项，正式 config:check、Vite+、全仓中文及 docs:check 待集中验收。重新取得当前 AI_MISTAKES 全文并筛查 E-169/E-171/E-235/E-236/E-258/E-261/E-263 等相关条目，未逐段通读全文；本轮无新增已确认代码事故，不虚构 E 编号。

实际成功时才报告 GATEWAY_TRUST_NATIVE_TOOL_BASE_PREFIX_REVIEWED、buildBaseMetadataVerified、runtimeBaseMetadataVerified、runtimeBaseLayerPrefixVerified、baseEvidenceRechecked；此为固定元数据与候选实际解压层的前缀证据，不表示独立基础层全部 Blob 已取得、构建阶段执行已认证、签名/SBOM、内层文件系统语义或完整供应链安全。baseImageVerified、buildStageExecutionVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入仍为 false。不自动 pull、build、load、启动容器或连接/初始化数据库，不更改既有构建定义、锁文件、导出入口或原路线。下一批继续内层文件系统、whiteout/链接及 pnpm 依赖语义审核，后续完整依赖/SBOM、双容器和同连接 SCRAM；真实操作独立授权，PR #308 保持 Draft，不合并。

#### 11.8.27 内层 TAR 文件系统模型及 pnpm 依赖链接审核

在原 OCI 摘要审核内部复用已校验 DiffID 的解压字节，新增独立内存文件系统模型与 pnpm 依赖链接审核，不改变旧摘要入口；不向宿主解包或执行文件。依据 [OCI Image Spec v1.1.1 Layer](https://github.com/opencontainers/image-spec/blob/v1.1.1/layer.md)，先应用同层 whiteout/opaque whiteout 对下层的删除，再应用本层普通条目；预检所有声明条目的同层祖先，拒绝非目录父路径、通过符号链接写入、重复/穿越/控制字符路径。支持 USTAR 前缀、局部 PAX 的 path/linkpath 及三个时间字段的有限验证；未知 PAX（包括 xattr/ACL/capability）、GNU 扩展、特殊设备等未支持语义拒绝。非空目录替换须显式 whiteout。同层先出现的普通文件可作为硬链接目标，验证模式/uid/gid 与依赖区域，拒绝前向及跨层硬链接；后续覆盖源文件不改变已有别名身份。记录可见普通文件 SHA-256、大小、权限、所有者、链接身份与清单摘要；隐式目录属性不推定。系统目录链接仅做词法检查，不声称全部系统链接已解析。最终两个依赖根 /workspace/node_modules、/workspace/apps/server/node_modules 须为普通目录，依赖区所有存活符号链接按路径分量动态解析，只允许相对链接及两根间必要祖先路径；拒绝越界、悬空、绝对目标、非目录经过、循环和祖先链接。单层 512 MiB、累计 1 GiB、128 层、300000 条目/节点预算及累计路径 64 MiB；单路径 4096 UTF-8 字节、128 分量、单分量 255 字节；局部 PAX 64 KiB/16 字段；链接 40 跳、单链接 4096 步、累计 4000000 步及队列 256。模式中的 setuid/setgid 计数用于后续审核，并非批准。

独立 CLI `pnpm run db:prisma8:gateway:native-tool:filesystem -- --confirm-review-gateway-trust-native-tool-filesystem` 使用原留存构建报告标准输入，复用独立基础层、回执和完整镜像导出链路。成功时才签发 GATEWAY_TRUST_NATIVE_TOOL_FILESYSTEM_MODEL_REVIEWED、innerTarModelVerified、dependencyLinkTargetsVerified，并保留基础前缀证据；成功路径完成回执和基础证据后置复核及临时归档回收；模型拒绝路径也回收，但不宣称后置复核完成。真实入口不加入 ready；旧摘要入口不改变。filesystemSemanticsVerified、dependencyClosureVerified、baseImageVerified、buildStageExecutionVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入仍为 false。实际 workspace 依赖链接及新增层载荷尚未取得，不推定官方镜像布局已符合模型，不复制源码或删除链接。

局部 Node 22.16.0：首轮模型 11/12，复现同层符号链接父路径与 whiteout 冲突未拒绝，修复预检后模型 12/12（81.69759ms），新完整专项 17/17（449.227392ms）；最终三组实际 42/42（1111.268934ms，0 失败、取消、跳过；新 17、基础层 12、导出 13）。四份 MJS node --check 通过；TypeScript 5.8.3 局部 checkJs 通过（Docker Runner、构建读取器、回执三份局部声明替身）；原中文检查器在四份变更代码及六份空配置占位文件的独立夹具中实际检查 10 个文件通过，不代表全仓通过。运行复用真实 OCI、身份、基础层、导出、回执及构建读取器代码；未恢复的构建模块和 Docker Runner 使用调用即退出 97 的运行替身，未提交替身。正向使用合成 OCI raw/gzip/Zstd、独立合成基础元数据、回执端口替身及真实 Node 二进制子进程代替 Docker，覆盖恶意内层摘要自洽拒绝、回收及 CLI 空报告拒绝。此前独立归档专项文件恢复遇压缩传输距离错误（E-171 类），未重新执行该旧专项 10 项；恢复的实际归档与身份模块 Blob 已核对。没有真实 Docker、官方六份基础原始元数据、固定 Git 材料或数据库访问；固定 pnpm/Vite+、全仓 config:check/messages:check/docs:check 及真实归档待集中验收。重新获取 AI_MISTAKES 全文并筛查相关条目，未逐段通读。

最终实测并上传的 Git Blob：filesystem db0c8884b698b970b5e9e7876f620363ea860713、filesystem-run 020ad301cc26a4106b12bb3530e2f354cf37255b、filesystem cases c667e9b6c4252f4c0329763f9c5477b4ee6bdc20、archive 665ec07aba52401e2921ec43dff4fcadb9b7bc64。根 package JSON 和共享配置精确命令静态核对通过，ready 原值不变。集中预计 188 项（171+17），不把历史实测累加为本轮通过。

下一批继续原路线的内层载荷与依赖闭包：固定新增层路径、包清单与实际文件及链接关系、权限/敏感载荷审核，再继续 SBOM/供应链、双容器和同连接 SCRAM。保留真实操作独立授权，不自动 pull/build/load、启动容器、连接或初始化数据库；不改构建定义、锁文件或 main。PR #308 保持 Draft，不合并。

#### 11.8.28 固定新增层载荷与三包实际文件绑定

新增固定载荷模型及独立入口 `db:prisma8:gateway:native-tool:payload`，唯一确认参数 `--confirm-review-gateway-trust-native-tool-payload`，标准输入仍为独立保留的原构建报告。生产入口先复用 readNativeToolBuildInputEvidence 重新取得固定 Git 材料及两个原始归档证据，再复用原基础镜像元数据、回执复验、完整 ID 导出及后置复核。按独立运行基础镜像的有序 DiffID 分隔基础/新增层，拒绝错误、稀疏及越界列表；同次归档实际解压层摘要前缀匹配后才签发有限载荷报告，外层编排仍执行完整基础描述符/前缀复核。仅复用内层模型的解析、元数据和链接解析，不重复解包、不执行归档文件；原摘要、基础层和文件系统入口行为保留。

新增层仅允许 /workspace、/workspace/apps、/workspace/apps/server、/workspace/evidence 及两个固定 node_modules 根与其子路径，以及 Server package.json、input-evidence.json、evidence/tool-payload.json 三个固定普通文件。基础镜像不得预置 /workspace，新增层不得 whiteout/opaque、额外系统目录或项目源码、明确敏感文件名（.git、.env 及 .env.*、.npmrc、id_rsa/id_ed25519/id_ecdsa）；非符号链接不得组/其他可写，拒绝 setuid/setgid/sticky 位，除证据目录及探针文件可在 root:root 与 10000:10000 间受限装配外，其余条目 root:root。固定六个目录须有显式属性，最终证据目录及文件属 10000:10000。其余隐式目录属性仍未知；敏感名称拒绝不是完整内容秘密扫描。仅收集固定三文件与三包候选清单原文，单文件限制 2 MiB（输入证据）、64 KiB（探针）、256 KiB（其余清单），累计 16 MiB、64 项且不接受重复路径或选定文件硬链接替代；原模型资源预算不放宽。实际镜像若存在其他合法目录、权限、硬链接或格式，须按真实证据另行审阅，不自动降低门禁。

固定 Server Manifest 原文 1848 字节，Git Blob 58880a329e51501bbcb4b72d0288da1f4e30d2af，独立 SHA-256 918e812b2d3b57aa4b771a4ede9ca678a5b4653ebe7735b18af1f501cda65d23，模式 0444；实际原文同时核对固定 Git Blob、大小、独立构建输入报告的摘要。镜像内 input-evidence.json 与独立复验的完整输入 report 语义深相等，不依赖镜像自报。通过同一已封存内存模型，按实际 pnpm 链接解析 Server 的 prisma@8.0.0-rc.35、@prisma/orm-postgres@8.0.0-rc.25、pg@8.23.1，要求最终位置为根虚拟存储内单槽位的对应包目录，按实际包清单名称、版本及原文摘要验证；Prisma bin 仅规范相对路径，实际普通非空入口文件摘要和基础 /usr/local/bin/node 普通可执行文件摘要，与探针的 packages、nodeSha256、cliSha256 及所有关闭标志精确匹配。探针 stdout/stderr 摘要仅校验格式，不取得其原始输出、不重新执行 Node/Prisma，versionProbeOutputVerified=false；不宣称二进制版本、全部依赖或供应链已认证。

协作 Linux Node 22.16.0 先复跑上一轮三组 42/42（1174.382783ms）。接入固定载荷时首轮原三组 41/42，旧导出真实 CLI 退出 13 而非预期 1，定位归档静态引用基础层编排模块、基础模块又引用正在动态加载归档的导出入口，形成顶层 await 依赖环（E-265）。删除该反向导入，以有界独立 DiffID 列表在原归档内复核前缀，基础编排仍独立验证原完整证据；原三组恢复 42/42（990.990627ms）。新增 10 项并入已有 filesystem cases，完整该组 27/27（917.696827ms），最终三组实际 52/52（1108.85038ms，0 失败、取消、跳过）。五份变更 MJS node --check 通过；TypeScript 5.8.3 局部 checkJs 通过（原三份局部依赖声明替身，回执声明增加实际已存在的输入复验导出）。原中文检查器 Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在五份变更代码及六份空配置占位文件上实际检查 11 个文件通过。正向测试使用从固定 Git Blob 还原并重算一致的真实 Server Manifest 金样，其余包清单、Node/CLI、OCI 和独立基础/输入证据为合成夹具；真实 Node 子进程二进制、原归档/文件系统/基础层/导出编排及回执空报告入口实际执行，Docker、正向回执、固定材料加载使用替身。测试子进程参数改用 gzip 后 Base64，仅为避免 Windows 长命令行，子进程仍输出原始归档字节。独立旧归档十项未在本轮执行；无 Docker、官方六份元数据、实际固定材料或数据库访问。固定 pnpm/Vite+、全仓 config:check/messages:check/docs:check 及真实归档待集中验收。重新取得 AI_MISTAKES 当前全文并核对最新 E-264 及上一轮已读取的相关条目，未逐段重新通读全文。

最终实测源码 Git Blob：payload a46726498b6be86b91990d1bf6022ce95f2cf77f、payload-run da9a73c8ebfddb06e3d87db889daf00b7d3ff6af、filesystem b8cd334d1b8d164e9e5b4c956666c50a0ed59013、archive 6ab7ceffa9dfdde6778ad8f43a115039dd93cb4e、filesystem cases c7bdacfb31505ce3c2b90b20c7dab168e6971d09。根 package JSON 与共享配置精确断言静态核对通过，原 `test:gateway:trust:boundary` 及 ready 字符串不变；真实新入口不进入默认质量链。集中预计 198 项（188+10），本轮实际仅 52 项，不把历史实测累加。

实际入口成功才签发 GATEWAY_TRUST_NATIVE_TOOL_FIXED_PAYLOAD_REVIEWED、addedPayloadPolicyVerified、fixedInputEvidenceMatched、fixedToolFilesMatched 等有限证据。保留原基础前缀、内层模型、原始回执及临时归档回收证据；拒绝路径回收但不宣称后置复核完成。filesystemSemanticsVerified、dependencyClosureVerified、baseImageVerified、buildStageExecutionVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入保持 false。下一批继续按固定双文档锁核对实际包清单、peer/optional 及依赖链接闭包、实际包身份与文件完整性，再推进 SBOM、许可/供应链、双容器隔离与同连接 SCRAM。真实 workspace 链接仍未核验，不复制业务源码、不删链接、不改锁、构建定义或既定路线；不自动 pull/build/load、启动容器、连接或初始化数据库；PR #308 保持 Draft，不合并。

#### 11.8.29 固定双文档锁的三工具预期依赖图

新增独立固定锁预期图候选 `scripts/gateway-trust-db-native-lock-graph.mjs` 与 `gateway-trust-db-native-lock.mjs`。入口 `pnpm run db:prisma8:gateway:native-tool:lock -- --confirm-review-gateway-trust-native-tool-lock` 只接受唯一显式参数，从本机固定 Git Blob 读取原始字节（禁替换对象、禁 lazy fetch、禁交互，10 秒与固定字节预算），复用原 nativeToolSourceFiles 及 reviewNativeToolSourceFile，先核对长度、Git 对象及独立 SHA-256，再解析完整固定 UTF-8 字节；不读取当前工作区锁文件，不加载候选镜像解析器，不安装依赖。成功才输出 GATEWAY_TRUST_NATIVE_TOOL_EXPECTED_LOCK_GRAPH_REVIEWED、固定输入及有序预期图的 SHA-256。固定双文档锁的有限解析器只处理已审查形态，不作为通用 YAML 解析器，不接受任意锁作为生产证据。第一文档的引导锁与第二文档工作区锁分离，解析第二文档 apps/server 的三固定入口及其可达快照、完整嵌套 peer/补丁键、别名边、包完整性字段、直接 peer 声明、传递 peer 提示、可选标记、Linux x64 glibc 平台限制，拒绝重复/缺失/歧义引用、不可满足的必需边或 peer、可达的未支持内置依赖等；不重新实现 semver 或推定实际安装情况。

固定源提交 380b605e2f292128df17b0db56c5062bd3f4bf08 的锁原文 335065 字节，Blob c84d33e449f228fee0e2818966603a8713d78efb。协作连接器取得该原文并重新创建同内容 Blob，实际 SHA 一致；以生成候选源码的同一纯解析函数在 V8 执行实际原文，240 个兼容可达快照（200 必需边可达、40 仅经可选关系可达）、364 条兼容边（含 43 peer、33 optional）、68 个被平台排除的快照/68 条平台排除边、29 项 Server 直接依赖含 2 条 workspace link，命中固定 @mapbox/node-pre-gyp@2.0.3 补丁上下文。这是三固定工具的预期图，不是全部 Server/根工作区安装名册或实际镜像包数量；未验证可选包是否真实安装、peer 版本范围是否满足、包归档原件、补丁后文件及实际链接。

协作 Linux Node 22.16.0 新增十项专项首次实际 9/10，正向夹具预期少算 optional 返回 Prisma 的循环边，实际兼容边 8 条；修正预期计数及无效重复字符串替换后实际 10/10（215.899735ms，0 失败、取消、跳过），三份新增 MJS node --check 通过，TypeScript 5.8.3 strict checkJs 局部通过。Graph 模块为本地完整实测源码；固定锁 CLI 局部依赖使用原固定材料记录及实际校验函数的精简副本，未恢复完整构建模块；本地真实 Git 缺失对象拒绝及 Node CLI 缺确认拒绝通过，真实完整固定 Git 对象正向 CLI 未执行。完整实际锁的纯函数执行为 V8 而非 Node 全入口；未实际复跑旧 198 项、全仓 Vite+、中文文案、config:check、docs:check、Docker 或数据库。已重新读取当前相关文档与错误复盘相关条目，未逐段重新通读全文。新增测试已接入既有 test:gateway:trust:boundary，并同步共享配置精确断言，package JSON 静态核对通过；ready 原字符串不变，真实固定 Git 复验独立执行。集中预计 208 项（198+10），本轮实际仅 10 项。

本地最终 Git Blob：lock-graph 078afd78f0e42b77d913eae0b734f0aaca1e3355、lock a5727b0c3dc1f19c2443d9272a7d4299cd849a05、lock cases f58c804f51b9309abb38c53a6c2613c597b7a24f，均与创建的远端 Blob 一致。

本批仅固定预期图，不把推导结果作为真实安装图或完整依赖闭包通过。actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 和六项数据库/生产准入保持 false；不改固定锁、构建定义、真实载荷审核或原路线。下一批按实际虚拟存储包清单和链接逐边比对预期完整快照，明确平台不符、缺失可选包、同名不同 peer 上下文、workspace 悬空及额外载荷的边界，再进入包文件/SBOM/供应链及双容器和同连接 SCRAM。仍需独立真实操作授权，PR #308 保持 Draft、不合并。

#### 11.8.30 三工具实际依赖图与固定快照结构匹配

新增 `gateway-trust-db-native-dependencies.mjs` 及独立入口 `db:prisma8:gateway:native-tool:dependencies`，唯一确认参数 `--confirm-review-gateway-trust-native-tool-dependencies`，标准输入仍为独立原构建报告。先独立读取固定 Git 锁与构建输入报告，精确核对源提交、唯一锁文件记录（路径、Blob、大小、SHA-256）及预期图摘要，复制独立图；随后复用同次 OCI 摘要、基础层、固定新增载荷、实际三工具文件及原回执审核。原载荷、归档和导出编排增加可选内部预期图参数，原入口不传图、行为不扩展。只在原内层 TAR 解析观察器中读取新增层的规范虚拟槽位 package.json 原文，单份最多 256 KiB、最多 3000 份、累计 32 MiB；拒绝重复、硬链接替代及非普通文件。封存后核对实际最终文件长度及 SHA-256，新增只读目录直属项枚举（依赖根内普通目录、封存后使用，返回冻结排序名称），不解包、不执行候选 JS、不增加 Docker 命令。

从 Server 三固定入口沿实际符号链接进入根 .pnpm 单槽位的对应包目录，保留完整快照键，不推定槽位名称编码；快照到路径、路径到快照及槽位到快照均为唯一绑定，拒绝普通目录替代链接及提升目录伪装槽位。对遍历包逐项比较实际清单名称、版本、依赖声明名、peer 声明及可选性；实际必需声明不得被锁的可选关系弱化，未锁定声明拒绝（未安装的可选 peer 除外），拒绝缺失必需链接及平台排除链接。兼容可选边省略时拒绝已建模根和提升位置的同名回退候选；实际装配的可选子图仍递归核验其必需边。访问槽位的实际包入口名册必须与本包和已装配锁定边一致，拒绝额外入口、非普通作用域目录、包内嵌 node_modules；.bin 辅助目录仅核对类型，不审核脚本内容。其他未遍历规范清单数量单独记录，不把三工具预期图（240 个兼容快照）当作完整 Server/根安装名册；不解释 semver、未证明真实运行时解析与传递 peer 上下文的全部语义，实际包归档与补丁后文件真实性留后续。

协作 Linux Node 22.16.0 实际运行新增比较核心 12/12，再按真实远端 Blob 恢复原内层模型并增加封存目录、真实 USTAR 相对符号链接、悬空 workspace 与多余入口回归，14/14；补齐独立锁绑定与同槽位普通目录替代拒绝，最终两组实际 26/26（新增 16、既有固定锁 10；265.362996ms，0 失败、取消、跳过）。真实锁解析器及真实内层 TAR 模型参与新增测试；锁、包清单、归档层为合成夹具，部分纯比较用例使用封存接口替身。四份本地变更 MJS node --check 通过，核心、测试及其导入的锁图/文件系统模块 TypeScript 5.8.3 strict checkJs 局部通过。原构建模块仍为前批精简固定材料校验副本，仅用于旧锁专项。恢复文件时一次 Base64 传输截断导致 Incorrect padding，未生成候选文件；改用原文恢复并重算原 Blob b8cd334d1b8d164e9e5b4c956666c50a0ed59013，增加目录接口后精确匹配远端 Blob，记录 E-267。未恢复完整 OCI、载荷及 Docker 编排源码到本地；这三份接线的变更通过远端原文锚点逐项静态核对，未实际运行新 CLI 全导入、正向 OCI 编排、正式全仓类型/Lint/中文/文档、真实 Docker、实际包和数据库。已获取当前错误复盘并筛查相关条目，未逐段重新通读全文。

本地最终实测/检查字节 Blob：dependencies ebaca580c01f5c5c0b857ecc7818112519a99ded、cases 22c42660c4f75a93430f9213b8ba21de0e94f3e0、filesystem af5c20a0ec4314d1404ec81380cb7efe849081a2、dependencies-run 49ab9c1afb06668f8ceb4f657ca911b1d14cd672（该入口仅语法检查）；远端静态接线 payload 7590f6f37c1e0589c40eadcc01098c744de61e3d、archive fc252860eee62652e50cd7e2ce40adcd505fbdf0、payload-run 2adf41bc8dc7d90c024a51c890893d4da3dc869c。同步 test:gateway:trust:boundary 与共享配置精确断言；ready 原命令不变，实际入口独立确认。集中预计 224 项（208+16），本轮实际仅 26 项。

真实入口成功须同时满足同次三工具图结构、原载荷、独立基础层前缀、原回执及归档回收，最后再次读取并深比较独立固定锁报告；签发 GATEWAY_TRUST_NATIVE_TOOL_ACTUAL_GRAPH_REVIEWED、actualToolGraphMatched、实际图 SHA-256、各类边及未遍历清单数量、expectedLockEvidenceRechecked。所有 actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入继续 false；固定 workspace 悬空链接按原内层模型拒绝，不复制源码、不删除链接、不改锁或构建定义。下一批优先完成真实归档编排离线回归和完整安装名册边界，再推进独立包归档完整性及补丁后文件审核、SBOM/许可、供应链、双容器隔离与同连接 SCRAM；真实操作独立授权不变。PR #308 保持 Draft，不合并。

##### 11.8.30 补充：原生 Node 同次归档离线集成复验

对 PR #308 源码提交 `1755d620a12cb2f5de61ced5623cc66adfc7d9f2` 补齐协作环境取证。上次 V8 适配探针 8/8 未落入分支文档，不作为原生 Node 测试证据。本次 GitHub 连接器恢复原始生产 MJS 15 份并逐一重算 Git Blob 后写入独立临时目录：dependencies-run、lock、lock-graph、dependencies、payload-run、payload、filesystem-run、filesystem、archive、tool、base、export、build、receipt、build-run；Linux Node 22.16.0 的 node --check 15/15。未恢复 docker-opcua-lab.mjs，不执行会进入真实 Docker 装配的有效输入 CLI。真实 dependencies-run CLI 以缺失确认、重复确认、替代确认和正确确认但空标准输入四种方式执行，4/4 均退出 1、标准输出为空、固定脱敏错误符合预期。

本地临时 node --test 集成探针使用实际恢复模块、固定 Server 清单 1848 字节（Git Blob 58880a329e51501bbcb4b72d0288da1f4e30d2af，SHA-256 918e812b2d3b57aa4b771a4ede9ca678a5b4653ebe7735b18af1f501cda65d23）、合成双文档锁及同次 USTAR/OCI 三层（raw、gzip、zstd）；独立输入、锁报告、基础材料及原回执为测试夹具，导出端口使用真实 Node 子进程输出合成字节，不连接 Docker。完整装配匹配 7 快照、8 边；缺省可选包的传统镜像身份匹配 6 快照、6 边、缺省可选边 1；两者平台排除边 1、未装配可选 peer 2。覆盖别名、补丁身份、不同 peer 槽位、可选依赖环路和 Linux 平台限制。成功验证实际图、固定载荷、基础前缀、回执后置、锁后置及归档回收；全部闭包、包文件、安全及准入标志仍 false。错误锁摘要在任何导出前拒绝；锁、原回执及基础材料后置漂移分别拒绝并回收；额外槽位入口与压缩层 Blob 篡改拒绝并回收；原载荷入口保持兼容且不产生实际图匹配标记。首次探针 6/9，因临时合成版本探针 ACL 字段误名导致三项正向场景拒绝，仅修正临时夹具字段为 baselineAclVerified；进一步精确核对负向阶段计数与导出参数，最终 9/9，0 失败、取消、跳过（1015.055529ms）；临时归档均回收。原始模块不改，未将临时探针写入仓库，既有集中预计 224 项不变，本轮额外实际取证 13/13（CLI 4 + 集成探针 9），不得计作 224 项完整通过。

GitHub DNS 直连失败、完整工作区及 pnpm/Vite+ 未恢复；未重新逐段通读错误复盘全文，故本轮不修改生产代码、正式测试、配置或锁，仅补充文档。未执行固定真实锁 240 快照全装配、真实 Docker、真实包、全仓质量链或数据库；测试报告中模拟端口的 Docker 相关字段不构成真实访问证明。后续按既定次序推进完整安装名册边界、独立包归档及补丁后文件、SBOM/许可和供应链审核，再推进隔离与 SCRAM。独立真实操作授权不变；PR #308 保持 Draft，不合并。

#### 11.8.31 完整安装名册范围与独立包文件真实性边界（设计取证）

固定构建源提交 `380b605e2f292128df17b0db56c5062bd3f4bf08` 的双文档锁、Workspace 配置及补丁原件分别为 335065、2719、3666 字节，Git Blob 分别为 c84d33e449f228fee0e2818966603a8713d78efb、1a57797921592a12c6e86d990cd88bffa5fd26dd、a6ab3f8af21e1dcdaec38da6bf509cc130d9119d；协作 V8 独立复算 Git SHA-1 三份一致。以固定源码提交 `e613018cc97fbab897ac3ca9904a6b012d9b5b8f` 的实际 lock-graph 模块（Blob 078afd78f0e42b77d913eae0b734f0aaca1e3355）的分区、包身份、导入器、包元数据、快照及平台函数开展只读范围分析。第一文档仅引导包管理器，17 包/17 快照，不加入运行工具锁名册；第二文档 17 导入器、917 包/917 快照，逐条元数据及快照解析均成功，无引用歧义。固定平台为 Linux x64 glibc。按全部直接依赖（含开发依赖）以及平台兼容的锁边推导，非实际安装：

| 预期范围                      | 兼容可达快照 | 必需关系可达 | 仅可选关系可达 | 兼容边 | 平台排除快照 |
| ----------------------------- | -----------: | -----------: | -------------: | -----: | -----------: |
| 原三工具                      |          240 |          200 |             40 |    364 |           68 |
| Server 导入器                 |          519 |          486 |             33 |    889 |          111 |
| Server、Core、TSConfig 导入器 |          533 |          488 |             45 |    926 |          111 |
| 再包含根及 Tooling 导入器     |          533 |          488 |             45 |    926 |          111 |
| 全部 17 导入器                |          786 |          771 |             15 |   1762 |          131 |

联合五导入器含 36 条外部直接引用（29 个不同快照）、5 条 workspace 引用、109 条兼容 peer 边、71 条兼容 optional 边、118 条平台排除边；较三工具图增加 293 个兼容快照。五导入器是用于验证布局的候选覆盖范围，而非 pnpm 12.23.0 实际选中根项目、提升规则或最终镜像安装数量的承诺。全工作区锁内 `@tailwindcss/oxide-wasm32-wasi@4.3.5` 包元数据含六项 bundledDependencies，未落入五导入器候选范围；禁止把整个工作区锁当作无条件安装白名单或因兼容平台推断内置包已审核。实际固定图仍含 @mapbox/node-pre-gyp@2.0.3 补丁标识；锁内旧 @prisma/client@7.10.1 是 @nestjs/terminus 快照的可选 peer 取证线索，不据此恢复旧数据库兼容或迁移开发。

固定 Dockerfile Blob 5ec7335892d146701eac357049b4fea3dd523dc3 使用 pnpm fetch 后的 `install --filter @adui/scada-server... --offline --frozen-lockfile --ignore-scripts`，最终只复制根及 Server 两棵 node_modules、固定 Server Manifest 和输入报告，不复制工作区包源码/目标目录。Server 锁直接含 @adui/scada-core、@adui/tsconfig 两个链接；根含 @adui/tooling、@adui/tsconfig；Core 自身还引用 TSConfig，但其独立 node_modules 不在最终复制名册。若这些根/Server 相对链接实际保留，则现有封存模型因目标越出两个批准依赖根拒绝，不得把锁文件含 workspace:* 理解为可以越界。实际 Docker 最终布局、根项目安装状态、提升目录、链接是否保留尚未取得。当前 Linux Node 22.16.0 用实际 filesystem 模块（本地重算 Git Blob af5c20a0ec4314d1404ec81380cb7efe849081a2）与 GNU tar 创建的五份合成 USTAR 实际探针 5/5：合法根虚拟存储链接成功；根 Tooling、根 TSConfig、Server Core、Server TSConfig 四个按固定锁推导的相对链接均以固定“依赖链接越出批准区域”拒绝，临时目录已回收。该探针不等于真实 Docker 镜像存在这些链接，也未验证全部路径组合。禁止通过删除链接、复制业务源码、放宽现有区域或隐式扩大安装范围消除此门禁；如实际布局不满足须另行审查构建材料和隔离设计，保持未准入。

下一实现边界候选：独立固定锁复验先构造经明确导入器选择的完整预期快照/边，再按同次 OCI 最终文件系统枚举两个根的全部普通目录、作用域、规范虚拟槽位、链接及辅助元数据；每个可执行包槽位须从被批准入口或锁边绑定完整快照，未遍历清单、额外空槽、无清单槽、伪装目录、额外提升入口、内部嵌套包和未支持 bundle 分开拒绝或保留未验证状态。不得以槽位名称解码、候选 .modules.yaml、镜像自报锁或文件哈希作为独立信任依据；.bin、虚拟存储元数据及其他非包载荷另做明确类型、原件和内容审核。缺省可选关系仍沿用无回退门禁。名册须明确实际未安装、不可达、平台排除、必需缺失和额外装配的区别，并与固定输入、实际归档和回执前后绑定。

包原件独立取证候选按锁的名称/版本/integrity 管理原始 tgz，先比对 SHA-512 再执行有界纯解析；不安装、不执行归档脚本、不从候选镜像取回原件作为独立证据。每个实际槽位逐项比对规范相对路径、类型、普通文件长度/SHA-256、必要执行模式及受支持链接关系；区分官方原始归档、包管理器生成的已审核辅助文件和补丁后文件。针对固定补丁先核对实际 Git Blob 与锁补丁标识，再另行验证固定 pnpm 的实际补丁语义、完整补丁后文件名册和拒绝部分应用/额外文件，不把补丁 ID 直接等同于包文件摘要。独立原件尚未取得，下载来源、真实装配差异与允许的生成物须按真实证据审查；SBOM、许可证及供应链仍为独立后续门禁。

本轮只完成固定原件范围取证、候选设计及临时离线探针；没有修改生产代码、正式测试、配置、锁、Dockerfile 或 ready，集中预计 224 项不变。已取得当前 AI_MISTAKES 2375 行全文并定位相关历史条目，尚未逐段重新通读，按 AGENTS 不编写仓库代码。Linux Node 22.16.0 可用，直接 GitHub Git 访问 DNS 失败，完整工作区、pnpm/Vite+、真实镜像及原始包归档未取得。未运行正式全仓质量门禁、真实 Docker 或数据库。所有完整名册、依赖闭包、包文件、内容、安全、启动及数据库/生产准入继续 false，原路线及独立操作授权不变；PR #308 保持 Draft。

#### 11.8.32 固定五导入器预期安装候选图

保留原三工具锁图的序列化字段、顺序、快照语义及报告，抽取内部共用遍历；新导出 deriveNativeToolInstallationGraph 固定选择根、Server、Core、Tooling、TSConfig 五导入器，不接受调用方追加范围。逐导入器保留外部直接引用的名称、分组、锁引用、完整快照和可选/平台排除分类，精确比较五项 workspace 引用（导入器、名称、分组和目标），缺少、漂移或额外链接均拒绝。工作区链接只是锁关系证据，不代表允许实际链接越出批准区域。独立引导文档、其他工作区不可达包不纳入候选名册；从兼容直接根递归遍历全部锁定边，同一快照去重，任何必需路径到达均不标为仅可选，必需平台不兼容、缺失/歧义快照、未支持内置包和必需 peer 缺失沿用拒绝，保留完整 peer 上下文及补丁标识和原有预算。

原锁入口保留；新增同一脚本独立确认入口 `node scripts/gateway-trust-db-native-lock.mjs --confirm-review-gateway-trust-native-tool-installation-lock`，唯一参数，不接收路径、标准输入或可选范围，使用既有固定本地 Git Blob、禁止延迟获取、原始长度/Git SHA-1/独立 SHA-256/UTF-8 检查。新报告状态 GATEWAY_TRUST_NATIVE_TOOL_EXPECTED_INSTALLATION_CANDIDATE_REVIEWED，scope 为 FIVE_IMPORTER_CANDIDATE，独立 installationGraph 和 installationGraphSha256，不提供旧 graph/graphSha256，expectedInstallationCandidateVerified=true、expectedLockGraphVerified=false、actualInstallationRosterVerified=false。全部实际依赖闭包、包文件、镜像内容安全、工具审批、启动与六项数据库/生产准入继续 false。不能作为真实安装名册或原三工具实际图复验的报告替代。

对固定锁 Blob c84d33e449f228fee0e2818966603a8713d78efb 的实际远端原文，在 V8 适配中以最终候选源码计算：533 兼容快照（488 必需关系、45 仅可选），926 兼容边（109 peer、71 optional），111 平台排除快照、118 平台排除边，36 外部直接引用/29 不同直接快照、5 工作区链接。原三工具图与父提交原函数 JSON 逐字相同，240 个快照全部包含在新候选图中。这里不是本地固定 Git 原件 CLI 正向实测，也不是镜像安装结果。

Linux Node 22.16.0 原生专项实际 16/16（原 10 + 新 6，315.800544ms，0 失败、取消、跳过）；含五导入器范围与逐入口关系、其他导入器隔离、直接可选平台分类、跨入口必需提升、链接漂移/缺失/额外、缺失导入器/快照、共享缓冲及同长度篡改、缺失本地对象、真实子进程混合/重复/未知确认及隔离无固定对象的唯一正确确认拒绝。三份变更和原构建辅助模块完整恢复，实际 Git Blob 分别为 lock-graph d03fa30cbf19cf77cca9617dac0e533583bcf532、lock a694de032a6a9098ca5644e610460be9f3338343、lock cases a8612b8ee723cc84f21d5da207f6af16e805c61e、原 build 055ff2389af4869c9f83198eb4ac5987a79fd6f4；四份 node --check 通过。TypeScript 5.8.3 strict checkJs 局部通过（首次指定错误的全局类型目录导致缺 Node 类型，改用已安装 ts-node 的 Node 类型目录重跑成功；未改仓库依赖）。编码前重新逐段通读 AI_MISTAKES.md 全部 2375 行。既有测试文件已接入 test:gateway:trust:boundary，ready 与共享配置精确入口保持不变，集中预计 230 项（224+6）。

完整仓库、固定 Node/pnpm/Vite+、正式全仓检查及真实 Docker/Git 正向 CLI 未执行，GitHub 直接 Git 访问 DNS 不可用；无依赖、锁、构建、链接区域或真实操作授权变更。下一批按同次 OCI 两依赖根进行完整实际槽位和入口名册枚举、快照绑定及额外/缺失/未遍历分类，继续独立包归档与补丁后文件、SBOM/许可、供应链、双容器及同连接 SCRAM。禁止将 533 个候选快照直接升级为已安装白名单。保持 Draft PR #308，不合并。

#### 11.8.33 实际安装名册独立枚举及有限快照绑定

新增独立安装名册核心，枚举两棵复制依赖根及根虚拟存储，核对普通槽位、作用域、清单原始字节与最终身份、直接/传递链接、提升目标及限定辅助项类型。可见 Server 必需外部入口缺失、额外直接入口、工作区入口、未知名称版本、空槽或多包槽、绑定冲突、额外边及可选回退入口均拒绝；根缺失入口、不可由可见入口绑定的候选槽和未匹配快照分项计数，不按槽名或同名版本猜测 peer/补丁身份。

`bindNativeToolInstallationLock` 核对独立构建输入的唯一锁记录、源提交、固定候选报告状态和分类字段，复制候选图并复算 SHA-256。`createNativeToolInstallationRoster` 只接收独立候选图，由观察器保留规范槽位 package.json 原文，单份 256 KiB、最多 3000 份、累计 32 MiB，拒绝共享缓冲、重复观察及非普通文件。封存接口枚举虚拟槽位，要求每槽唯一普通包目录、清单与最终身份一致、无包根内嵌 node_modules；入口为符号链接且目标归属实际槽位。直接入口从根与 Server 的已核对引用绑定，遍历已绑定锁边，建立完整快照到实际目录的双射；不以提升入口猜测快照。缺少根必需直接引用只记录，Server 必需直接引用缺少拒绝；未绑定槽即使名称版本在候选范围也不证明完整身份。有限拓扑摘要涵盖规范槽位记录、清单摘要、绑定快照、链接目标及直接入口与辅助项类型，辅助项内容仍未核验。固定 .bin、.modules.yaml、.pnpm-workspace-state-v1.json、虚拟存储 lock.yaml 仅类型核对；不假定实际 pnpm 产物已符合该有限布局。

Linux Node 22.16.0 实际执行 `node --test scripts/gateway-trust-db-native-installation-roster.cases.mjs` 9/9（79.239435ms，零失败、取消、跳过），两份候选源码语法检查通过；TypeScript 5.8.3 strict checkJs 采用根据当前锁图返回字段建立的独立声明替身局部通过，未恢复正式工具链。测试使用合成锁图和已封存模型接口替身，不是实际 USTAR、OCI 或 Docker 验收。实际本地 Git Blob 与远端上传一致：核心 7b1b930467ab759745e442a685fdaf308d03ab2f，测试 27443135b40a7368e0c1292b9883c3250e850945。编码前逐段重读当前 AI_MISTAKES.md 全部 2375 行。既有边界专项与共享配置精确断言同步追加测试，ready 原命令不变；集中预计 239 项（230+9），本轮仅实际运行新增 9 项。

本批仅独立核心及回归，尚未接入真实归档编排或新增 CLI，不执行 Docker、不改依赖、锁、Dockerfile 或现有三工具审核。未验证实际根安装选择、未绑定槽的完整边、包声明与 peer 范围、提升许可、辅助内容、包文件与补丁真实性；actualInstallationRosterVerified、actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、auxiliaryContentsVerified 及全部运行、安全、数据库/生产准入保持 false。后续先接入同次封存模型和独立前后锁证据，再做真实 USTAR/OCI 回归、独立包归档及补丁后文件、SBOM/许可、供应链、双容器和同连接 SCRAM；不改变既定授权。PR #308 保持 Draft。

### 11.8.34 同次 OCI 双证据接线候选

- 原固定载荷、OCI 描述符/层摘要/压缩边界、三工具图和原回执审核均保留。仅增加独立五导入器图参数，同一次新增层观察、同一个封存模型先核对三工具图再枚举安装名册；缺失三工具图时不得单独启用名册。完整名册结果置于 installationRosterEvidence，保留原三工具 absentOptionalEdgeCount 等计数语义。
- 独立入口 gateway-trust-db-native-installation-roster-run.mjs 仅接受 --confirm-review-gateway-trust-native-tool-installation-roster 和原构建报告标准输入。固定三工具图、五导入器图与构建输入分别绑定唯一固定锁记录及各图摘要；沿用原镜像身份、临时归档回收和原回执/基础层复验，成功后重新读取并精确核对两份锁证据和构建输入。只签发有限枚举与摘要证据，actualInstallationRosterVerified、actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、auxiliaryContentsVerified 及全部运行、安全、数据库/生产准入仍为 false。
- 新增 7 项 USTAR/OCI 与编排回归候选至原 filesystem.cases.mjs（旧 27 项+新 7 项，集中预计 246 项），原 test:gateway:trust:boundary、共享配置和 ready 命令未改变。测试夹具覆盖三种层编码、未绑定槽位、旧三工具报告兼容、范围外槽位、双图绑定与归档回收、双锁/输入漂移及 CLI 参数拒绝；完整候选回归尚未实际执行。
- 协作 Node 22.16.0 实际复跑旧名册核心 9/9（112.058433ms），新入口源码 Git Blob 9e5050d3221b93a619214af5de6a3fcb13d1d1e1 与本地一致并通过 node --check。独立本地编排探针 6/6（90.767937ms，实际入口和名册绑定、提取的原三工具绑定函数、载荷/基础/本地锁替身），覆盖成功、错误双图、三类后置漂移、七项前置条件、异常脱敏、确认参数；不是仓库新增 7 项回归或完整 OCI 验收。受限网络未恢复完整工作区和固定工具链，未执行 Vite+、完整类型检查、质量链、真实 Docker 或数据库。编码前已逐段重读错误复盘 2375 行。
- 未变更依赖、锁、Dockerfile、旧真实操作门禁或 main；PR #308 保持 Draft。下一步优先补齐原生 OCI 集成复验、包归档原件和补丁后文件真实性，后续 SBOM/许可、供应链、双容器隔离和同连接 SCRAM。

### 11.8.35 同次 OCI 回归状态复核及独立包原件范围取证

本批继续原 A9-07c3b2，父提交 39f21f7f4446c9f699c8798b5678fd3009591544；不改变既定开发顺序。实际读取同次载荷、封存文件系统、安装名册、固定锁及导出/基础层编排源码，核对现有 filesystem.cases.mjs Blob d9d5a2ec88e9df770fd80deea3528d9a3dc32743 的 34 项测试（原 27 项加新增 7 项）。原 test:gateway:trust:boundary 同时包含该文件和名册核心测试，ready 仍包含该专项。夹具第 230 行依次使用原始、gzip、Zstd 层，第 309 行以本机 Node 子进程替代 Docker 管道；七项断言覆盖旧三工具证据、候选外槽、双锁与固定输入、同次单一导出、前置拒绝、后置漂移、归档回收与真实 CLI 拒绝。这里仅核对源码及测试接线，未执行这七项；不能把测试声明或预期断言计为通过。原导出实现仅在无故障且确认临时目录不再存在时返回 archiveReclaimed，原回执及基础层后置复核和独立双锁/输入后置复核仍为新报告的必要条件。

使用固定材料提交 380b605e2f292128df17b0db56c5062bd3f4bf08 的 pnpm-lock.yaml 原文（GitHub 返回 Blob c84d33e449f228fee0e2818966603a8713d78efb，335065 字符，与锁定文件字节数一致），在协作 V8 装配当前纯锁解析函数（源码 Blob d03fa30cbf19cf77cca9617dac0e533583bcf532，去除模块 export 声明），实际分组结果如下。此次并非固定本机 Git Blob CLI 或真实安装取证。

| 候选范围 | 兼容快照 | 不同名称/版本 | 不同 SHA-512 | 带补丁快照 |
| -------- | -------: | ------------: | -----------: | ---------: |
| 三工具   |      240 |           240 |          240 |          1 |
| 五导入器 |      533 |           533 |          533 |          1 |

两个范围内均未发现同一名称/版本的多个上下文或不同包身份共享 integrity；只限当前固定图，不将这一性质作为通用包管理器约束。五导入器仍为候选范围，不能把 533 个包视为实际安装数量或允许安装全集；未绑定实际槽位仍不得仅按名称/版本提升快照或依赖闭包证据。

唯一带补丁快照为 @mapbox/node-pre-gyp@2.0.3（supports-color@7.2.0 上下文）。其原始包锁定 integrity 为 sha512-uwPAhccfFJlsfCxMYTwOdVfOz3xqyj8xYL3zJj8f0pb30tLohnnFPhLuqp4/qoEz8sNxe4SESZedcBojRefIzg==。固定补丁 patches/@mapbox__node-pre-gyp@2.0.3.patch 从该材料提交恢复原件，协作 Linux Node 22.16.0 和 Git 实际复算 3666 字节、Git Blob a6ab3f8af21e1dcdaec38da6bf509cc130d9119d、SHA-256 fc6dc26d54c0ffdfb451761e6c999eb6b15138a2e67c3d417e277a6bd34b57c8，后者与当前锁的 patch_hash 一致。git apply --numstat 仅读取补丁结构，列出 lib/install.js（39 新增、48 删除）与 lib/package.js（14 新增、14 删除）；未执行补丁应用，也未取得 npm 原始包，不证明 pnpm 已完整应用补丁或镜像中两个文件可信。补丁同时涉及归档处理和文件 URL 转换，不扩展本批允许的运行能力。

下一实现仍须先完成第 11.8.34 节七项完整集成复验，再进入独立包归档真实性候选。包原件以固定锁中的名称、版本、原始 SHA-512 为键，独立来源与镜像分离。只对实际待核对槽位逐一取得原件，记录候选缺失/可选缺失/未绑定/不支持情况，不以自报 integrity、包内 package.json、镜像导出的文件或同次构建缓存代替独立原件。不改变构建 Dockerfile、固定锁或依赖。候选入口应在有界、非共享的字节快照上先核对 SHA-512，再解析受支持的 npm gzip/TAR 语义；使用独立包根及路径命名空间，拒绝重复、越界、异常扩展条目、越预算、未审核链接及不支持的格式，不把 OCI whiteout 语义移植到 npm 包归档。原构建模块 reviewNativeToolArchive 是两份固定引导 tgz 的字节核对，不提供包级文件清单、封存模型匹配或补丁证据；不能仅复用其成功布尔值判定包文件可信。

包内容核对候选应由已核验原件形成独立规范相对路径、类型、长度、文件 SHA-256、经评审的执行位和链接记录；使用现有同次已封存模型的 inspect/listDependencyChildren 逐层枚举普通目录并双向比较，不跟随任意符号链接、不从槽名推导 peer 或补丁身份。现有 filesystemInventoryDigest 涵盖最终路径及节点元数据（含 inode、所有者、摘要），它是实际库存证据，不是独立官方文件名册；硬链接在模型中共享原文件节点，不能把普通文件字节一致自动解读为原始归档链接结构一致。必须分离包文件、提升入口、虚拟存储辅助文件、.bin 生成物和补丁后文件。对唯一固定补丁还须核验原包、补丁原件、实际固定 pnpm 补丁语义、完整补丁后名册及未修改文件；原包与补丁 ID 一致不代表最终字节正确。以上为待实现候选约束，不新增状态为 true 的门禁，不指定未经验证的包解析库、网络授权或实际构建布局。

本轮 Linux Node 22.16.0 可用，直接 GitHub Git 及 npm registry DNS 失败；公开归档获取未成功、仓库无 Actions 工作流可代跑。未恢复完整工作区、固定 pnpm/Vite+，没有七项完整 OCI 运行日志或真实 npm tgz。已重新取得 AI_MISTAKES.md 当前全文 2375 行并核对相关 E-265 至 E-267，未逐段通读全文，按 AGENTS 只更新取证文档，不修改生产代码、测试或配置。未执行正式类型检查、Vite+、中文/文档检查、集中质量链、真实 Docker、数据库或补丁应用。集中预计 246 项不变，新增七项仍待执行；所有完整名册、依赖闭包、包文件、辅助内容、安全、运行及数据库/生产准入保持 false。PR #308 保持 Draft，不改变原路线和独立操作授权。

#### 11.8.35 补充：原同次 OCI 回归的受限逻辑复验

在 4926acc94623cf17958e1540cdb49d962080b0f0 对应仓库源码上，协作 V8 适配直接装配原归档、镜像身份、内层模型、三工具依赖审核、名册、载荷及导出/基础层/载荷/名册编排实现，执行原 filesystem.cases.mjs 的注册测试函数。测试文件 Blob d9d5a2ec88e9df770fd80deea3528d9a3dc32743，名册编排 Blob 9e5050d3221b93a619214af5de6a3fcb13d1d1e1。未修改上述源码或断言。第一次适配初始化因 V8 无 SharedArrayBuffer 全局对象中断，未进入测试；添加协作适配后实际同步五项通过，其中旧三项（OCI 三种编码、恶意内层与篡改 Blob、固定新增载荷）及新增两项。进一步装配原四层编排，新增六项逻辑回归全部通过（前两项重复执行不累计）。四项编排分别覆盖成功后置复验、错误独立锁前置拒绝、三类后置漂移和名册错误拒绝。成功及后置漂移/名册拒绝共模拟 15 个子进程、回收 5 个独占临时目录；前置拒绝未模拟子进程；最终模拟文件、目录和打开描述符均为零。

上述仅为 9 项不同测试函数在 V8 中的受限执行。Buffer、SharedArrayBuffer、SHA-1/SHA-256、gzip 存储块及 Zstd 原始块编解码、断言、深比较均为协作适配；编排另使用内存文件系统、模拟二进制输出与关闭事件、计时器替身，未执行真实 Node 子进程、真实文件回收、原生压缩库或 CLI 模块入口。适配初始化错误不属于仓库代码缺陷。第七项真实 CLI 回归仍未执行，新增七项完整原生 Node 回归均不能计为正式通过。Linux Node 22.16.0/Git 2.47.3 实际重算固定补丁 Git Blob、SHA-256、长度及 git apply --numstat 结果与本节前述记录一致；未应用补丁。当前 GitHub Git 与 npm registry DNS 失败、公开归档无法获取，未恢复固定工具链；正式七项 OCI 回归、完整类型/Vite+/中文/文档/集中质量链、实际包归档与真实 Docker/数据库均待执行。没有修改生产代码、测试、配置、依赖或锁；集中预计 246 项不变。仍按既定顺序完成 OCI 集成原生复验后推进包归档及补丁后文件真实性，不扩大实际操作授权，不签发任何完整内容、运行或数据库准入。

### 11.8.36 同次 OCI 安装名册七项原生隔离复验

本轮在 PR #308 父提交 40178fbd7cbd0d63f5ca688ddb3daa43ae1a0a0e 上，从 GitHub 固定源码恢复 11 份生产模块的本地隔离副本，去除 JSDoc/整行注释及行首尾空白，不改生产控制流、接口或仓库文件。逐份比较远端规范化原文与本地字节数及 FNV-1a 64 位传输校验，全部一致；该比较不是原始 Git Blob 的重新计算或签名验证。11 份本地模块 node --check 全部通过。

| 生产模块（native- 前缀省略） | 规范化字节数 | 传输校验 FNV-1a 64 |
| ---------------------------- | -----------: | ------------------ |
| tool                         |        13991 | 5b8df77ba6f2e324   |
| filesystem                   |        14881 | 1960722c5eac3aec   |
| dependencies                 |        10879 | 66c589726e925a79   |
| installation-roster          |        10706 | 2e557298f511bf19   |
| payload                      |        10201 | ade213ebd3ca2ef2   |
| archive                      |        13141 | 92dec96e58664edc   |
| export                       |         8365 | fc92f5dfc6ae1697   |
| base                         |        11029 | 4a2b3fb9f1f10387   |
| payload-run                  |         4155 | cc782b73bf0f90a9   |
| installation-roster-run      |         4961 | 3d08a4b37a2d5e0a   |
| receipt                      |         7094 | a75d9c15e8487333   |

从原 filesystem.cases.mjs（Blob d9d5a2ec88e9df770fd80deea3528d9a3dc32743）抽取新增七项测试及关联夹具组成独立本地 selected-oci.cases.mjs；逐项核对完整测试函数原文的长度和 FNV-1a 64 位传输校验，七项全部一致，未修改断言。仅省略无关夹具和原类型注释；本地 runnerFixture 缺省基础层改为 payloadBase，选定用例均明确传入同一个 payloadBase，不改变实际测试路径。固定 Server Manifest 金样仍由生产逻辑复验 1848 字节及固定 Git Blob。四份尚未恢复的 lock、build、build-run、Docker Runner 默认真实材料入口仅在独立本地夹具中使用调用即退出 97 的替身，不上传至仓库。原测试端口继续提供合成固定锁、基础镜像元数据、构建输入和回执；使用真实 Node 子进程输出合成 OCI 二进制而非 Docker。正确确认参数下空标准输入由恢复的原 receipt 模块实际 readSync 拒绝，真实运行未进入默认材料或 Docker 入口。

Linux Node.js 22.16.0 实际运行 node --test selected-oci.cases.mjs：新增七项 7/7（743.711117ms，退出码 0，0 失败、取消、跳过），先行两项 2/2（144.701681ms）为同一批重复复验，不累计。实际使用 Node Buffer、SHA-1/SHA-256、原生 gzip/Zstd、USTAR/OCI、文件描述符、真实二进制子进程管道、独占临时归档和目录回收。七项依次验证同次双图、范围外槽拒绝、独立双锁与输入/回执后置复核、前置锁错误零导出、三类后置漂移拒绝、名册错误回收与不签发、四组真实 CLI 拒绝（退出 1、stdout 为空、固定中文脱敏 stderr）。成功及三类漂移与名册拒绝路径分别涉及 1、3、1 次实际临时归档；原断言确认每次文件已回收，最终专用 TMPDIR 内无任何残留。选定专项 TAP 日志 SHA-256 为 adbc07f77fccdc5e33bc3f636150e5b8fb1d5eb558f3a6a34fe64940f7a263f8（本地临时证据，未上传完整日志）。

本轮取得第 11.8.34 节新增七项的原生 Node 隔离执行证据，解除仅有 V8 模拟证据的局部阻塞；仍未运行完整原仓库 34 项 filesystem.cases.mjs、固定 Node/pnpm/Vite+、正式全仓 246 项集中门禁、真实 Docker、实际固定 Git 材料正向 CLI、实际 npm 归档或数据库。GitHub Git/npm registry DNS 仍失败；公开源码下载未成功，未恢复完整仓库。本轮未逐段重读错误复盘全文，因此不修改生产代码、正式测试、配置、依赖、锁或 Dockerfile。只提交实际隔离复验记录。下一开发边界按原路线进入独立包归档原件 SHA-512 及有界解析，编码前仍需按 AGENTS 全文重读错误复盘；集中原生门禁保留并合并验收，不以局部复验提升生产准入。所有完整名册、实际依赖闭包、包文件、辅助内容、镜像安全、启动及数据库/生产准入继续 false。PR #308 保持 Draft，真实操作独立授权不变。

### 11.8.37 独立 npm 包归档原件审核核心

新增独立包归档原件审核核心 `reviewNativeToolPackageArchive(raw, expected)`。调用方必须提供独立锁定的包名称、版本、SHA-512 SRI 与补丁标识（64 位小写十六进制或 null）；审核先复制原始字节并验证 SRI，再执行解压和归档解析。拒绝 SharedArrayBuffer、空原件、超过 128 MiB 的压缩输入；限定单一无扩展头的 gzip 成员，原生 inflateRawSync 最多输出 256 MiB，并核验完整 DEFLATE 消费长度、CRC32、ISIZE。拒绝拼接成员、截断和尾随数据。

仅解析 package/ 根下的 USTAR 普通文件和目录，不执行解包或脚本，不写入磁盘；严格校验头校验和、字段及载荷填充、终止块、路径与祖先冲突，拒绝路径穿越、特殊模式、重复项、链接、设备、PAX/GNU 扩展、嵌套 node_modules 及 OCI whiteout。约束头与清单条目各不超过 100000、路径累计文本不超过 16 MiB、路径深度不超过 128、package.json 不超过 256 KiB；验证 package.json 的名称版本。输出按相对路径排序并冻结的类型、大小、模式、文件 SHA-256 清单及独立清单 SHA-256；隐式目录模式为 null。上述格式和预算属于保守候选边界，未受支持的真实 npm 归档必须拒绝，不自动放宽。

原件摘要与清单核验仅针对调用方提供的独立预期记录，不等同于来源认证、实际安装文件核验、补丁应用验证、完整依赖闭包或镜像安全。带补丁包仅绑定补丁标识；所有后续实际内容、运行、安全、数据库与生产准入保持 false。尚未接入固定锁图的包原件收集、同次封存文件模型的逐项比较或补丁后文件重建；不新增联网、Docker 或数据库操作。

实际隔离验证：Node 22.16.0 原生测试 12/12 通过（143.048282ms，零失败、取消、跳过及 todo），两份 MJS 的 node --check 通过，TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查通过（真实 Node 类型声明，无类型替身）。原中文检查器在隔离目录检查两份新增源码及六份空配置占位文件，8 文件通过。最终实测源码 Git Blob 与上传一致：核心 20cce0d46f01f7547024d06aa9c1447fe8c3a194，测试 299d58776216adfc9729847fd27255e432dbcb8c。根 package.json 与共享配置精确入口同步追加测试，静态核对一致，ready 原值不变；集中预计 258 项（246+12），并非已运行 258 项。编码前已全文重读当前 AI_MISTAKES.md（2375 行）。完整固定 Node/pnpm/Vite+、真实 npm 原件及安装布局、全仓共享配置/中文/文档检查、真实 Docker 和数据库均未执行；GitHub/npm Registry 直连 DNS 仍受限。

继续按固定锁图独立收集并绑定原件、同次封存模型比对、补丁后文件验证、SBOM/许可证和供应链、双容器隔离与同连接认证推进。PR #308 保持 Draft；无依赖、锁文件、构建镜像、已有 OCI 审核语义或真实操作授权变更。

### 11.8.38 固定锁图与独立包原件选择绑定候选

新增 `reviewNativeToolPackageOriginals`，复用 `bindNativeToolInstallationLock` 绑定独立固定构建输入与五导入器候选锁报告，完整核对选定快照后才开始读取。选择只接受兼容候选图中的完整 snapshot，不根据名称/版本或槽位拼写猜测；空选择、重复、平台排除、陌生快照、非规范 SRI、补丁标识及同一 SHA-512 跨包身份冲突拒绝。原始 SRI 规范解码为 64 字节并重新编码比较，文件名只由这 64 字节生成 `sha512-<128位小写十六进制>.tgz`，不拼接包名、版本、URL 或外部路径。按原始 SHA-512 合并相同名称/版本的不同上下文，每个完整快照独立保留 required 和 patchHash；只对原始未应用补丁的字节调用上一批归档审核，不将原件完整性推导为补丁已应用。未选中候选、选中原件缺失、必需候选与可选候选缺失分别计数，selectedOriginalsComplete 只表示选定集合原件齐全。缺失原件为明确 undefined，空文件、读失败、非 Buffer、共享缓冲、摘要或格式拒绝不得计为缺失或部分成功。请求及原件清单确定性排序、冻结并分别生成 SHA-256 摘要。

候选预算：最多 3000 个快照、选择文本 1 MiB、单压缩原件 128 MiB、累计压缩 512 MiB、累计展开 1 GiB、累计清单 300000 项和路径文本 64 MiB，复用上一批单包 gzip/USTAR 预算；累计展开和清单在逐包审核后核验，不声称所有极限负载已实际测试。

新增 `runGatewayTrustNativeToolPackageOriginals`：固定目录 `.artifacts/gateway-trust-native-tool/package-originals`，与 bootstrap、构建上下文、镜像和 pnpm 缓存分离；目录不存在整体拒绝，不扫描或读取未选中原件。复用原 fixedDirectory/readBounded 普通文件、有界读取、单硬链接、身份前后核对及关闭边界；逐次核对三层目录的设备、inode、修改和状态变更时间，成功后重新读取两份独立固定证据及目录。此为保守目录漂移检查，并非对恶意并发的原子目录锁。真实默认装配 `readGatewayTrustNativeToolPackageOriginals` 延迟引用原固定 Git 锁和构建输入读取器，不增加独立 CLI、下载、写入或镜像操作；后续同次封存名册必须提供已绑定实际槽位的快照集合，本批未接入名册或实际包文件比较。

协作 Linux Node 22.16.0 实际先复跑上批完整归档 12/12（235.494748ms），新增绑定首轮 13/13；补充缺少目录负例后两组 25/26，测试 rmSync 删除空目录未指定递归导致 ERR_FS_EISDIR（E-268）。修正限定临时测试目录的删除参数，最终两组实际 26/26（原 12 + 新 14，252.511643ms，0 失败、取消、跳过或 todo），两份新 MJS node --check 通过，TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部通过（四份依赖声明替身，真实 Node 类型）。使用原归档模块和测试完整 Git Blob，与远端一致；原名册绑定及原构建读取器的实际函数原文片段分别 1539/1526 个 UTF-16 码元、FNV-1a 2370ae76/ef35c691，与固定远端原文一致，未恢复两份完整模块。新增测试使用合成独立锁与构建报告、真实 Node gzip/TAR、文件系统、硬链接、目录链接、文件身份和目录时间变化；不是实际固定 Git 材料正向装配或 npm Registry 归档验证。真实默认材料装配未调用；原中文检查器在两份新增代码及六份空配置占位文件的隔离目录检查 8 文件通过。最终实测 Git Blob：核心 a816b6aaac78f082b58a397bbbd44d4a5db1fd65，测试 c7be8720f2421967013366f4565aaab7899f558c；两份上传一致。测试入口与共享配置精确命令同步追加，ready 原字符串未变，集中预计 272 项（258+14），不将历史证据累计为本轮通过。重新读取错误复盘完整原文（同一 Git Blob，2375 行），对全部 686 段落进行程序化关联审查并复读相关条目，未声称逐段人工通读。完整 Windows 固定工具链、全仓 Vite+/中文/配置/文档、实际固定 Git 正向装配、真实包原件和 Docker/数据库未执行；GitHub/npm Registry 直连 DNS 仍受限。

原件选择完整不等于实际名册、包文件、补丁后内容或供应链可信；sourceAuthenticated、actualInstallationRosterVerified、actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、patchAppliedVerified、auxiliaryContentsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及数据库、生产准入继续 false。下一步接入同次已封存实际名册的快照/槽位，逐项比对未打补丁的包文件，独立保留未绑定、缺失及带补丁对象；继续补丁后文件、SBOM/许可证、供应链、双容器隔离与同连接 SCRAM。PR #308 保持 Draft，不修改依赖、锁、Dockerfile、main、已有 OCI 审核语义或真实操作授权。

### 11.8.39 同次封存未打补丁包文件比较核心

新增 `reviewNativeToolPackageFiles`，仅从同次安装名册完成全部入口/依赖边绑定后形成的实际槽位记录选出完整快照；可选内部同步原件审核端口接收冻结、排序的已绑定快照，不接收镜像自报 JSON 或猜测槽位拼写。零绑定不读取原件；原有名册未传入端口时保持原报告字段及 installationRosterSha256 语义。端口必须由上层独立固定锁与原始压缩字节审核装配；本层复核候选图摘要、原件选择摘要、精确快照集合、名称/版本/SRI、补丁/必需性上下文及原件清单摘要，拒绝选择遗漏、额外、重复、图漂移或报告变化。不能单凭自洽摘要认证外部报告，实际材料来源和固定输入的上层复核仍是必要门禁。

只对原件已取得且未打补丁的已绑定槽位，使用同一已封存模型的 inspect/listDependencyChildren 从普通包根逐层双向枚举。清单原文、相对路径、目录/文件类型、文件长度、SHA-256 及三位执行权限掩码须匹配；拒绝缺少或多余文件/空目录、非规范路径、链接类型替换、内容及执行位差异，失败后名册不可复用、不签发报告。比较最多 300000 个条目、累计相对路径文本 64 MiB，单分量 255 字节、深度 128。目录只比较类型，不宣称所有权或目录模式一致；文件普通读写位不比较，由原新增层权限策略独立约束，原件执行位精确匹配为本批保守候选，尚未验证真实 pnpm 归一化语义。硬链接在现有模型中已经折叠为最终普通文件节点，本批只证明对应字节与执行位，不证明原始链接结构或隔离。未绑定、未打补丁但原件缺失、带补丁三类单独统计，带补丁原件缺失为带补丁子计数，不把未知内容当作匹配。结果作为可选 packageFileEvidence 嵌套在原名册内，比较摘要绑定同次名册摘要、候选图、独立原件集合和各实际槽位分类/匹配清单；不公开包文件原文。所有完整名册、实际依赖闭包、包文件、补丁、辅助内容、来源、镜像安全、运行、数据库与生产准入保持 false。

Linux Node 22.16.0 实际从固定远端原文恢复完整原名册及内层文件系统模块，复算原始 Git Blob 7b1b930467ab759745e442a685fdaf308d03ab2f、af5c20a0ec4314d1404ec81380cb7efe849081a2 一致；复核原归档、原件绑定及其测试的原始 Blob 与前批一致，原名册九项测试 Blob 27443135b40a7368e0c1292b9883c3250e850945 一致。新增测试使用真实 Node SHA-256/SHA-512、gzip/USTAR、完整实际内层模型、原名册拓扑和原件选择绑定，独立锁与构建输入为合成夹具。先三组 39/39，补充两项负例后三组 41/41；最终四组实际 50/50（新增 15、旧名册 9、原件归档 12、原件绑定 14；513.789315ms，0 失败、取消、跳过或 todo）。旧原件绑定的实际本地文件读取复用上一批原构建读取器原文片段，非完整构建模块；真实默认固定材料装配未调用。三份变更 MJS node --check 通过，TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 对新增、变更、旧名册测试及实际文件系统模块和导入依赖局部通过（四份前批依赖声明替身，真实 Node 类型）；首轮检查命令指定了无 Node 类型声明的目录，改为本机已安装 ts-node 的 Node 类型目录后退出 0，未通过修改业务代码掩盖。原中文检查器在隔离目录 16 个自有代码或配置文件通过（含六份空配置占位文件）。最终实测 Git Blob：比较核心 077c295a87448b7b2ed427d96a8cf9a1791de757、名册 0f668d2196611afaab40c95aed473541e7b71bda、测试 1d043badeaf0d5bbd50d53948695682fd8493997；与上传一致。根边界专项与共享配置精确命令同步追加，ready 原命令不变。集中预计 287 项（272+15），不是已经运行 287 项。编码前重新取得当前 AI_MISTAKES.md 全文（2381 行、340477 字符），对全文分段程序化审查并复读相关条目，未声称逐段人工通读。GitHub Git 直连 DNS 实际失败，完整固定工具链未恢复；全仓 Vite+/类型/共享配置/中文/文档、实际固定 Git 正向装配、真实 npm 原件及实际镜像布局未执行。

本批已在原名册 finish 中完成同次已封存模型接线及局部 USTAR 回归；现有 payload/OCI/宿主导出编排尚未传入原件审核端口，未新增 CLI。下一批须将内部原件读取端口沿现有单次 OCI 导出链传递，保持原三工具、独立双锁与构建输入、原回执及基础层后置复验和真实归档回收；验明同次文件证据及失败拒绝后继续补丁后完整清单、SBOM/许可证、供应链、双容器隔离和同连接 SCRAM。PR #308 保持 Draft，不修改依赖、锁、Dockerfile、main 或实际操作授权，不执行 Docker/数据库。

### 11.8.40 同次 OCI 包文件审核编排候选

本批将原件审核端口从原安装名册编排经载荷运行器、OCI 归档审核传入载荷模型，最终由同次封存的名册触发同步读取，不从外部清单猜测已安装包。独立新入口 `node scripts/gateway-trust-db-native-package-files-run.mjs --confirm-review-gateway-trust-native-tool-package-files` 仅接收标准输入中的原构建报告，复用固定原件目录、原始压缩包审核及有界普通文件读取器。原件读取前后再次读取五导入器锁及构建输入并与本次初始证据深比较；核对选中集合摘要、名册摘要、候选图摘要、已绑定和未绑定槽位计数、原件缺失和补丁分类。拒绝缺少名册、重复原件审核或缺失同次文件证据。旧入口不传原件端口时保持原报告语义。成功报告须通过原三工具图、基础前缀、原回执后置复验、归档回收及独立双锁/输入最终复验。失败路径沿既有导出清理流程回收临时归档，不把失败视为成功后置复验。

协作 Linux Node 22.16.0 实际隔离探针 18/18（1702.497674ms，零失败、取消、跳过、todo），覆盖旧入口、新入口、缺失与补丁隔离、缺少名册、额外文件、原件损坏、缺失证据、分类篡改、重复审核、回执漂移、构建输入及五导入器锁读取前/后/最终漂移、三工具锁最终漂移和真实 CLI 四种确认参数拒绝。使用实际固定目录、SHA-512、gzip/USTAR、包文件比较、Node 子进程二进制管道及原导出回收实现；本地完整恢复并核对三个变更模块 Git Blob：installation-roster-run 20a3567de30a5c99260208d7144e84e23d8de7b2、payload-run d25a27fa0121c95d9986a47e0b44f194e5b9dfe8、package-files-run 3b491fcdf9bdf71520235d2433a7f02258d66900，三份 node --check 通过。原 package-archive、package-originals、package-files、export 四份完整源码 Blob 分别与父提交 20cce0d46f01f7547024d06aa9c1447fe8c3a194、a816b6aaac78f082b58a397bbbd44d4a5db1fd65、077c295a87448b7b2ed427d96a8cf9a1791de757、35f88675e7ab6f499db71365bc48bc37d0a1604f 一致；基础前缀/编排、锁绑定及固定读文件、标准输入等使用原函数片段，完整 OCI 内层、安装拓扑、真实固定材料与 Docker Runner 使用隔离夹具/替身。没有把隔离探针等同于正式 OCI 集成验收，替身和临时探针不提交。六份候选原文另进行 V8 去除模块导入导出及 import.meta 后的适配语法解析，静态核对四层参数传递、固定 CLI 装配及七项新增测试。新增测试仍在已登记的 filesystem.cases 中，既有 test:gateway:trust:boundary 和共享配置精确命令一致，ready 字符串未改；集中预计 294 项（287+7），新增七项正式集成测试、完整类型、Vite+、中文/文档/共享配置门禁未实际运行。Git 直连 DNS 实际失败，无现成 GitHub Actions 工作流；本轮接续上一轮已编写的六份 Git Blob，沿用前一轮重新获取错误复盘全文并程序化关联审查的证据，未逐段人工通读。

不新增依赖、不修改锁文件、Dockerfile、main 或正式操作授权；未执行实际 Docker、数据库、Prisma、DDL/DML、授权、设备或生产操作。原件缺失、未绑定及带补丁包不能视为已匹配。完整名册、包文件、补丁、供应链、镜像安全、启动、数据库和生产准入保持 false。PR #308 继续 Draft。下一步为补丁后文件完整性，再按原路线推进 SBOM/许可证与供应链、双容器隔离、同连接 SCRAM 及集中验收；保留正式 OCI 集成复验门禁。

### 11.8.41 固定补丁后完整包文件审核候选

固定构建源提交 380b605e2f292128df17b0db56c5062bd3f4bf08 的锁仅有 @mapbox/node-pre-gyp@2.0.3 补丁；实际获取补丁原件（3666 字节，Git Blob a6ab3f8af21e1dcdaec38da6bf509cc130d9119d，SHA-256 fc6dc26d54c0ffdfb451761e6c999eb6b15138a2e67c3d417e277a6bd34b57c8 与锁一致）及上游 v2.0.3 两个原始文件。隔离 V8 实际用已知 abc 向量验证 SHA-1/SHA-256 实现，重算三个原始 Git Blob 一致，严格按旧新行号、上下文、增删行数及顺序重建六个修改块（install 五、package 一），不接受模糊匹配。lib/install.js 原件 Blob 51839cc88eb07eaf57b484f52032f65abe0a50f9、10875 字节、SHA-256 d8aa09d97ea682525b8921d9974cd668015234625a03c73b215379cc260a5ccb；重建后 Blob 009b72610e8dd01c1195ce6e3870aa1349fee1d3、10608 字节、SHA-256 cd71fedeadb84516a7615c136df895ebd5ecb9ad7f054f225e623fde5163cd2e。lib/package.js 原件 Blob 5a8a759affc327d8aa3db9bdbe2a19b004e14939、2309 字节、SHA-256 f252a3fac0dd1b36bbbb160b5fadaedefeff20b74eaeb82f496ac39c039e2d9d；重建后 Blob eac0819dc172e2a52fe53fbecd1fc7dd141226df、2268 字节、SHA-256 6f87e8dbe293eeef54fc0b556020fe51219d7983c6dbdca6730e36d854447f1c。不是 Git apply 或固定 pnpm 实际应用结果，亦未取得真实 npm 原件。

新增固定补丁材料与预期清单推导模块；选择快照时在读取任何原件前，精确绑定固定构建来源、包名称/版本、固定 SHA-512、完整快照补丁标识及独立构建输入中唯一补丁路径/Blob/长度/SHA-256（既有真实材料入口从固定 Git Blob 读取并计算原始证据）。固定补丁材料随原件选择摘要绑定，封存名册重新校验材料与来源、原件清单摘要、两个目标原件的类型/长度/SHA-256 和普通文件权限；仅替换两个目标条目的预期长度和摘要，保留原有路径、所有其他文件/目录及执行位，不在宿主应用补丁、执行任意补丁命令或写入原件。沿原同次已封存文件模型完整双向比较，固定补丁匹配独立计数 matchedPatchedSlotCount/matchedPatchedFileCount，patchedSlotCount 仍为所有带补丁槽位总数，pendingPatchedSlotCount 为其未匹配部分，缺失补丁原件仍为待审核子集。原未打补丁计数及无原件端口的名册入口保持原语义；未识别补丁不提升状态，固定补丁材料遗漏、错来源、原件前置文件不一致或实际任意条目变化拒绝。上层继续复核分类总数、双锁、固定输入、原回执及归档回收，所有完整准入及 patchAppliedVerified/packageFilesVerified 仍为 false。

新增八项仓库专项：实际候选源码经 V8 去除 ESM 导入导出后以 Node 内置模块适配器执行 8/8、53 个断言（SHA-256 实现已知向量复核；Buffer、assert、深比较、克隆为有限适配，原件报告和封存文件系统为合成元数据）。覆盖材料与包身份、固定前置文件、仅两个变更且其他文件/执行位保留、缺失/重复/篡改、补丁后完整清单匹配、漏应用或额外/缺失/其他文件/执行位变化拒绝、材料/来源漂移和缺失原件待审核；五份候选适配语法解析通过。实测测试 Blob 04f704b6499856baec4ae2d2bf75705fa32d6aaf，最终 dbc5660859786a5529590999c34ec4c4a0200cc6 仅对两个故意非法元数据用例增加 JSDoc 双重类型转换，经程序化核对还原后逐字一致，断言和运行语义未变。原件选择、同次导出外层接线静态核对，未执行真实固定材料/OCI 全链。Linux Node 22.16.0 可用，但两次本地压缩恢复 Blob 不匹配，均拒绝生成错误候选（E-269）；首轮临时 V8 适配器 SHA-256 局部变量遮蔽触发 TDZ，修正适配器后八项全通过，未修改生产算法。未执行原生 Node 专项、TypeScript、正式 Vite+、全仓中文/文档/共享配置、真实 npm 归档、固定 pnpm 应用及真实 OCI 回归。根边界专项与共享配置精确命令同步追加，ready 原值不变；集中预计 302 项（294+8），不是本轮已通过 302 项。GitHub 直连 DNS 失败；重新取得当前 AI_MISTAKES 全文（2381 行、340477 字符）并程序化筛查全部段落及复读相关条目，未逐段人工通读。

不新增依赖，不修改现有锁文件、补丁、Dockerfile、main 或真实操作授权，不执行实际 Docker、Prisma、数据库、DDL/DML、授权或生产操作。固定摘要表为仅针对一个既有固定补丁的保守候选；真实 npm 原件若与上游前置字节不同必须拒绝，不能为通过而放宽。下一批按原路线推进 SBOM、许可证与供应链，仍保留补丁正向实际原件、固定 pnpm 语义、完整 OCI、双容器隔离、同连接 SCRAM 和集中验收门禁。PR #308 保持 Draft。

### 11.8.42 同次 npm 组件、许可证及供应链取证候选

新增 gateway-trust-db-native-sbom.mjs，复用同次实际安装名册、独立固定候选锁图、原件选择及原有未打补丁/固定补丁完整文件比较。在实际包清单原文与最终封存文件身份核对后，从该已解析对象提取有限 license 声明；仅整包文件匹配且 package.json 原文 SHA-256 与独立原件或固定补丁派生清单吻合的槽位，才将声明及许可文件长度/SHA-256 作为已绑定证据。不再解压原件，不修改归档审核报告结构；无原件端口的旧名册不执行声明投影且旧 installationRosterSha256 不变，packageFileComparisonSha256 的原摘要语义保持不变。只输出安全长度不超过 256 的有限原文，区分 MISSING、UNSUPPORTED（含旧 licenses 字段、对象、冲突、超长、非法字符或不支持的文件路径）、DECLARED（不验证 SPDX 语法或选择许可证）、UNLICENSED、FILE_REFERENCE。SEE LICENSE IN 仅接受固定安全语法的根目录文件名，不访问声明路径、URL、宿主文件或执行包；已匹配清单中仅选择安全 ASCII 根目录普通文件（LICENSE/LICENCE/COPYING/NOTICE/COPYRIGHT 常见后缀及精确引用），每槽位最多 32 项，文件名最多 128 字符，记录文件长度和 SHA-256，不推断许可正文内容、覆盖全部许可文件或义务满足。缺少引用文件单独统计，空声明、未知格式、未授权、缺失证据各自分类，不以文件存在证明声明有效。

同次包文件报告增加 npmComponentEvidence，schemaVersion=1、scope=NPM_INSTALLED_SLOTS_ONLY，以实际槽位为单位保留同名同版本不同快照，记录名称、版本、位置、完整快照或 null、实际清单 SHA-256、独立锁 SRI 与补丁标识、原件归档和原始清单摘要、匹配分类与已匹配预期清单摘要；未绑定、缺失原件及未知补丁不输出已绑定许可材料，不猜测身份。仅内部原件端口可用的流程生成该清单，组件位置严格排序去重、最多 3000 槽位、组件序列化累计 16 MiB；以同次 packageFileComparisonSha256 和有序组件重新计算确定性 componentInventorySha256。宿主原编排在回执、基础层和归档回收后复核组件总数、匹配数、许可投影数以及完整组件报告重算一致，继续执行双锁/输入最终复验。生产路径所有已匹配组件须有声明投影，即使缺失或不支持也须明确记录，测试端口未提供投影时保持不可用。所有 sbomComplete、licenseReviewComplete、vulnerabilityReviewComplete、supplyChainVerified、sourceAuthenticated、imageSecurityVerified、startupAdmitted、数据库及生产准入仍 false。该清单仅是内部 SBOM 输入，不宣称 CycloneDX/SPDX 标准兼容、完整依赖关系、操作系统/Node 基础层组件覆盖、完整制品或供应链来源认证。

本批新增核心八项、现有真实 USTAR 包文件名册两项，共十项；两项既有完整 OCI 编排增加组件数量、匹配/许可计数、同次摘要及不完整门禁断言，不增加该组用例数。协作 Linux Node 22.16.0 已按 Base64 分段恢复两份新增完整源码并重算真实 Git Blob，sbom ae5461b9386c24dfe1e96a44b069e64466c5fed6（8442 字节）、sbom.cases dcf2abafa2d148a43887a49f0d3abdc5a55f351b（8964 字节）与远端候选完全一致；实际 node --check 两份通过，node --test 新增八项 8/8（179.015722ms，零失败、取消、跳过、todo）。覆盖声明原文、歧义/非法/长文本、根目录许可文件、未绑定/缺失/补丁分类、补丁派生清单、缺少引用或声明、未投影、身份漂移、文件数量与序列化累计上限、确定性摘要及准入拒绝；使用合成清单/组件元数据，真实 Node crypto、Buffer、assert/test，不使用 V8 适配器替代 Node。TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 对两份完整源码及实际 Node 类型通过；首次 typeRoots 指定了不存在的全局目录，实际报 TS2688，改用 npm root -g 下 ts-node 已安装的 Node 声明后退出 0，未改源码。七份变更代码另外做去除模块导入导出和 import.meta 的 V8 适配语法解析及 LF 核对；名册、包文件、宿主编排及两份既有测试接线为远端静态核对，未恢复到本地执行。新增两项真实 USTAR 名册回归及增强的完整 OCI 回归仍待实际 Node 验收，未宣称全仓或真实 OCI 通过。原边界专项追加 sbom.cases 并同步共享配置精确命令，原 ready 字符串不变；集中预计 312 项（302+10），本轮实际只执行八项。GitHub 直连 DNS 仍实际失败；编码前重新取得当前 AI_MISTAKES 全文（2386 行、340999 字符）并程序化筛查全部段落及相关条目，未逐段人工通读。完整类型/Lint、Vite+、中文/文档/共享配置门禁、真实固定原件、实际 npm 安装、完整 OCI 和 Scanner 未执行。

下一步继续独立完整镜像 SBOM、许可证原文义务与扫描器漏洞证据绑定及差异审核，区分 npm 槽位、基础系统和辅助载荷；不得凭本报告认定供应链可信、许可证合规或风险已处置，再按既定路线推进双容器隔离、同连接 SCRAM 认证及集中验收。不修改依赖、锁文件、原补丁、Dockerfile、main 或真实操作授权，不运行真实 Docker、数据库、Prisma、DDL/DML、授权、设备或生产操作。PR #308 保持 Draft。

### 11.8.43 同次独立镜像 SBOM 与漏洞证据审核候选

依据 [Docker Scout SBOM](https://docs.docker.com/reference/cli/docker/scout/sbom/) 和 [Docker Scout CVE](https://docs.docker.com/reference/cli/docker/scout/cves/) 支持的 archive:// 输入，新增独立镜像风险取证入口 `node scripts/gateway-trust-db-native-image-risk-run.mjs --confirm-review-gateway-trust-native-tool-image-risk`，仍只接收原构建报告标准输入，不接收任意路径、镜像名或命令。采用原只读导出器的可选同步临时归档审核端口，直接在单次已审核的 docker save 归档回收之前扫描，不使用新标签、第二次导出、 registry:// 或镜像名回退。选择原因是新增标签会改变原构建回执的完整 inspect 对象，并非已证实的 Scout 归档模式实机兼容结果。生产入口复用同一次 Windows 本机 Docker Desktop 连接、固定输入、独立基础层、双锁、原件选择、补丁后完整文件比较及 npm 组件证据；将 imageId、archiveDigest、componentInventorySha256 和重算组件规范摘要绑定到扫描器。仅使用固定 `scout version`、`scout sbom --format cyclonedx --platform linux/amd64 archive://...`、`scout cves --exit-code --format packages --platform linux/amd64 archive://...`，不加 npm/严重性/仅已修复等过滤，记录版本前后、起止时间和 0/2 退出状态。SBOM 和 CVE 每项 300 秒，版本 30 秒，SBOM 8 MiB、其他调用 1 MiB，超限、异常、退出 2 无标准输出均拒绝。共享 Runner 仅为严格命令形状和独占临时目录 image.tar 的本地归档 SBOM 扩展原捕获预算；不扩大其他调用。入口只在本次进程删除 SCADA_/COMPOSE_/PG*/DATABASE_URL 环境变量并设置 DOCKER_SCOUT_NO_CACHE=true，不改全局配置或清除缓存。Scanner 仍可能访问自身漏洞数据服务或缓存，未认证其来源、更新时效或外部网络行为。

CycloneDX 有限投影支持顶层/嵌套组件（最多 20000、深度 8），保留各 PURL 生态计数与无标识组件；严格解码 npm PURL 名称/版本，按坐标比较内部实际槽位，保留同坐标多个扫描组件的数量、内部缺失及扫描额外坐标，不以 PURL、限定符或名称版本一致证明字节、peer/patch 快照或安装位置身份。仅对已经独立匹配包文件且内部为 DECLARED 的许可声明，比较扫描器单个有限声明的原文；冲突/不支持/缺失分别保留，EXACT_TEXT_MATCH 仅为原文相同，不证明 SPDX 语义等价、许可正文或义务满足。保留 Scanner stdout 解码文本及 UTF-8 重编码长度/SHA-256，不冒称捕获原始进程字节或完整 Schema 验证；漏洞报告未解析为逐 CVE 处置或可达性结论，真实许可正文与风险评审仍待取证。报告包含 npm 对照、生态计数、扫描输出文本及 scanEvidenceSha256；不自动上传含可能本机路径的原始输出。扫描前、两项扫描后重核临时归档原始长度和 SHA-256；导出器独立再次复核字节、完整本机 inspect 和原回执，仍须经原基础层与双锁/固定输入后置复验和成功回收才输出最终报告。退出 2 为扫描报告发现漏洞，仍输出证据并返回 2；退出 0 仅为扫描器未报告发现。sbomComplete、licenseReviewComplete、vulnerabilityReviewComplete、supplyChainVerified、sourceAuthenticated、imageSecurityVerified、startupAdmitted 及全部数据库和生产准入保持 false。

新增核心八项、原导出组两项，共十项；原 Sparkplug 捕获容量专项增加三条断言，不增加用例数。协作 Linux Node 22.16.0 实际运行完整新增核心八项及从最终远端测试复现的两项导出夹具，合计 10/10（447.833235ms，零失败、取消、跳过、todo）；真实 Node crypto、Buffer、assert/test、二进制子进程及独占临时文件，Scout、Docker、OCI 内容与回执为替身/合成证据。实际核对完整源码 Git Blob：image-risk e90734155147d2e42b17ca6bc71d23ab5b0b8f42、image-risk.cases cba65793ff2648e9faf47e08e936b597ac9d1589、native-export 3e4d51be6a77295bc3bc573fcd70b7026b4565c2；三份 node --check、核心两份 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 通过。两项导出断言/夹具为本地提取复验，不是完整 export.cases 测试文件；实际验证保留归档、回执/镜像后置复核、篡改及外部异常拒绝与回收。新 CLI、共享 Runner 容量及增强 Sparkplug 测试仅远端源码适配语法和接线核对，未运行正式全链。新核心专项追加到原 test:gateway:trust:boundary，与共享配置精确命令同步；原 ready 字符串不变，集中预计 322 项（312+10）。Git 直连 DNS 仍失败，重新取得当前 AI_MISTAKES 全文（2386 行、340999 字符）并筛查全部段落和复读相关扫描器、传输条目，未逐段人工通读。完整固定 Vite+、全仓类型/Lint/中文/文档、真实 npm 原件/OCI、Windows Scout 与实际归档兼容性待集中验收。

保持原 PR #308 Draft，未执行任何真实 Docker、Scanner、Prisma、数据库、授权、设备或生产操作，不修改依赖、锁文件、补丁、Dockerfile 或 main。继续按原路线实现双容器停止态隔离及同连接 SCRAM 认证；取得实际固定镜像扫描报告后再完成逐项 CVE、许可原文义务、组件覆盖与风险处置，不能将候选取证实现作为运行授权。

### 11.8.44 双容器停止态隔离与宿主只读登记候选

复用既有数据库停止态同进程登记与原生工具元数据审核，不改变数据库引导命令、原单库启动路径或原镜像审核范围。工具构建审核原对象登记完整 inspect，新增本机镜像深度复验及仅生成参数的固定停止态候选：精确镜像 ID、--pull never、container:<数据库完整 ID> 网络模式、同创建标签、非 root 10000:10000、/workspace、/bin/false、只读根、cap-drop ALL、no-new-privileges、私有 IPC/cgroup、runc、1 CPU、256 MiB 内存及等额 memory-swap、64 PID、16 MiB shm、64 MiB /tmp tmpfs（noexec/nosuid/nodev），无宿主挂载/端口/健康检查/重启/日志。上述限额为保守候选，尚无真实原生工具资源消耗或 Docker 兼容性证据，数据库原限额契约不变。停止态网络成员可为仅数据库或空集合，不能因此认定运行时网络已建立。

新增 prepareGatewayTrustDbDualStoppedPlan、verifyGatewayTrustDbDualStoppedPlan、registerGatewayTrustDbDualStopped、verifyGatewayTrustDbDualStopped。候选准备消费同进程数据库停止态记录，失败也不能回退旧启动记录；准备前后复验原构建镜像与数据库，拒绝同名工具。登记只读接收未来独立授权创建器返回的完整工具 ID，消费候选，双次复验创建标签、项目/角色名册、独占数据卷与网络、数据库原指纹、工具完整 inspect 及镜像；工具不能复用数据库卷或成为独立网络端点。登记和复验保持同一运行端口及原对象身份，漂移后永久失效，拒绝额外资源。只读登记不证明工具创建来源；stoppedHostSnapshotMatched 为有限宿主快照匹配，toolCreationVerified、actualToolIsolationVerified、runtimeIsolationVerified、startupAdmitted 及原数据库/生产准入均为 false。未接入真实创建、删除、启动命令或 CLI，未将原生镜像风险证据提升为准入。原单库门禁仍严格独占；双容器运行态尚未开放。

新增原生工具三项及宿主资源五项，共八项，分别留在已登记的 boundary 与 host 专项中。Linux Node 22.16.0 恢复原生工具及其测试完整源码，Git Blob 与候选一致（fc559b1c974a84b659b4f9503708c9032a6f4f00、be3f1417ff8c705f609cc4debe24a9b0e30a5a5e），两份 node --check 通过，完整原生工具专项实际 14/14（87.452375ms，零失败/取消/跳过/todo）。最终宿主候选 5fc84c74b4b556473ba744bd12f86aaa438ac13a、资源测试 2205f878ce1c6bb53bd859cb2b3acdc35a6b4340，使用远端原模块体、原 bootstrap 和原前十项同步资源夹具及新增五项执行 V8 适配回归 15/15（21292 个断言，含夹具调用）；Node 内建 API 使用有限替身，真实启动禁用。首次临时同步 Function 适配加载含顶层 await 的宿主模块失败，断言尚未执行，改用 AsyncFunction 后完成，不属于生产模块实机故障。四份候选另通过移除 ESM 导入导出后的 V8 适配语法及 LF 核对，按原中文检查器行规则复核无缺失中文；不是正式全仓门禁。原 boundary 预计 325 项（322+3），资源文件预计 25 项（20+5），原 host/boundary/ready 配置均不改。未恢复完整宿主至原生 Node、未运行原异步宿主组、完整类型/Lint/Vite+/中文/文档检查或真实 Docker。Git 直连 DNS 失败；已获取 AI_MISTAKES 全文（2386 行、340999 字符、690 段）并程序化筛查相关复盘，未逐段人工通读。

原 PR #308 保持 Draft，未执行真实 Docker、Scanner、Prisma、数据库、授权、设备或生产操作，不改依赖、锁、Dockerfile 或 main。下一步继续受控双容器创建与生命周期契约、同连接 SCRAM 身份认证及后置回收候选；真实创建仍依赖镜像风险/许可与独立授权，实际启动前后网络、挂载、权限、限额及数据库身份尚待集中验收。

### 11.8.45 双容器创建准入及本地生命周期候选

在既有同进程双容器候选与停止态登记上加固复验期间的对象消费边界。两处复验先从对应 WeakMap 移除原记录，外部宿主查询期间拒绝同对象的重入复验、登记、创建请求及撤销；只有完整原快照检查成功才恢复登记，失败永久失效。保留原单库独占门禁、固定镜像与工具名册、资源限额、原始指纹及只读登记不认证创建来源的约束。

新增 requestGatewayTrustDbDualStoppedCreation：只接受原对象及同一端口，先永久消费候选，再只读核对既有数据库停止态和本机工具镜像；漂移与缺少独立风险及操作审批分别拒绝。当前没有已获批准的供应链与操作授权记录，故返回类型为 never、无 Docker 创建分支、不接受调用方布尔值、任意容器 ID 或扫描退出码充当审批。新增 discardGatewayTrustDbDualStoppedPlan 与 discardGatewayTrustDbDualStopped，均仅撤销本地登记，不访问宿主，不证明远端资源已删除、停止或回收。所有启动、真实工具创建及数据库/生产准入继续拒绝；原单库已消费记录不能恢复，不自动重试、不接管或删除资源。

新增宿主资源六项回归（预计该文件 31 项，原 25 项），覆盖重入、缺审批、创建前漂移、原对象和端口绑定、主动撤销、禁止回退及无额外资源操作。原 boundary 预计 325 项不变，host/boundary/ready 脚本不变。协作环境使用候选原文的宿主、原生工具、引导模块和同步资源夹具执行 V8 适配 21/21（28188 个断言，包含六项新增），使用有限 Node API 替身，不是原生 Node 完整宿主验收。Linux Node 22.16.0 对候选两块生命周期源码逐字恢复，原文 SHA-256 b593fbbed0bc763aa0de01014d03ea9dd0526d5657cd6b1cf038e7ffb954927e（1920 字节）和 da4c4883ef96700b387dfe640c54e08f53bf3826775836a040fc0ad614f74cb7（1274 字节）与远端提取一致；两块及独立探针 node --check 通过，真实 node:test 8/8（114.442861ms，零失败、取消、跳过、todo），仅生命周期函数配合模拟快照端口，非仓库六项完整 Node 复验。源码 Blob ea88bf99f4222621002f280a57fc92b41a9aa950、回归 Blob 4b8d2fe75bb662ea97ec657dd454a01c96af1fea。完整 Node 宿主、固定 Vite+、中文、文档、真实 Docker 与供应链审批均待集中验收。Git 直连 DNS 失败，错误复盘全文重新获取并核对相关条目，未逐段人工重新通读。

保持原 PR #308 Draft，不合并，不运行 Docker、Scanner、Prisma、数据库初始化、DDL/DML、授权或生产操作。实际受控创建、启动/回收及同连接 SCRAM 认证仍待后续实现与独立审批，本节不改变既定路线。

### 11.8.46 受控工具停止态创建执行编排候选

复用原单库停止态、双容器候选 WeakMap、固定原生工具 createArgs 及双次宿主快照。新增无 Docker 导入、无 CLI、无授权签发的同步内部执行编排 executeGatewayTrustNativeStoppedCreation：校验完整数据库 ID，复验原候选，独立审批，审批后再次复验，执行一次固定创建，核对新完整工具 ID（不能等于数据库 ID），取得冻结且绑定本次工具、startupAdmitted=false 的后置记录。布尔或异步审批/复验结果、短 ID、非法 ID、额外输出、异步或身份漂移记录均拒绝；阶段诊断固定脱敏，不输出外部命令原文，不自动重试、停止、删除或接管资源。

原宿主 requestGatewayTrustDbDualStoppedCreation 仍仅接受同一端口与原对象，先永久消费候选，再将闭包固定复验、审批、命令与后置审核接入内部编排。两次创建前复验均重新从原镜像/数据库/创建标签生成参数并与冻结候选完整比较；创建步骤仅使用 checked 与该固定 argv、既有 30 秒预算。外部附加布尔值、审批器、容器 ID 或命令无法替换宿主内部端口。当前私有 requireDualCreationApproval 仍无任何成功分支，必须在取得独立镜像安全、许可及实际操作授权后另行实现绑定审批记录；因此当前宿主实际创建分支不可到达，不是已经获准执行。无新 CLI。复用双次停止态核验，原外部 ID 只读登记状态与 toolCreationVerified=false 保持不变；未来仅同次固定命令返回的完整 ID 经双次审核后生成 GATEWAY_TRUST_DUAL_STOPPED_CREATION_VERIFIED、toolCreationVerified=true，仍不证明实际运行隔离、镜像已获批准、数据库访问、写入、启动或生产准入。现阶段不签发该正向真实记录。

同时为本模块六处资源 ID 排序补显式 UTF-16 比较器，保持原字典序、精确成员及独占卷门禁；该问题为源码复核发现（参照 E-221），未取得本机正式 Lint 失败日志。原数据库启动及数据卷契约不变。未实际创建、启动、连接或初始化容器；共享网络命名空间在实际 Docker 停止态创建时的兼容性仍待验收。

新增独立原生创建编排十项和原宿主资源一项，共十一项；资源文件测试声明从 31 增至 32，原 boundary 预计 325 项不变。新增编排专项追加到既有 test:gateway:trust:host，package.json 与 scripts/check-shared-config.mjs 精确命令同步，原 ready、boundary 命令及依赖不变。协作 Linux Node.js 22.16.0 实际对两份新增完整 MJS 运行 node --check、node --test（10/10，75.492613ms，零失败、取消、跳过、todo），TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 及本地 Node 声明检查退出 0；新增生产模块与测试的 Git Blob 分别为 5dd7c63545b4b03b9c916eb9eb65075b88b400a7、73e180265108972fbc7038e606c68b67a4488ddf，与实测文件完全一致。十项以同步端口替身覆盖固定正向顺序、审批缺失、非同步返回、二次复验、未知创建结果、非法工具 ID、后置失败及记录身份与准入拒绝；不提供真实 Docker 或实际审批。

最终宿主 Blob 8ff91296a1deeb8adb24d145f5a9cf3bdc463afe、资源测试 Blob 0289f0f7a9533dfa3827f8db720f9bebc9d33ca0；以远端候选原文装配宿主、原工具、原引导及新编排模块，使用有限 Node API、断言、克隆和哈希替身（SHA-256 两已知向量先验通过），实际 V8 同步子集 22/22（29184 个断言，含原十项、后续十二项双容器与新增附加审批参数拒绝），未运行原异步宿主测试或完整 Node ESM。实际正向创建命令及后置来源记录在真实宿主上仍不可达，不能以独立核心替身通过认定已执行真实创建。共享配置与 package JSON 静态对照及原 ready 未变已核对；未运行正式 config:check、Vite+、中文/文档及全仓质量链。GitHub 直连 DNS 未解析，协作环境无固定 pnpm/Vite+，编码前重新获取错误复盘全文并核对 E-221/E-222/E-239/E-263/E-265/E-270 等相关条目，未逐段人工重新通读。

保持 PR #308 Draft，未执行真实 Docker、Scanner、Prisma、数据库、授权、设备或生产操作，不修改依赖、锁、Dockerfile 或 main。继续双容器运行态隔离、同连接 SCRAM、数据库基准及后置回收；实际创建与启动仍依赖独立镜像风险/许可审批及操作授权。

### 11.8.47 双容器数据库启动及独立交接态候选

现有工具镜像及停止态容器均固定 /bin/false、空 CMD，不能把 docker start 当作替换启动命令的接口，也不能对从未启动或已退出的工具直接 docker exec；核对 [Docker start](https://docs.docker.com/reference/cli/docker/container/start/) 与 [Docker exec](https://docs.docker.com/reference/cli/docker/container/exec/) 的公开契约。保留原镜像、固定创建参数、独占网络/数据卷、回环 HBA、非 root 工具及全部资源限制，不引入常驻 Shell、任意 keeper、通用 exec 或开放端口。本批只推进数据库引导交接而工具仍从未启动的独立过渡态，不声称两个进程均已运行。工具实际一次性入口、运行态命名空间与同连接认证仍需继续实现并验收。

新增 reviewGatewayTrustDualDatabaseTransition 比较分别通过完整宿主核验的双停止态与数据库交接态快照；仅允许数据库 created→running、合法首次 StartedAt、唯一数据库网络成员/端点及固定凭据 tmpfs 的 inspect 展示差异；其余数据库、网络、卷、工具完整快照、项目和创建名册、审核报告均必须不变。数据库实际运行态仍须唯一固定网络端点，工具仍严格满足原从未启动、完整镜像/标签、无独立网络端点/端口、私有资源及无持久挂载审核。该比较不是可独立签发宿主或运行准入的公开证据；只在两侧实际宿主核验后使用，不把配置匹配当成内核网络命名空间、认证或数据库就绪证明。

新增独立 startGatewayTrustDbDualDatabase、verifyGatewayTrustDbDualDatabaseRunning。启动入口仅接受同一 run 和本次真实命令创建来源记录，先永久消费；外部 ID 只读登记、复制或替换端口拒绝，不能回退单库入口。双次停止态与指纹复核后，私有镜像风险及数据库初始化操作审批目前固定拒绝，无法以外部参数覆盖。未来批准后只允许复用既有引导及独立凭据租约，经原停止态双次复验执行固定数据库 ID 的 start --attach --interactive，工具不启动；数据库交接后完整双容器快照、过渡比较、再次快照及附着/租约复验通过才签发独立冻结记录。bootstrapHandoff 与 toolStopped 只表示有限交接及停止态证据；runtimeIsolationVerified、databaseAuthenticated、databaseAdmissionPassed、databaseWriteAdmitted、startupAdmitted、productionAdmitted 保持 false，不声称数据库未写入（既有引导包含 initdb/createdb）。运行记录绑定原 Runner 与租约，复验期间暂停登记、失败永久失效，关闭本地附着先废止记录且不可重入恢复；失败仅尝试本地附着回收，远端状态需独立确认，不自动重试、停止、删除或接管。旧单库公开入口仍严格独占，不接受新记录。当前正向宿主启动分支不可到达，不新增 CLI，也不执行真实数据库操作。

新增原生过渡比较八项、宿主资源两项，共十项；资源文件预计 34 项（原 32+2），原 boundary 预计 325 项不变。新增专项加入既有 test:gateway:trust:host，package.json 与共享配置精确断言同步，原 ready 和 boundary 字符串不变。Linux Node 22.16.0 实际两份新增完整 MJS node --check、TypeScript 5.8.3 strict checkJs/noEmit/NodeNext（本地 Node 类型）退出 0，最终原生 Node 专项 8/8（72.031589ms，零失败、取消、跳过、todo）。两份实测字节最终 Git Blob b2206d0f02408637eb8edecbaf867755f9909c9a、5a31776219179e14e55b2cda9f812ce9130b444e 与远端候选一致。使用独立合成前后快照，覆盖合法状态过渡、固定 tmpfs、额外网络、工具启动/配置、数据库生命周期、卷、引导、名册及挂载漂移拒绝。首轮局部 checkJs 发现测试空数组推断为 never[]，增加中文 JSDoc string[]；源码传输发现末尾 LF 差异，补 LF 后重新实际执行上述检查与测试并核对 Blob，详见 E-271/E-272。

宿主 Blob f6de16bb89f55e503f12591a9c0a521d201009cb、资源测试 Blob 99b34f56fa08a576ce1248f39a256e257f596b40；实际用远端候选模块体装配宿主、原生工具、引导、创建及新增过渡比较，V8 适配原十项同步资源及十四项双容器用例 24/24（31825 个断言，含新增一个异步拒绝测试及一个核验伪造拒绝测试），有限 Node API、断言、克隆及 SHA-256 替身（两个已知向量先验通过），启动端口禁用。未运行原十项异步宿主用例、完整原生 Node ESM 或实际正向宿主交接；新正向比较仅合成独立快照。代码与共享配置静态接线已核对，未执行正式 config:check、messages:check、Vite+、Markdown 或完整质量链。Git 直连再次实际 DNS 失败，缺固定 pnpm/Vite+；重新获取错误复盘全文并核对相关生命周期/归档条目，未逐段人工重读全文。

保持 PR #308 Draft、Assignee adui-dev，不合并，不运行实际 Docker、Scanner、Prisma、数据库初始化、DDL/DML、授权、设备或生产操作，不改依赖、锁文件、Dockerfile 或 main。独立供应链风险/许可及真实操作授权保持拒绝；下一步继续固定工具一次性执行入口、双运行态隔离及同连接 SCRAM，不变更既定路线，不提前标记双容器实机验收或准入。

### 11.8.48 原生工具固定一次性隔离探针及镜像载荷绑定候选

在 11.8.47 的数据库交接态与工具从未启动边界之上，新增独立 gateway-trust-db-native-entry.mjs。仅在无额外参数时输出固定 READY 标记，接受唯一 ASCII FINISH 帧并等待标准输入 EOF，完整一致后输出固定 DONE 标记且退出 0；空、截断、错误、重复、尾随、二进制、超长输入及额外参数均拒绝。15 秒整次预算覆盖输入、输出和 EOF 等待，超时退出 1；不回显输入、不读取秘密、不执行任意代码或子命令、不导入数据库驱动、不连接网络。15 秒是候选探针预算，实际 Docker Desktop 宿主核验时延尚未实测。探针仅用于未来运行态观察窗口，不是 SCRAM 认证或 Prisma 执行器。

固定入口原文独立绑定 Git Blob eebff68197fcc4fff69d75fb91ecbc62368f3877、1452 字节及 SHA-256 3d66999a15f64029571cb3ebde37b588ab48a2af9521324f31431ec8551b600b；不把当前新增文件混入历史固定二十项依赖材料。构建准备从固定 Git 对象读取并审核后以独占文件写入专用上下文 entry.mjs，Dockerfile 仅新增复制到 /workspace/native-entry.mjs，root:root、0444；默认 ENTRYPOINT /bin/false、空 CMD、用户及其他运行配置均不变。最终镜像内版本探针审核入口文件属性、原始字节与摘要，但不执行入口。原构建回执复核另行读取该固定 Git 对象；当前构建定义和检查器摘要仍绑定原回执。原始依赖、锁、基础镜像、归档和安装材料不变。固定入口任何字节变化（包括自动格式化）必须重新核对真实源码并更新固定证据、复验，不允许仅为消除告警取消完整性约束。

同次 OCI 载荷审核只新增一个明确白名单路径，要求普通文件、精确 root:root 与 0444、最终原字节、Git 对象及 SHA-256，并将独立计算摘要与镜像内探针报告交叉核对；新增 fixedEntryFileMatched、nativeEntrySha256 仅为固定文件证据。同次原始归档、原镜像、基础层、构建回执及回收门禁保持不变；载荷编排额外要求该固定入口证据。旧镜像或旧回执没有新文件/证据或摘要不匹配时不得按新候选准入；需要按既定流程重新构建与审核，未实际执行。当前仍无真实执行容器入口覆盖、固定工具启动附着、双运行态或后置退出证明。下一步须将明确批准的同次创建记录绑定固定 Node/入口参数、实际附着、完整运行态隔离和退出回收，再实施同连接 SCRAM，禁止通过任意 exec、Shell 或外部参数绕过。

新增八项测试：一次性入口真实子进程六项，构建固定入口绑定一项，OCI 固定入口负向一项。Linux Node 22.16.0 实际执行新增入口专项 6/6（15548.870479ms，零失败、取消、跳过、todo），其中完整帧但不发送 EOF 的真实子进程在约 15046ms 退出 1。其余覆盖完整帧和 EOF、空/截断/错误/重复/尾随/二进制/超长输入、额外参数及分段输入。两份新增 MJS 的 node --check 与 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext（本机 Node 声明）退出 0；本地实测原始 Git Blob 与远端候选完全一致（入口 eebff68197fcc4fff69d75fb91ecbc62368f3877，测试 4673549952fa68ff4a7a3096970b1b68233d40a1）。入口只运行本机 Node 子进程，不启动 Docker 或连接数据库。

构建候选 bb4778d7cfec5e944d0a5a7eeede09924acfc070、Dockerfile 1f7555204417fe5106e6dbeac287926241125057、回执 e53c4867af287cd508a9ca13f5a152a88775e81a、载荷 709919682f957d314996869064cf736a519e42a3、载荷编排 ba600d78fab74d1f353902a3a08cf3f06cea92de、构建用例 4b01bc3e841033748d87ad455d6c8610531c2ecb、OCI 用例 68f5cb62d31d94cc32612524c1740895032a37ab。通过远端 Blob 回读静态核对固定摘要、独立材料装配、默认入口、OCI 白名单与探针证据接线、LF、package.json 与共享配置；新增入口六项加入原 test:gateway:trust:host，构建用例声明 10 项、文件系统用例声明 42 项，boundary 集中预计 327 项（原 325+2），原 boundary 和 ready 命令保持不变。新增构建/OCI 两项及其余旧专项未实际执行，不将静态检查或入口子进程通过视为 OCI、真实镜像或宿主验证。Git 直连 DNS 受限，缺固定 pnpm/Vite+；已重新获取错误复盘全文并核对相关条目，未逐段人工通读。正式全量类型/Lint、Vite+、中文文案、文档、真实构建、OCI/SBOM/Scanner、容器实际运行及内核隔离均待集中验收。

保持原 PR #308 Draft、Assignee adui-dev，不合并。不运行实际 Docker、Scanner、Prisma、数据库初始化、DDL/DML、授权、设备或生产操作，不改依赖、锁文件或 main。固定文件审核及握手通过均不授予镜像风险/许可、启动、认证、数据库或生产准入；宿主固定拒绝不变。

### 11.8.49 固定工具附着监督器候选

新增独立固定工具附着监督器：同次 READY、运行态核验、唯一 FINISH 与 EOF、DONE、正常本地 close 和独立远端退出核验；15 秒单调预算及 3 秒本地回收预算，失败不重试或自动删除。 核验端口必须同步返回且无额外结果；输出只允许固定分段帧，任何 stderr、额外输出、错误退出或信号均拒绝；宿主同步复验结束后重新检查单调时钟，不能以事件循环延迟放宽截止。正常完成帧及本地 close 后须独立远端核验，仍不证明实际内核隔离、容器回收或认证。失败保持固定脱敏首个阶段诊断，仅尝试本地进程终止并等待 close。

协作 Linux Node 22.16.0 重新对前轮两份候选文件实际复验：9/9（1274.605164ms，0 失败、取消、跳过、todo），两份 node --check 及 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查退出 0。实测 Git Blob 32f5edab0e1c9e81c53ac9ccd7c23a2080cadb09（监督器）、adef5c9cc37bff512f92b56ee75d023b0fc03290（测试）、eebff68197fcc4fff69d75fb91ecbc62368f3877（原固定入口）一致。测试使用真实本机 Node 子进程及合成核验回调，不代表真实 Docker 或远端退出；九项追加原 host 专项并同步共享配置精确命令，boundary 预计 327 项及 ready 原命令不变。正式 Vite+、全仓、OCI 与真实 Docker/数据库未运行；Git 直连 DNS 失败。已重新获取错误复盘全文并复核相关条目，未逐段人工通读。

本批仅提交独立附着候选，不接入真实 Docker 启动端口，不改变镜像默认入口、停止态创建参数或宿主审批。实际工具创建参数、双运行态宿主快照及生命周期接线、同连接 SCRAM 仍待完成；所有实际启动、风险/许可、数据库写入及生产准入保持拒绝。 保持原 PR #308 Draft、Assignee adui-dev，不合并，不执行实际 Docker、Prisma、数据库或现场操作。

### 11.8.50 固定工具创建与三态宿主接线候选

固定容器创建参数改为绝对路径 /usr/local/bin/node 与唯一 /workspace/native-entry.mjs；镜像默认 /bin/false、空 CMD 不变。明确 STDIN/STDOUT/STDERR 单次附着、非 TTY；Config.Entrypoint/Cmd 与 Path/Args 双重核验，created/running/exited 三态分别检查 PID、起止时间（九位小数顺序）、OOM、退出码、错误、暂停、重启及原镜像、权限、网络、卷与限额。

宿主新增 startGatewayTrustDbDualNativeProbe，只消费同一 Runner 已登记的数据库交接记录，核验前后租约与数据库附着，审批前后原双快照，固定工具 ID 的 start --attach --interactive；READY 后两次运行态宿主快照并比较原状态，观察查询按剩余单调预算收紧，DONE 与本地 close 后两次独立退出快照并比较启动时刻。失败永久消费记录，无任意命令、外部审批器或自动停止/删除；数据库本地附着仍归原调用方，成功结果仅有限证据，非新认证授权。当前私有审批始终拒绝；正向宿主调用不可达。

Linux Node 22.16.0 新三态核心与测试实际 6/6（67.188336ms，0 失败、取消、跳过、todo），两份 node --check 与 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 退出 0；实际 Git Blob 726b3479c8657e5ed527c6322529cb1e6d1efd70、281fe082ba4cd71ba3074530023061568439fd28 与远端一致。固定工具元数据/宿主原测试夹具同步改动并各新增一项，四份接线候选仅经锚点及 V8 去 ESM 适配语法核对，未运行完整 Node 元数据、宿主资源或 Vite+，不把六项独立核心测试视为宿主验收。新增六项加入 host 专项并同步共享配置，资源专项预计 35 项、boundary 预计 328 项，原 ready 与 boundary 命令不变。

实际 Docker Desktop 字段、启动时延、STDIN EOF、共享网络命名空间的内核身份、真实退出及数据库认证仍未验收；15 秒观察与每次剩余查询预算是候选约束，同步外部命令超时不证明硬终止。严格快照比较可能拒绝 Docker 实际展示变化，须取得真实证据再评估，不提前放宽。未执行 Docker、Scanner、Prisma、数据库、授权或现场操作。所有启动、风险/许可、基准、ACL、写入及生产准入仍拒绝，下一步继续同连接 SCRAM 与原生事务安全门禁；一次性隔离探针退出后不可复用为任意 exec 或数据库连接。 PR #308 保持 Draft、Assignee adui-dev，不合并，不改依赖、锁文件、镜像构建定义或 main。Docker 官方 create/start 仅在创建时设置命令，启动仅附着已固定的命令；参见 https://docs.docker.com/reference/cli/docker/container/create/ 与 https://docs.docker.com/reference/cli/docker/container/start/ 。本批根据 Docker CLI opts.go 公开源码核对 OpenStdin 与 AttachStdin 为 true 时 StdinOnce=true，仍待固定本机 CLI 版本实测。

### 11.8.51 原生同连接 SCRAM 身份核验核心候选

重新核对固定上游 Provider rc.25 提交 e023771490d318a8586017871db80d4cc9f618d5 的控制 Driver、配置组件、控制 facade、会话设置、CLI 控制客户端源码以及 pg@8.23.1 client.js/connection-parameters.js/defaults.js。Provider 控制 Driver query 仅返回 rows，close 吞掉底层 end 拒绝；公开 createPostgresControlClient 的选项仅 connection/extensions，不接受任意 driver，CLI 内部连接私有。pg 源码注册明文、MD5、SASL 处理器，所核对连接参数和默认配置未发现 PGREQUIREAUTH/requireAuth。没有取得实际安装的 rc.35/rc.25 公开包原件或成功验证其程序化组合接口；不得凭源码布局推导发布导出，不猴子补丁、不以 psql 或独立 Client 结果冒充同一规划连接。 上游参考：[Provider 控制 Driver](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/3-targets/postgres/3-driver/src/exports/control.ts)、[控制 facade](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/3-targets/postgres/9-facade/src/exports/control.ts)、[CLI 控制客户端](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/1-framework/3-tooling/cli/src/control-api/client.ts)、[pg 固定客户端](https://github.com/brianc/node-postgres/blob/pg%408.23.1/packages/pg/lib/client.js)。

新增 gateway-trust-db-native-session.mjs，按固定 Provider rc.25 源码已核对的控制驱动 familyId=sql、targetId=postgres、query 返回仅 rows、close 异步契约实现独立一次性核验。接收已打开且由未来独立批准入口独占的驱动和独立登记的 systemIdentifier，不打开连接、不接收 URL、口令、任意 SQL 或规划回调。固定 BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY、两次完全一致的身份 SELECT、ROLLBACK 及同对象 close；两次查询绑定角色、数据库、PostgreSQL 190000、SYSTEM_USER 的 SCRAM 结果、IPv4 双端回环 5432、实际集群标识、PID、后端启动及事务起始微秒整数文本、固定只读启动/事务参数和服务端配置。额外/缺失行、PID 复用、事务代次漂移、类型/方法替换及重复消费拒绝。固定安装库、角色和回环设置与现有 bootstrap 源码静态对照一致。

预算候选为 15 秒观察、单次查询最多 5 秒、回滚与关闭各最多 3 秒；只能收紧，异步执行前固定，单调时钟防止同步阻塞使定时器迟到。正常响应但身份不匹配时尝试固定回滚；驱动 Promise 拒绝或等待超时时不假定服务器已经停止查询，不并发发送回滚，只尝试原驱动关闭，明确保留回滚及远端状态未知。原始异常、行内容及连接信息不回显，不重试。rows 为空只证明驱动返回预期形状，不证明实际 ROLLBACK 命令标签；close 返回也不证明后端已消失。 候选初稿复审发现驱动拒绝不一定代表查询结束、预算引用可能在异步阶段被修改；在提交前修正并新增同步替代、预算修改回归，未观察到真实数据库事故。

Linux Node 22.16.0 实际两份 node --check 和 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查退出 0；新增原生 Node 专项最终 17/17（293.825128ms，零失败、取消、跳过、todo）。使用实际候选模块、Node 断言/计时器及合成控制驱动，未执行真实 SQL 或 SCRAM 协议。两份最终实测 Git Blob 与远端一致：83d60a8a538d7e71e043bfb19ffa4b40c7b1e187、45fc9c765aa11ec11e4e1d4b4a1b7f60af25e843。新增 17 项接入既有 test:gateway:trust:boundary，package JSON 和共享配置命令静态一致，预计 345 项（328+17），host 及 ready 原字符串不变。Git 直连 DNS 失败；缺固定 pnpm/Vite+、Docker、真实已安装 Prisma RC 和 PostgreSQL，未执行正式共享配置、中文、文档或全仓验收。错误复盘全文已获取并筛查相关条目，未逐段人工通读。

本次仅为认证后同一候选控制会话身份核心，不接入容器固定入口、不签发任何真实授权。clientScramRequired、nativeConnectionVerified、planningConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed、baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、startupAdmitted、productionAdmitted 均为 false。不能证明在发送口令前拒绝认证降级、实际同一规划连接、SQL 真实可运行或实际事务/后端回收；不得因候选通过开放凭据。下一步核实已安装公开控制接口、认证前强制约束及同连接原生规划接线，缺证据继续固定拒绝，再推进基准、目录及 ACL。PR #308 保持 Draft、Assignee adui-dev，不合并，不运行真实 Docker、Prisma、数据库、DDL/DML 或授权，不改依赖、锁文件、HBA、监听地址、固定镜像入口或 main。

### 11.8.52 原生公开控制接口与认证前防降级取证（待实测）

固定 Provider RC25 的发布壳清单（非内部 workspace 包清单）明确映射 @prisma/orm-postgres/driver/control、/family/control、/target/control、/adapter/control，以及 @prisma/orm-toolchain/cli/control-api。后者公开 createControlClient，允许传入 driver descriptor；PostgresControlDriver 构造器接受已有 pg Client。Provider 源码的 toolchain 依赖为 workspace:8.0.0-rc.25，当前仓库锁定的实际依赖快照为 8.0.0-rc.25；不依赖 pnpm 偶然提升或假定 prisma/control-api 存在。已核对 dbUpdate(mode=plan) 将当前登记的 driver 传给 executeDbUpdate，显式连接后省略 connection 可避免再次连接。上述均为固定上游源码及仓库锁证据，不是已安装发布包、实际规划或认证证明。

**固定公开发布映射。** 来源为 [Provider 发布壳](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/9-public/%40prisma/orm-postgres/package.json)（Blob 3f81a7a6e811b6863181a26e0ae95c477a6ed926）和 [Toolchain 发布壳](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/9-public/%40prisma/orm-toolchain/package.json)（Blob 8f34bee4e4077f22edea73ef8c58c7b9377bb813）。Provider 的 ./driver/control、./family/control、./target/control、./adapter/control 分别映射 ./dist/driver__control.mjs、./dist/family__control.mjs、./dist/target__control.mjs、./dist/adapter__control.mjs，toolchain 的 ./cli/control-api 映射 ./dist/cli__control-api.mjs。这些是发布清单声明，禁止直接 import dist 文件或 @internal 模块。实际已安装工具链须从已验证 Provider 的声明依赖上下文解析，并证明同一固定锁快照、原件与镜像文件身份；若装配必须改依赖则另行评审。当前 lock Blob c84d33e449f228fee0e2818966603a8713d78efb。

**固定控制调用链。** [控制驱动](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/3-targets/postgres/3-driver/src/exports/control.ts)（Blob aabd45be6fc3ab26cb38a4a8816c7fb14a46f7f2）、[控制 API 导出](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/1-framework/3-tooling/cli/src/exports/control-api.ts)（Blob 9bb0d12be98ceb483ad712fa65b0190b2cb31447）、[控制客户端](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/1-framework/3-tooling/cli/src/control-api/client.ts)（Blob 82494ee98ca0b0a4b0c2b1c999045431a50497d3）及 [参数类型](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/1-framework/3-tooling/cli/src/control-api/types.ts)（Blob aa5e600f1204471f11f1c25688b0b367973c1025）证明源码级组成路线：createControlClient 接受 family/target/adapter/driver；connect 从 descriptor.create 获得驱动，dbUpdate 在不传 connection 时使用 ensureConnected 的既有驱动，再传入 executeDbUpdate。无默认 connection 时未连接会拒绝。PostgresControlDriver.query 仍转发至构造传入的 Client；close 吞掉底层 end 拒绝，不能替代独立回收证据。dbUpdate 的 mode=plan 是官方程序化候选，仍需验证同一事务中的真实查询、计划语义、migrationsDir 所需原件及实际结果；不假定全部查询已审核、不开放 apply。

**认证前候选与验收次序。** 核对 [pg 固定客户端](https://github.com/brianc/node-postgres/blob/pg%408.23.1/packages/pg/lib/client.js)、[连接实现](https://github.com/brianc/node-postgres/blob/pg%408.23.1/packages/pg/lib/connection.js) 以及固定 Provider session-settings.ts：pg Client 构造允许 stream，但 Provider descriptor 从 URL 构造 Client 时未公开 stream 传递。若实际公开类型和固定发布包允许，优先评审受控传输边界与原 pg SCRAM 实现组合，不改变服务端认证、不自行实现密码证明。必须在任何真实秘密进入客户端前以隔离合成协议端验证明文请求、MD5 请求、无认证直接成功、非 SCRAM SASL、降级/越序/重复认证帧、截断/拆分/合并、异常长度、错误/EOF/超时等均失败关闭；验证正常 SCRAM 由实际固定 SDK 完成服务端签名核验，禁止将解析单个帧、password 回调次数、SYSTEM_USER 或模拟协议成功当作完整认证证明。若固定 SDK 公开能力不支持有界防降级及同一连接，继续拒绝并单独评审官方替代方案。任何可能进入真实口令处理的候选传输均必须先做专门安全审阅。

pg@8.23.1 的明文、MD5 与 SASL 处理均可调用同一密码获取流程；password 回调、PGREQUIREAUTH、连接后 SYSTEM_USER 检查均不能单独证明在发送口令前强制 SCRAM。该版本源码允许构造时传入 stream，但 Provider URL descriptor 的固定连接配置并未提供该注入端口；自有 Client 与固定传输边界仅作为下一步候选，须先核实实际包公开类型、模块解析、装配和无真实凭据的协议负向证据。不实施私有 Client 猴子补丁、不通过另一个连接证明同一规划连接、不重写 SCRAM 密码算法。

下一步优先取得既有固定锁归档与已审核镜像内实际公开导出，使用一次性受控 driver descriptor 绑定同一个原生 Client/ControlDriver；不设置默认连接、禁止重复 create、无任意 URL、规划仅 mode=plan、禁止传 connection 和任何 apply/授权参数。原 native-session 专项会回滚并关闭连接，不得将其报告当作后续新连接的授权；未来必须在同一受控生命周期内先核验后端和事务，再执行官方规划、复核后回滚并关闭。程序化 DbUpdateResult 不等同于 CLI JSON envelope，须独立核对真实结果形状，禁止自行包装为官方 CLI 输出。固定 migrationsDir 原件及目录范围、拒绝 consent、事务代次、实际后端消失仍须验证。

本批通过 GitHub 重新取得当前分支源码、固定锁、ROADMAP、相关上下文与验收、ADR 及固定上游 rc.25 发布壳与控制源码；对发布版本、六个 Provider 公开子路径、toolchain 公开控制入口、构造器、descriptor 注入、规划 mode 及连接复用路径进行源码静态对照，首次将 workspace: 前缀误当作实际发布版本的字符串比较已按源清单与本仓库 lock 快照区分，不视为发布包实测。协作 Node 22.16.0，git ls-remote 直连 GitHub DNS 失败，无固定 pnpm/Docker/已安装 RC；公开 npm/CDN 原件尝试未取得。已重新获取 AI_MISTAKES 全文并筛查相关条目，但未逐段通读。依据 AGENTS.md 本批只修改研发与验证文档，不编写或接线新执行代码，不新增测试、不重新运行历史 17 项；boundary 预计 345 项不变，正式 Vite+、文档检查与实机待验收。

clientScramRequired、nativeConnectionVerified、planningConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed 及所有启动、基准、ACL、计划、数据库与生产准入仍为 false。不修改依赖、锁文件、镜像入口、HBA、监听地址或 main，不使用真实口令、不执行 Docker、Prisma、数据库、DDL/DML 或授权。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 11.8.53 固定原生 SCRAM 双向字节门禁候选

新增 gateway-trust-db-native-scram.mjs，从未来独立固定 StartupMessage 之后开始，限定 PostgreSQL 19 非 TLS、协议 3.0、pg@8.23.1 源码形状的双向认证与启动帧。仅接受 SCRAM-SHA-256 唯一机制、固定 n,,n=*,r= 初始响应、18 字节规范 Base64 客户端随机数及服务端扩展随机数、1–64 字节盐、4096–100000 次迭代、c=biws 的同一随机数及 32 字节证明形状、32 字节服务端签名形状、AuthenticationOk，随后参数、唯一 8 字节 BackendKeyData 和空闲 ReadyForQuery。拒绝明文、MD5、直接成功、其他 SASL、重复或越序、非法类型/长度/方向、截断及尾随帧。

候选边界：单帧（含类型字节）8192 字节、累计双向 65536 字节、启动参数最多 128 项、单调观察预算至多 15 秒，只允许收紧。按方向累积拆包，每次仅返回审核完成的独立帧副本，整批发现非法帧不返回本批数据；失败永久失效，诊断不回显原始帧。截断须在未来 EOF/关闭时显式调用失败路径，单调预算只在调用中检查，不能自动断开真实 Socket。已返回帧无法撤回，清空当前缓冲引用不证明 JavaScript 内存安全擦除。固定迭代、nonce、启动顺序及消息大小是本次选择的收紧候选，不是通用 PostgreSQL 兼容层。

协议参考：[PostgreSQL 19 消息格式](https://www.postgresql.org/docs/19/protocol-message-formats.html)、[消息流程](https://www.postgresql.org/docs/19/protocol-flow.html) 与 [pg 8.23.1 固定 SCRAM 源码](https://github.com/brianc/node-postgres/blob/pg%408.23.1/packages/pg/lib/crypto/sasl.js)。候选只支持当前固定协议 3.0 的四字节取消密钥，不支持 3.2、TLS/通道绑定、认证扩展、NoticeResponse 或通用代理。合法 PostgreSQL 实现亦可能因候选限制被拒绝，实测前不放宽。

协作 Linux Node 22.16.0 实际最终 node --test 14/14（122.746346ms，零失败、取消、跳过、todo），两份 node --check 与 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查均通过。首次类型检查错误包括 Node 声明路径错误及 TS2367 阶段收窄（E-273）；调整至现有 Node 声明目录及统一方向函数，补充非法方向、初始响应内层长度、128 参数边界后重跑。最终实测与远端 Git Blob 一致：核心 cb8750b4c8bfa19f60e978f8d14943f2f8820567、测试 3b8a41b1d7d62709d85f065a320fa19a38af57c1。专项接入 test:gateway:trust:boundary 并同步共享配置精确命令，预计 359 项（345+14），host/ready 原命令不变；未运行全量 boundary、正式 config:check、Vite+、messages:check 或 docs:check。

正向夹具使用合成 nonce、盐、证明及签名字节，仅校验协议形状和顺序，不运行 pg SDK、密码计算、签名密码学验证、真实 TCP、Docker、Prisma、数据库或现场操作。clientScramRequired、serverSignatureVerified、nativeConnectionVerified、planningConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed、baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、startupAdmitted、productionAdmitted 均为 false。不接入容器入口、不修改依赖、锁、镜像材料、HBA、监听地址或 main。固定 npm 原件及实际公开装配未取得；Git 直连 DNS 失败。错误复盘全文已重新获取并筛查相关条目，未逐段通读；正式仓库编码前全文阅读要求仍有缺口，不视为已满足。

下一步须在无真实凭据的固定 SDK 与合成协议端中验证受控双向传输实际拦截及关闭：审查启动消息、连接独占、硬期限和分批传递顺序，尤其避免同次签名错误后仍向 SDK 投递 AuthenticationOk/ReadyForQuery，只有固定 SDK 自身签名核验及成功连接后才能形成后续有限证据；错误、EOF、异步发送和重入须永久关闭。之后才进入同一 Client 的原生规划及目录/ACL，不以合成帧通过开启真实凭据。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 11.8.54 固定 SDK 受控传输装配前置审查与签名错误投递屏障

**固定材料与范围。** 上一轮重新核对 pnpm-lock.yaml Blob c84d33e449f228fee0e2818966603a8713d78efb：Provider 8.0.0-rc.25 快照关联 pg@8.23.1，后者依赖 pg-protocol@1.16.1，Toolchain 8.0.0-rc.25 独立快照存在，四种包均有固定 SHA-512 SRI。2026-12-11 续作重新核对原 Draft PR HEAD c07ca896157d3efd8119c376a029a366bf449edc，确认前次文档写入未更新分支；协作 Node 22.16.0 实际 git ls-remote 与 npm 固定 tarball HEAD 请求均因 DNS 失败，npm cache ls pg 无输出，未取得固定发布包或安装其他版本。仍须通过既有锁图、独立 SRI 原件、实际包文件及镜像来源核验同一解析槽位，不能只比较 package.json 版本。

**认证期拒绝与就绪时序。** 上一轮已取得固定上游 [pg Client](https://github.com/brianc/node-postgres/blob/pg%408.23.1/packages/pg/lib/client.js)（Blob 2b13c1de74ce2742e521eb2ef71803b1da579439）、[Connection](https://github.com/brianc/node-postgres/blob/pg%408.23.1/packages/pg/lib/connection.js)（85f3113a19a2f2e017630e58211c07ff04ad01ef）、[SCRAM](https://github.com/brianc/node-postgres/blob/pg%408.23.1/packages/pg/lib/crypto/sasl.js)（ea63b24130b6c04aac83bc8787a3dde46cf85683）及 pg-protocol parser（df48ca4a12cbae471ebf03da4f26b921e4f27f3f）。Connection 在调用 stream.connect 之后登记连接监听，非 TLS 路径以 data 事件交给解析器，解析器一次可连续处理多帧。Client 的 SASL final 捕获签名错误并向 Connection 发出 error；认证期错误处理可设置失败状态并调用连接回调而不发出 Client 自身 error、不立即销毁 stream，随后 ReadyForQuery 仍可能触发 connect 事件及就绪队列。字节门禁的通过不证明 SDK 已接受服务端签名。

前次实际从上述固定 Client 与 SCRAM 源码提取 connect、SASL final、ReadyForQuery、错误处理及 final 解析/比较函数，以 V8 合成状态、预置签名文本及事件/回调计数替身执行三组探针：错误签名无屏障时连接 Promise 拒绝、Client error 事件 0、connect 事件 1、就绪队列调用 1；在帧间观察连接 Promise 拒绝后，后续就绪帧不投递、connect 及队列调用均 0；匹配签名文本对照完成连接。3/3 是前次已执行的源码片段行为探针，不是完整 SDK、Node Socket、密码学或真实认证验收。本次未重新运行探针。源级风险尚未发生在已接线仓库运行入口，不作为已发生的仓库错误新增 E 编号。

**装配候选验收条件。**

- 从已核验的固定依赖槽位解析 pg、Provider 与 Toolchain 公开入口，核实纯 JS Client 的实际 stream 注入契约及类型。仅消费一次固定合成端点，提前登记连接 Promise 的拒绝观察及关闭处理，不在 SDK 注册监听前同步发出 connect，不允许任意 URL、真实凭据、环境继承、私有属性或猴子补丁。
- 固定 StartupMessage 使用协议 3.0 无类型字节长度前缀，核对 user、database、client_encoding=UTF8 和显式允许的会话参数，拒绝缺失、重复、额外和漂移字段、SSLRequest、CancelRequest、replication、任意 options。固定源码 ConnectionParameters 对多种假值回退到环境或默认值，不能仅传空字符串或 false 推断隔离；应使用白名单环境并核对实际传出字节。
- 保持 §11.8.53 整批有界审核，已审核 server 帧逐个串行投递；单独交付 SASL final，允许已登记的连接拒绝处理运行后检查永久失效、截止及关闭状态。失败清理待投递帧、终止本次传输，不再投递 AuthenticationOk/ReadyForQuery。不得提前等待整个 connect 成功形成死锁；单个微任务屏障只在上述片段探针中成立，实际固定 SDK 的调度、背压、重入和解析行为仍须实测。
- 主动硬截止覆盖连接前、异步密码回调及计算、分帧投递和清理，并使用单调时钟检查迟到定时器；失败、EOF、写入拒绝、重复连接、未知方向、迟到异步完成和关闭前重入永久消费，不转发原始错误。调用 destroy 或 close Promise 返回不等于实际本地关闭及远端后端回收。
- 使用合成协议端执行固定 SDK 正负向：正确密码证明、错误密码、错误服务端签名且后续帧粘包、拆分及迟到帧；独立核对 connect Promise、事件、发送字节及实际关闭。明文、MD5、直接成功和其他机制负向须证明未发送口令或证明帧。禁止排队或发送任意 SQL，认证后业务流量继续拒绝，后续同连接规划独立评审。

**交付边界。** 本次仅补齐前次审查文档，未修改执行代码、依赖、锁、镜像入口、HBA、监听地址或 main。上一轮已获取错误复盘全文但未逐段读完，本轮亦未完成编码前全文阅读，按 AGENTS.md 不进入代码修改。boundary 预计仍为 359 项，未重跑原 14 项或正式全仓 Node/Vite+、中文、共享配置及文档检查。clientScramRequired、serverSignatureVerified、nativeConnectionVerified、planningConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed、baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、startupAdmitted、productionAdmitted 均为 false。未使用真实口令、执行 Docker、数据库、Prisma、DDL/DML 或授权。继续原 Draft PR #308，Assignee adui-dev，不合并；实际固定包装配与合成协议端仍是既定下一项，缺证据不推进真实连接。

### 11.8.55 原生认证前受控传输编排候选

新增独立 gateway-trust-db-native-auth-transport.mjs，复用未修改的 §11.8.53 字节门禁；仅由同进程受信合成 read/deliver/close 端口及连接 Promise 驱动，不提供 Socket、地址、SDK 构造、真实口令、环境解析或 SQL 入口。固定协议 3.0 StartupMessage 只允许合成 user/database/application_name=adui_scram_probe、client_encoding=UTF8 的精确字节序列；完整前不投递，拒绝缺失、重复、附加、漂移、SSLRequest、CancelRequest、截断和尾随。固定参数顺序、名称及非 TLS 协议是本批离线候选选择，不假定实际 SDK 必然生成一致字节。

一次性消费端口及连接 Promise，保存原端口方法并检测漂移。首先登记连接拒绝观察，正常路径不等待整个连接成功才投递 ReadyForQuery。原门禁先审核输入整批，随后逐帧串行异步交付；每帧后给已登记的 Promise 拒绝处理执行机会，再复核永久取消、端口身份及单调截止。合成 SASL final 触发异步拒绝时同批 AuthenticationOk、参数、BackendKeyData、ReadyForQuery 均不再投递；非法尾部整批不交付，提前成功同样拒绝。完成只在合法空闲 ReadyForQuery 已开始交付、传输响应正常、原门禁完成、连接 Promise 成功且截止未到时进入本地清理，不读取后续 SQL。合成端点必须满足契约；此微任务屏障及异步交付不证明实际 pg parser/Socket 调度、背压或密码学核验，不能把同包形状正确当作真实认证成功。

默认运行预算 15 秒、独立关闭预算 3 秒，只允许收紧。主动 AbortController 取消挂起等待，单调时钟复核迟到定时器，失败先永久失效再调用原关闭一次；迟到读取或交付结果不再进入循环，关闭拒绝或超时不交付成功证据，不输出原始错误。仅受信合成端口支持该取消约定，不能强制抢占同步阻塞、撤回已交付字节或强行终止不合作的端口；关闭 Promise 只代表合成关闭响应，socketClosed=false。保留原门禁全部真实签名、认证、连接、回收、规划、基准、ACL、启动、数据库写入和生产准入 false。

协作 Linux Node 22.16.0 实际新增专项 15/15，零失败、取消、跳过、todo；两份 node --check 与 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查通过。本地恢复并核验原门禁 Git Blob cb8750b4c8bfa19f60e978f8d14943f2f8820567；核心、测试新 Blob 73aa4d3d23b8fe691a3bcf1d5a0e6cacaa571d30、d0be05cdfd4e782f4c42b0a3640b94ccf16bd0ec 与实测文件一致。新增测试纳入 boundary 精确命令及共享配置断言，JSON 静态对照通过，ready 不变，集中预计 374 项（359+15）。未运行全量 boundary、Vite+、正式 config:check、messages:check、docs:check 或 Windows 质量链。编码前重新取得错误复盘完整 2409 行，逐段查看前 663 行、全文程序化核对其余条目并回读本次相关规则全文，未逐段展开其余历史日志，不能声明正式全文通读门禁已全部满足。

固定 npm 原件仍未取得，直连 GitHub 与 registry DNS 不通；未安装替代 SDK。不改依赖、锁、镜像入口、HBA、监听地址或 main，不执行真实 Socket、Docker、数据库、Prisma、DDL/DML 或授权。下一步仍需固定发布包 SRI、实际公开入口与受控 stream 接线、合成端密码证明/错误密码/错误签名及粘包实测和实际关闭证据，再进入同连接原生规划及目录/ACL；全部真实操作保持拒绝。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 11.8.56 固定上游密码学源码与独立合成验证

复核原 Draft PR HEAD f9ff90319c6079cfbfe1431586f8bd1b7b292c56 及锁 Blob c84d33e449f228fee0e2818966603a8713d78efb。固定上游 pg@8.23.1 的 Client Blob 2b13c1de74ce2742e521eb2ef71803b1da579439、Connection Blob 85f3113a19a2f2e017630e58211c07ff04ad01ef、ConnectionParameters Blob 37987fd688a49d10327aef1ab21fa7dea43b8389 和同标签 serializer.ts Blob bbd59623e24f76bc794a224792a280f94d999aed 静态复核：getStartupConf 先 user/database，再可选 application_name、replication、statement_timeout、lock_timeout、idle_in_transaction_session_timeout、options；序列化器按键顺序写入后追加 client_encoding=UTF8。此与 §11.8.55 固定合成字节的预期顺序相容，但须隔离环境及实际公开构造器验证；不可只靠空值覆盖环境回退，不在实际 SDK 注册监听前同步发出 connect 事件。该源码审查不证明发布包编译产物或 stream 已接线。

协作 Linux Node 22.16.0 从固定上游恢复三份完整密码学源码，经 git hash-object 核对 sasl.js ea63b24130b6c04aac83bc8787a3dde46cf85683、utils.js 65aa4a182d322b1f8b00a313d10970306694d4dd、cert-signatures.js 5f8650624c077edd3ec6b7bd2b3ddc40bbd07c06 全部一致，三份 node --check 通过。第一次恢复 sasl.js 的 RFC 注释数字误抄导致 Blob 不一致，在执行前拒绝并按原文恢复、重新验证，未修改上游语义。以清空环境的独立 Node 进程实际执行原模块 WebCrypto 随机数、PBKDF2、HMAC、SHA-256，与独立 Node 同步密码学 API 构造合成对端；从发送的证明恢复 ClientKey 并比较 StoredKey，以独立 ServerKey 生成服务端签名，不使用客户端缓存签名作为期望值。实际临时探针 7/7、137.053542ms、零失败/跳过/取消/todo：正确合成口令和签名、错误口令的 StoredKey 与签名不匹配、同长度篡改签名、服务端错误、错误及未扩展 nonce、超迭代上限和非支持机制。仅固定源码模块与合成密码学对端，不是完整 Client、parser、实际包加载、受控 stream、密码学报文粘包或 Socket 回收。临时探针未接入仓库。

实际 npm registry DNS 仍失败、npm cache ls pg 无输出，固定 tarball 亦未通过其他可用下载途径取得；PR 分支未发现 .github/workflows 目录，未启动远端 CI。下一步先取得锁定 pg@8.23.1 的完整 14 个普通及可选依赖归档闭包（含 pg-protocol@1.16.1 与 pg-cloudflare@1.4.1，不启用可选 peer pg-native），逐原件按现有锁 SHA-512 SRI 复核后才装配独立合成 Client。不得用浮动版本、重打包源码或缓存名称替代原件；Provider/Toolchain 固定 RC25 及其实际控制接口后续仍需独立证据。材料获取只下载公开归档，不执行安装脚本、连接数据库或改工作区依赖。

本轮未逐段重读错误复盘全文，故不修改仓库代码、测试、配置或锁，仅补录独立取证。boundary 预计 374 项不变，未重跑正式 boundary/Vite+/中文/文档/Windows 质量链。真实认证、签名、连接、后端回收、规划、目录/ACL、启动、数据库写入和生产等所有正式准入仍保持 false，不启动 Docker、Prisma、数据库或执行 DDL/DML/授权。不改 main，不合并 PR #308。

### 11.8.57 固定 pg 发布原件与真实 SDK 回环合成协议端验证

维护者提供独立 14 个 npm 原始 tgz ZIP，实际 ZIP SHA-256 fba5dd5132cc3386882f7c87b94280f08d146554ef8dfd4774a73b5ec60fe5d3。重新核对当前 PR 基线 337a86444db5b104a9c6bc01420ed06fd9383a4c 的锁文件 Blob c84d33e449f228fee0e2818966603a8713d78efb，逐个比较归档实际 SHA-512 与锁定 SRI，14/14 一致；严格名册、唯一普通文件/目录、路径边界及大小审核后，在全新临时目录展开 138 项归档成员，核对 manifest 名称和版本。不运行安装脚本、不改仓库依赖或锁。实际解析 14 个依赖关系（含普通、可选及 pg-pool peer），全部指向同一独立临时目录的预期固定版本；ESM 与 CJS 的 pg Client 构造器一致，pg-native 不存在，加载的外部非内建模块均在该目录内。此为独立合成实验的扁平依赖闭包，不代替生产 pnpm 槽位、固定工具镜像文件或完整 Provider/Toolchain 原件审核。§11.8.56 的 pg 原件获取阻塞在此范围解除。

协作 Linux Node 22.16.0，清空实验子进程环境（仅 PATH），加载实际发布版 pg@8.23.1、pg-protocol@1.16.1 及其固定依赖，不使用源码替身或自制客户端密码算法。原仓库两份门禁按 Git Blob cb8750b4c8bfa19f60e978f8d14943f2f8820567、73aa4d3d23b8fe691a3bcf1d5a0e6cacaa571d30 精确恢复且 node --check 通过，未修改。临时独立探针通过 pg 公共 Client 构造 stream 注入和 connect Promise、connect/error/end 事件，使用合成身份和口令、非 TLS、禁用 channel binding、独立回环动态端口 TCP 对端；启动消息实际字节严格匹配固定 user/database/application_name/client_encoding 顺序。对端以独立 Node Crypto PBKDF2/HMAC/SHA-256 和恒时 StoredKey 比较验证客户端证明，再生成独立 ServerKey 签名。所有 SQL 均未发送，成功收尾时 SDK 的唯一 Terminate 在本地消费，不发送到合成对端。

首轮 13/13，补充实际异步口令回调迟到用例后的最终 14/14（696.417574ms），另一全新目录重新审核并展开 14 个原件、执行解析检查及同一探针，14/14（767.800898ms），零失败、取消、跳过、todo。临时探针 Git Blob 7b750d5f74bee4870b31a6e5403a8254b7338e48，SHA-256 f800ea7b106cf3c6bbe1cc95b8b8a62b8bb98c8cbfc99466ba2af03c23b84e3a；首次最终日志 SHA-256 e605b0ae0e97b292fbe9becce3d593f6c609f03e9e3d473dfb46c8924b56409a。记录真实连接事件、双方 TCP Socket/注入 stream close、Client end、监听关闭和原端口重新绑定，14 个场景均核对全部关闭证据。

正常合成口令粘包及确定性逐字节桥接分片均完成；实际错误口令的证明不匹配且连接拒绝；实际错误服务端签名与 AuthenticationOk、参数、BackendKeyData、ReadyForQuery 在同一 TCP 数据块到达，受控路径仅投递 SASL final，连接 Promise 拒绝，connect 事件为 0、Client error 事件为 0；独立不受控合成对照实际复现 Promise 拒绝但 connect 事件为 1 的 §11.8.54 风险。明文、MD5、直接成功、混合 SASL 与 PLUS-only 五类拒绝均只发送 StartupMessage，无任何后续口令或证明帧；截断 EOF、沉默超时、合法最终帧粘包带非法尾随均拒绝。实际异步口令回调在 100ms 认证预算之后完成（固定延迟 300ms），只见已审核 StartupMessage 和服务端机制帧，不产生迟到客户端认证帧。逐字节用例是在真实 TCP 数据抵达后桥接层确定性分割，不宣称操作系统实际逐字节 TCP 分段。

独立探针只连接自行创建的 127.0.0.1 合成端点，不启动 PostgreSQL、Docker 或 Prisma；不接入正式工具入口，不提供通用连接地址、真实凭据、业务 SQL 或规划权限。原控制器仍报告 socketClosed=false 及全部真实认证、签名、连接、后端回收、规划、基准、ACL、启动、写入与生产准入 false，实际回环关闭由探针独立验证，不将局部证据写成生产准入。已另行交付包含原始门禁副本、临时探针、归档验证、解析检查与实测日志的可复现 ZIP，不含第三方归档、node_modules 或凭据。实验不是已接线的正式 SDK 适配器；真实背压/任意调度、受控生产生命周期、Provider/Toolchain RC25 发布原件及实际公开控制入口、同连接规划与真实数据库后端回收仍缺证据。

本轮重新取得 AI_MISTAKES 全文并核对固定 Blob，未完成逐段通读，未修改正式代码、测试、配置、依赖或锁；仅提交本节及对应验收、上下文和路线记录。boundary 预计仍为 374 项，新增 14 项为独立实际探针，未计入正式入口；未执行全量 boundary、Vite+、中文、文档、Windows 质量链。下一步沿原路线把已实测的固定 SDK 受控接线固化为仓库独立合成专项，并补齐 RC25 公开控制接口及同连接规划前置条件，不改变任何真实操作授权，不合并 PR #308。

### 11.8.58 固定 pg 真实 SDK 独立回归固化

复用第 11.8.57 节已实际验证的十四份 npm 原始归档及独立合成对端，将临时实验整理为 scripts/gateway-trust-db-native-sdk-material.mjs 与 scripts/gateway-trust-db-native-sdk.cases.mjs。原 SCRAM 字节门禁与认证传输控制器保持原 Git Blob cb8750b4c8bfa19f60e978f8d14943f2f8820567、73aa4d3d23b8fe691a3bcf1d5a0e6cacaa571d30，不更改正式控制器接口或准入状态。独立展开的十四包名册按规范相对路径排序，目录和普通文件的 SHA-256 组成完整清单（168 项、普通文件合计 469685 字节、清单 SHA-256 7f876333be574dfd50cd73303ce2bf55e7132bd6319ee32c8adc07c624a1b299）。先审核该清单、全部十四包 manifest 身份、十四条解析关系、固定 pg 及 parser 入口、无 pg-native、加载后的 CommonJS 模块路径，再使用真实公共 Client。拒绝额外条目、链接、文件长度/内容漂移及非白名单环境变量。本次名册来自固定锁 c84d33e449f228fee0e2818966603a8713d78efb 的原始归档复核，不是任意工作区 node_modules 的信任依据；不证明文件权限、对抗并发替换、实际 pnpm 安装槽位、OCI 内容或第三方许可安全。

独立专项在仅属于本次实验的动态 127.0.0.1 端口启动合成对端，固定合成身份、口令、非 TLS、无通道绑定、无额外保活；真实 pg@8.23.1/pg-protocol@1.16.1 通过注入 Duplex 与原门禁连接。独立对端以 Node Crypto 验证密码证明和生成服务端签名。最终认证批次在真实 TCP 到达后按对端已发送长度收齐，才向门禁确定性交付整个批次或逐字节分片，不将测试结果解释为操作系统必然在同一 TCP 数据块中交付。连接 Promise 拒绝和 connect/error/end 事件分别断言；未受控错误签名对照仅属于固定合成测试，实际复现 connect 事件 1，受控为 0。所有降级、错误口令、截断、沉默、非法尾随和迟到密码回调保留拒绝；逐场景独立确认双方 Socket、注入 stream、Client end、监听关闭、端口重新绑定及无 SQL，Terminate 仅在本地消费。先登记失败回收钩子再监听，失败时仍销毁本次专有资源。原报告的真实数据库、写入、生产等准入保持 false；独立实验关闭不改变生产 socketClosed 标志。

协作 Linux Node 22.16.0 首版十五项实际通过，局部 TypeScript 5.8.3 strict checkJs 发现 Socket data 参数仍可能为 string（E-274），通过实际 Buffer.isBuffer 检查收窄，不断言转换。完善材料环境负向和回收，最终两份源码语法及局部严格类型检查通过，原生 Node 16/16（827.032996ms），第二个全新目录重新验证原始十四包 SHA-512 SRI、展开并使用相同四份源码复跑 16/16（919.298771ms），零失败、取消、跳过、todo。最终 material Blob 723eb5b7f253555b8d5a9f84d428a76606df5d67、cases Blob 94276bcf516106cf80fd538a5f3160a2ce55fd92，独立复跑日志 SHA-256 6c8b3fd6976b9b326367b72549bac2909c0ff617d2ff67d5c53b831591939638。新增两项材料回归分别覆盖同长度文件篡改/额外文件及子进程继承 PGHOST 拒绝；十四个认证场景全部使用真实 SDK 与 TCP。

复现：使用第 11.8.57 节已交付的独立证据包及维护者原始十四包 ZIP，在全新临时目录按其说明使用 verify_material.py 校验 SRI 和展开 node_modules；将本节两份新源码与原两份门禁源码从同一仓库提交复制到该独立目录。Linux 从该目录使用 env -i PATH=/usr/bin:/bin 加绝对路径的 Node 执行 node --test gateway-trust-db-native-sdk.cases.mjs（Node 可执行文件须取实际固定实验版本）。不在仓库根或 scripts 内安装依赖，不提交原件、node_modules 或凭据；仅允许 PATH、SYSTEMROOT、WINDIR、Node 测试运行器内部 NODE_TEST_CONTEXT 环境键。独立真实 SDK 专项需要外部已核验材料，故不加入 ready、boundary 或默认生产依赖，package.json、共享配置和锁文件原值不变，boundary 预计仍 374 项，16 项另计。未运行全仓 Vite+、正式中文/文档检查、Windows 全量或 Docker。

本轮编码前实际逐段重读 AI_MISTAKES.md 全 2409 行（原 Blob 628485bce50bdec9b9e51d54a82962784395d71a），核对 E-038/E-103/E-171/E-186/E-214/E-246/E-272/E-273 等相关边界，新增 E-274。PR #308 保持 Draft 与原 Assignee adui-dev，不合并，不修改 main。固定 pg 合成回归源码固化完成；重新核对固定锁的 RC25 Provider/Toolchain 两个完整快照及其 peer 与依赖边，pg 十四包并不覆盖 @prisma/orm-postgres@8.0.0-rc.25、@prisma/orm-toolchain@8.0.0-rc.25、family/target/framework 与相应依赖，尚未加载实际 RC25 包或执行公开控制接口。下一步沿原路线核验固定 RC25 发布原件及精确解析槽位，完成独立公开控制接口装配，再进入同连接规划和真实目录/ACL 前置审核。无真实 PostgreSQL、Prisma 数据库操作、Docker、真实凭据或 SQL，不扩大任何操作授权。

### 11.8.59 固定 RC25 独立控制接口依赖闭包与材料计划

固定基线 a40a13b5176f306991a78f85e9fcbede78821ae3 已包含 §11.8.58 的独立 pg 专项，原 16/16 与复跑为历史实测，本轮未重复执行。以实际 pnpm-lock.yaml Blob c84d33e449f228fee0e2818966603a8713d78efb 和原锁图解析器 Blob d03fa30cbf19cf77cca9617dac0e533583bcf532 在协作 V8 执行现有纯解析函数，保留原 Linux x64 glibc 平台规则；从 apps/server 固定 @prisma/orm-postgres@8.0.0-rc.25 完整快照（含实际 Toolchain RC25 及 peer 上下文）独立遍历兼容边，得到 133 个完整快照、133 个不同包坐标、205 条兼容边、90 个必需路径可达快照、43 个仅可选路径可达快照，排除 54 个平台不兼容快照/边。本子图不含锁补丁；之前已收到的 14 个 pg 原件全部属于该子图，仅补齐剩余 119 个归档，不重复下载。此为原生控制接口独立合成实验的 Provider 依赖闭包，不是三工具整体 240 快照图或正式工具镜像安装名册，不证明实际加载、授权或生产完整性。

实际子图存在九组同名多版本坐标：@types/node、pg-connection-string、package-manager-detector、undici-types、confbox、vscode-languageserver-protocol、source-map-js、vscode-jsonrpc、vscode-languageserver-types。后续不得使用单层平铺装配，须按具体锁快照及每条依赖边绑定解析槽位并验证所有实际加载路径。根 package.json engines.node 与固定工具 Dockerfile 均为 24.18.0，当前 Linux Node 22.16.0 不满足子图中 @voidzero-dev/vite-plus-core@8.3.8001 的 Node 22.18.0 及对应版本范围条件；不得将现有 pg 的 Node 22.16.0 局部验证推广为完整 RC25 运行证据。Node 24.18.0 Linux x64 独立发行归档及签名校验材料尚缺；独立运行时也不等同于固定 Docker 镜像身份。

另行交付一次性 PowerShell 7 材料收集脚本 ADui-SCADA-PR308-RC25-material.ps1（SHA-256 747e7aac756f5b0477cdbb859e5ac123f8cfacd6cdc16e0e6e3b870f4c97996c），仅在已匹配固定锁的仓库根目录启动，读取锁及固定 119 包清单、从官方 registry 下载原始 tgz、按固定 SRI 验证每包和 ZIP 内原件，输出独立临时目录分卷 ZIP；另尝试官方 Node 发行归档和校验清单/签名材料，仅对照 SHA-256，不执行且仍须独立验证发行签名。脚本固定归档清单按 LF 排序文本 SHA-256 ea05f5cd3f2db45c39bfa736c85d0aae15ffdc1a889b79edb57dbf460f392462，和实际锁图输出的 119 项、2633 字节及 FNV-1a-64 ebbe77b9f4363f63 一致；本地静态校验名称、文件名去重通过，V8 执行同等锁行 SRI 提取规则逐项匹配 119/119。当前协作环境再次实际请求 registry.npmjs.org 与 nodejs.org 均 DNS 失败，未取得新归档或运行时；无 PowerShell 环境，未实跑下载脚本，不宣称下载、ZIP 或 Node 签名已经验收。无需真实凭据、安装脚本、工作区依赖、Docker、数据库或 SQL。

本轮仅新增材料计划及证据文档，未修改仓库代码、正式测试、依赖、配置、锁、镜像入口或 main；未完成本轮编码前错误复盘全文重读，不提前编写正式装配代码。独立 pg 专项历史 16 项、boundary 预计 374 项不变，本轮未运行全量质量链。下一步仅在取得固定原件及合格独立 Node 运行时后按精确解析槽位装配 RC25，核对公开入口与受控同连接生命周期，再推进规划及目录/ACL；所有真实数据库、写入、生产及独立操作授权保持拒绝。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 11.8.60 固定 RC25 原件及独立 Node 发行身份实际核验

维护者在 §11.8.59 后实际提交两个材料 ZIP。对 ADui-PR308-RC25-npm-01-of-01.zip（SHA-256 cb4a6251772942a051a38a529f1a166bbcf99af9604cb606cc0bc7ca6fde3c5f）仅读取原始字节和各 tgz 中唯一顶层包元数据，不执行依赖安装脚本或包代码。119 个归档的文件名、包名、版本均对应且坐标无重复。协作 Linux Python 逐个计算原始 tgz 的 SHA-512 SRI；以固定锁 Blob c84d33e449f228fee0e2818966603a8713d78efb、现有解析器 Blob d03fa30cbf19cf77cca9617dac0e533583bcf532 在 V8 重新推导 Provider 133 快照及 pg 14 快照差集，独立产生 119 项预期 SRI 名册。两端按包名@版本、单空格、SRI、LF 进行字典序排序的 14057 字节名册 SHA-256 均为 10355616e9f3acd2f649ef4401565adbe0b3920a9d47510695e10ab32cfd6991（FNV-1a-64 d99380a8c29f10c8）；V8 SHA-256 先以 abc 已知向量自检。119/119 原件与锁一致，不证明包内全部成员安全、依赖装配、已加载路径或镜像准入。

ADui-PR308-Node-v24.18.0-linux-x64-material.zip（SHA-256 71fe06b6919206da56a47e6f89e95b469ad89dca53665909884e29616cdb0392）含发行 tar.xz、SHASUMS256.txt、SHASUMS256.txt.asc。实际从 Node.js 官方 [release-keys](https://github.com/nodejs/release-keys) 的 gpg-only-active-keys/pubring.kbx（Git Blob bae91a9ce595d5775a2e2a998af04dee044c865d）取得发布者公钥，独立 GPG home 导入，和官方发布者列表完整指纹 C82FA3AE1CBEDC6BE46B9360C43CEC45C17AB93C 比对。GPG 实际返回 GOODSIG 与同一完整指纹 VALIDSIG（签名时刻 2026-06-23 23:07:58 UTC）；本地信任库未设置 ownertrust，信任来自官方指纹及独立发布公钥，而非用户 ZIP 自报。签名保护的清单与随包明文逐字节一致，发行归档 SHA-256 55aa7153f9d88f28d765fcdad5ae6945b5c0f98a36881703817e4c450fa76742 匹配签名清单。仅从已验证归档取普通文件 bin/node（123655872 字节，SHA-256 41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c），独立目录下使用 env -i PATH=/usr/bin:/bin 执行固定版本查询，实际返回 v24.18.0、linux、x64、glibc 2.41。此证据解除独立 Node 发行材料阻塞，不代替固定容器基础镜像及工具镜像审核。

实际核对通过 SRI 的 @prisma/orm-postgres RC25 原件 package.json exports 与 dist/control.mjs：公开 createPostgresControlClient 仅接受默认连接字符串、extensions，内部以固定 controlComponents 调用 @prisma/orm-toolchain/cli/control-api 的 createControlClient；默认组件含原 postgres Driver descriptor。@prisma/orm-target-postgres 的公开 driver/control 导出 PostgresControlDriver；实际构造器保存传入 client，query 委托该 client，close 调用 client.end 并吞掉其拒绝。默认 descriptor.create 会自行构造 pg client 并 connect，不经过本项目已审查的强制 SCRAM 传输门禁，不能直接当作可信控制连接。Toolchain 原件 dist/cli__control-api.mjs 公开 createControlClient，其实际实现初始化 family/target/adapter/driver 栈，connect 调用栈 driver.create，拒绝已连接时再次连接；dbInit、dbUpdate、dbVerify、introspect 取同一内部 driver，dbVerify strict 分支和 skipSchema、skipMarker 选项均须明确约束。尚未执行这些入口。后续候选用公开 family/control、target/control、adapter/control 和 driver/control 装配受控 descriptor，返回已通过同连接 SCRAM 门禁的实际 client 所构成的 PostgresControlDriver；须实测公开组件兼容性、单次消费、禁止额外连接、默认自动连接与写入路径、同一后端身份和独立回收，不把 close 成功等同于远端后端已回收。不得为本候选修改上游包、锁或扩大业务权限。

原 14 包已在 §11.8.57、§11.8.58 实测，不重复要求下载；本会话能定位维护者历史 ZIP adui-pg-material-5ca5690639394355be69f50308a2e97a.zip 和历史证据包，但原始字节复制入口实际拒绝，当前沙箱只有新 119 包。直接 Git clone 的 DNS 亦失败；使用 GitHub 连接器读写原 Draft 分支。故本次不伪造缺失 pg 包、不以其他版本或未核验缓存代替、不提前装配或导入 Provider/Toolchain。错误复盘全文已取得（Blob 39b37bc665e6162f09cd820ce97ece16f4596da0，2415 行含末尾空行），未完成逐段通读，按 AGENTS 不新增正式执行代码。仅提交本次实际材料、运行时及公开接口源码证据；boundary 预计 374 项、独立 pg 历史 16 项不变，未运行完整质量链、真实 Docker/数据库、SQL 或权限操作。待恢复原 14 包原始字节后完整 133 槽位验证及公开入口真实合成测试，原路线、独立操作授权及全部真实准入保持拒绝。

### 11.8.61 固定 RC25 完整依赖装配与真实公开控制接口合成实证

维护者再次上传原十四包 ZIP（SHA-256 fba5dd5132cc3386882f7c87b94280f08d146554ef8dfd4774a73b5ec60fe5d3），与前批 119 包共同解除原件阻塞。实际由固定锁 Blob c84d33e449f228fee0e2818966603a8713d78efb、原锁图解析器 Blob d03fa30cbf19cf77cca9617dac0e533583bcf532 独立派生 133 个坐标/205 条兼容边。V8 预期与 Linux Python 实际原件 SRI 规范名册（坐标、空格、SRI、LF）15646 字节，SHA-256 489a523c53d91e368cfce28ca54d2aa851754a2331e07ebdd605652e9e88ea1a 一致；按坐标排序并将边投影到对应索引（保留 vite 别名）的紧凑 JSON 4175 字节，两端 SHA-256 16bfffb4d7438bf25bf211e18183a21b3092e0cff38212bd994e9b2a7258697b 一致，V8 摘要先经 abc 已知向量自检。原件身份、唯一文件名、顶层普通 package.json、成员普通文件或目录、路径与重复成员检查后，独立展开 5690 文件、150830573 字节，文件名册 SHA-256 b16df91c5d06f86ea00ca545990f66aae6693b67bbdcd1ea5e503be3b2d277a9。每坐标独立槽位、205 条依赖链接精确 realpath 比对、各槽位直属名册数量复核；实验入口为独立兄弟目录，非共享祖先，不平铺，不运行安装生命周期，不修改任何发布包代码。仍非正式 pnpm 安装槽位、完整镜像供应链、许可证或漏洞准入证据。

以 §11.8.60 已独立签名核验的固定 Node 二进制（SHA-256 41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c）运行，实际 Linux v24.18.0、x64、glibc 2.41。独立临时目录由 root 装配，探针以非 root oai、env -i PATH=/usr/bin:/bin、Node permission 仅允许读该实验目录及宿主 30 秒上限运行；无真实连接字符串或真实凭据。操作系统网络 namespace 创建在此环境受限，不能宣告 OS 级无网络证明。真实 SDK 的公开 Provider control、family/control、target/control、adapter/control、driver/control、Toolchain cli/control-api、pg 均实际导入；Node registerHooks 记录 482 个不同文件模块解析 URL、49 对实际跨槽位有向关系，所有成功解析文件在登记槽位内，跨槽位目标均有预期边（并非 205 条全部动态触发）。没有外部模块解析成功，不证明全部任意运行路径。

真实 createControlClient 使用公开组件和一次性合成 descriptor，真实 PostgresControlDriver 委托合成 EventEmitter Client。无默认连接时未显式 connect 的 readMarker 拒绝且零 create；显式连接一次后重复连接拒绝，readMarker、readAllMarkers、readLedger 实际生成三条 information_schema.tables 参数化查询，分别得到 null、空 Map、空数组，合成端仅捕获查询，不执行 SQL。显式 close 两次仅调用一次 end；关闭后读取拒绝；已消费 descriptor 拒绝再连接。上游 Framework 实际自动注入 {sessionSettings:{DateStyle:"ISO"}}，首次探针误判 options 应为 undefined；更正为精确值校验后通过。实际并发 connect 在第一次 create 尚未完成时两次进入 descriptor，合成同步一次性消费仅接受一次；真实 PostgresControlDriver.close 对 end 拒绝仍正常返回，对照成立。未来不暴露原始控制客户端或任意连接选项；不得忽略目标要求的会话设置，须独立核对实际会话及回收。

真实 introspect 对合成调用者事务内/外分别执行实际原生自省路径。事务内捕获 19 条调用（含事务 set_config 探针及读回，临时输出配置与恢复两次，无 BEGIN/ROLLBACK）；事务外 20 条（含探针、一次配置、BEGIN 与 ROLLBACK 各一次）。真实原件的固定输出设置为 UTC、ISO, MDY、postgres、hex、C；事务内恢复合成调用者原始值。所有查询仅由本地对象接收，未连接 PostgreSQL，不能据此证明 PG19 SQL 语义、会话 GUC、事务只读状态、实际后端、规划或严格校验。后续须以已有独占事务约束拒绝原生私自开启/回滚事务，限定必要的精确会话设置及参数、恢复失败拒绝并回收；不能用简单 SELECT 前缀代替语义白名单。dbInit/dbUpdate 预览、dbVerify strict 未执行。

现有 gateway-trust-db-native-auth-transport.mjs（Blob 73aa4d3d23b8fe691a3bcf1d5a0e6cacaa571d30）在认证候选成功后仍先失效、执行独立 close，并明确不提供认证后 SQL；不能将其历史 pg 认证结果用作仍可访问的 Client 租约。下一步保持原认证负向专项不变，独立设计受控认证至规划的一次性同连接交接，绑定具体 SDK Client、传输、后端身份、同一事务代次、截止与关闭证据，再执行真实合成规划和后续基准/ACL。不能由合成对象自报认证或回收证明。

全新目录再次从两个原始 ZIP 校验 SHA-256 名册并完整展开装配，实际复跑日志逐字节一致；assembly.log SHA-256 c7595be5605175241250087e93bceee05905d47833f5675505b447a2412a7a77，probe.log SHA-256 7e276cefe29e778f3a8e464097af48668d1fb3d14ae1a251babdcc1bee2e4fe7。独立证据包 ADui-SCADA-PR308-RC25-assembly-evidence.zip（SHA-256 7c19a2ff31ca245d4e4b6c77225fcb430f53d0dae0c93a64c3fc2acca4be0438）含图、临时装配与探针源、日志及复现条件，不含第三方原件、Node 二进制或秘密。此次是独立真实 SDK 合成实验，不计入原 374 项 boundary 或独立 pg 历史 16 项，不称正式 Node 测试套件。错误复盘全文已获取、部分逐段阅读及相关条目核对，未完成全文通读，按 AGENTS 仅提交实证与复盘文档，不新增正式执行代码。保留原阶段、全部真实拒绝状态及独立操作授权；未执行真实 Docker、数据库、SQL、权限或生产操作，PR #308 Draft、Assignee adui-dev，不合并。

### 11.8.62 固定合成认证至同连接只读事务一次性交接

按既定顺序从原认证传输门禁推进，不将历史关闭后的报告转换为活连接。新增 runGatewayTrustNativeAuthHandoff，原 runGatewayTrustNativeAuthTransport 仍仅执行认证；两个入口共享同一个端口、连接 Promise 独占登记及同一内部运行控制。仅本地受信合成端口可提供固定步骤回调，不能传入 SQL 字符串、数据库目标、连接工厂、真实凭据或返回活 Client。认证完整帧及连接 Promise 均成功后，在原控制器、单调截止及取消信号下继续固定合成三步 BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY、SELECT 1 AS probe、ROLLBACK。

每步预先约束客户端 Q 与独立服务端命令/事务状态：BEGIN/T、SELECT 单个 int4 列及文本行值 1/SELECT 1/T、ROLLBACK/I。允许确定性分片，但同批完整审核后才逐帧交付，不接受额外尾帧、错误方向、未知 SQL、错误值或状态；每步等待实际回调 Promise 且仅在最终 ReadyForQuery 已交付、返回精确 command/rows 后才能继续。签名错误、提前或异常结果、身份漂移、预算耗尽、未知在途状态均拒绝；不盲目追加 ROLLBACK、不重试，先永久失效，再使用原独立清理预算且关闭响应未确认时不交付报告。成功仅增加 syntheticReadOnlyHandoffMatched 和 11 条交接帧计数，原认证-only 返回形状不变；所有真实准入、socketClosed、数据库认证、后端回收、nativeConnectionVerified、planningConnectionVerified 等保持 false。

独立回环专项实际复用 pg@8.23.1、pg-protocol@1.16.1 及十四份固定包展开树的既有 SHA-256 清单校验；使用固定签名已核验的 Linux Node v24.18.0，隔离环境中真实 TCP 合成对端独立检查客户端证明和三个精确 Query 字节，同一 Client 只连接一次。新增正常批次、确定性逐字节分片、错误签名零查询、错误行值不交付 SDK 且不擅自回滚四项。既有回环关闭、双方 Socket/监听回收及端口重新绑定断言全部保留。Node 24 测试运行器自动注入 NODE_TEST_WORKER_ID，旧精确白名单首次拒绝；仅添加这一内部变量，PGHOST 等数据库环境仍拒绝，见 E-277。

原传输专项 15 项增加 9 项为 24/24；独立真实 pg 专项 16 项增加 4 项为 20/20；最终同命令实际复跑 44/44、零失败/取消/跳过/todo，退出 0。固定 TypeScript 6.0.3 strict checkJs 与 node --check 对四份变更 MJS 和未变的 SCRAM 门禁实际通过。编码前已逐段阅读本轮 AI_MISTAKES 全文（基线 Blob eb38b673d7c7f7ce61fc1f5f0444fb539c757aab）。保持原 package.json/锁、ready/boundary 入口不变；boundary 预计 383 项，独立 pg 20 项不计入其中。正式全仓 Vite+、文档检查、Windows、Docker、实际 PostgreSQL/SQL、同一真实后端身份及原生规划未验收。合成成功不等于真实只读事务、PG19 回滚或后端回收；下一步仍需固定 RC25 descriptor 与同一受控 Client 的一次性绑定、精确 DateStyle/GUC 及事务内原生规划与严格验证，保持实际操作授权和全部真实拒绝状态。不合并 PR #308。

### 11.8.63 固定 RC25 公开驱动在同一已认证合成连接上的一次性读取接线

延续 §11.8.62 固定三步合成事务门禁，仅把 read 步骤接入实际 RC25 公开 family、target、adapter、driver 与 Toolchain createControlClient。新增 gateway-trust-db-native-control-handoff.mjs，以唯一固定合成 token 及精确 {sessionSettings:{DateStyle:"ISO"}} 接收 descriptor.create，一次性消费同一外部 pg Client（WeakSet），保留取消信号与外部截止，不允许默认 Driver 自行建立连接。公开 PostgresControlDriver 使用独立逻辑端口，只允许一次精确 SELECT 1 AS probe 查询对象（text/types），保留上游类型解析器绑定；底层真实 pg 返回 command 与 rows 时独立核对 SELECT 和 [{probe:1}]，再核对上游仅返回的 rows。无任意 SQL、参数、数据库目标、连接工厂或活连接输出，不改变原协议门禁，不能用端口自报证明真实身份。

逻辑 end 只收回本次驱动，不调用底层 Client.end；控制器 close 返回不被当作实际连接关闭，独立核对逻辑收回次数并由原外部传输门禁继续固定 ROLLBACK、失效及物理回收。重复创建/读取/关闭、未知会话设置、SQL/参数或结果漂移、取消及关闭失败拒绝成功。该模块只用于受信合成回归的固定 read 步骤，尚未接入生产入口，也未执行任意原生规划、introspect 或实际 PostgreSQL GUC 检查。DateStyle 的固定创建选项被核对，不证明真实会话已设置。

新增独立材料审查与真实 SDK 回归脚本。沿 §11.8.61 已核对 SRI 的材料树验证固定 graph.json 实际字节 SHA-256 c90b3bb79a1884fdf70c30f6cfc1e13c92e11cd1ad87306c9c7b62c53733aaa5（区别于前批紧凑投影摘要）、133 槽位、205 依赖链接目标、5690 普通文件、150830573 字节、完整文件名册 SHA-256 b16df91c5d06f86ea00ca545990f66aae6693b67bbdcd1ea5e503be3b2d277a9；核对固定根导入链接、真实 Node 二进制及隔离环境，使用 registerHooks 审核实际公开模块解析槽位与依赖边。通过固定公开入口动态加载并检查实际导出形状，只有被审核 descriptor 的 create 替换为受控回调；不执行安装脚本、不改上游包、不增加项目依赖。材料测试在独立副本中实际拒绝锁图单字节变化、错误链接目标和等长文件篡改，再恢复复验。此为受信私有材料目录的内容及解析证据，不宣称对抗并发文件篡改或操作系统级网络隔离。独立 pg 专项的十四包与 Provider 槽位中同版本 pg 可分别加载，不将两份 SDK 模块视为同一实例；实际每个正向场景的 Client、回环连接和三条 Query 帧为同一条。

实际基线复跑 44/44；最终固定 Node v24.18.0、Linux x64、非 root、env -i PATH=/usr/bin:/bin 联合 61/61，新增逻辑端口 12、真实 RC25/pg 合成接线 4、完整材料反例 1。真实正常/逐字节分片场景一次 connect、客户端证明匹配、固定 BEGIN/read/ROLLBACK 三帧、底层 SELECT 结果与上游 rows 相等、逻辑关闭不结束物理连接、原外部一次结束及双方 Socket/监听回收和端口重绑均通过。错误签名无原生读取、零 Query；错误行值在两条 Query 后拒绝且不交付 DataRow 或追加回滚。仅合成 PostgreSQL 协议对端，不执行 SQL。四份修改源码与测试局部固定 TS6.0.3 strict checkJs、node --check 及原中文扫描器局部通过，详见 VALIDATION。E-278/E-279 记录两项实际错误和最小修复。本轮已逐段读取基线错误复盘全文，未改变原认证与 SCRAM 门禁、依赖、锁或实际入口。

独立专项不接入 ready/boundary，原 boundary 预计 383 项、独立 pg 20 项不变（联合 61 项已含该 20 项及 24 项传输，不重复累计）。仍需在同一受控事务下设计固定原生规划/严格验证的精确读语句、会话设置、身份与回收约束；所有实际数据库、权限、SQL 写入、工业/生产准入均拒绝，正式全仓 Vite+、文档、Windows、Docker、PG19 尚未验收。不合并原 Draft PR #308。

### 11.8.64 固定 RC25 原生计划模式与严格校验的合成目录请求门禁

在 §11.8.63 固定真实 SDK 及同连接读探针基础上，先独立核对实际发布包 ControlClientImpl 的 dbInit、schemaVerify 及 executeRun：dbInit 的 plan 模式在执行迁移前返回计划，仍会读取标记并自省；schemaVerify 独立反序列化契约并自省、严格比较。使用纯合成公开 Driver 端口，没有 pg Client、Socket、URL、外部响应或 SQL 执行器；本节不是 §11.8.63 已认证物理连接的规划接线，不扩大其固定三条简单 Query 门禁。

新增 gateway-trust-db-native-control-plan-transcript.mjs 固定 RC25 实际请求名册：按 UTF-8 的 JSON.stringify([SQL 原文, 有序文本参数或 null]) 计算 SHA-256，分别精确接受规划 20 条、严格校验 19 条（少一条标记存在性查询）。严格校验请求由事务探测、五项输出 GUC 的临时设置、表/列/键/索引/检查/枚举/行策略/行安全/版本/角色/扩展/搜索路径/命名空间目录读取及原五项输出设置恢复组成。无参数与空数组区分，拒绝非法对象、额外字段、超预算、参数/顺序漂移、跳步、重复、DDL、BEGIN 及提前结束，拒绝后永久失效。只有内存合成行返回，不产生实际查询授权。事务探测自定义 GUC 的生命周期仍须外部真实事务核验；五项输出恢复仅为合成模型，不声称实际数据库 GUC 已恢复。

固定独立临时空迁移目录，使用原固定材料加载器、公开 createControl 与 PostgresControlDriver，合成 token、DateStyle 参数及单次 descriptor 消费保持。真实 dbInit(mode=plan) 对仅一表一 int4 主键的固定合成目标输出一条 additive 建表计划，完整公开 Result.value（含 SQL 预览、目标、空间及摘要）精确比较；没有执行或转发该预览。随后同一逻辑驱动 schemaVerify(strict=true) 对仍缺表的合成目录返回 CONTRACT.SCHEMA_VERIFICATION_FAILED 及表/列/主键三路径。独立已存在表的合成目录严格验证通过；临时目录保持为空、逻辑关闭计数为一。另以事务探测返回 false 的独立故障夹具触发真实上游 BEGIN 并由固定序列拒绝，无实际事务开启。

最终固定 Node 24.18.0 非 root 联合 67/67（原 61 + 新 6），局部 TS6.0.3 strict checkJs、两文件 node --check 和原中文扫描器局部通过。新增 E-280 至 E-282 记录合成契约 roots、Result 实际返回形状及类型收窄的实测问题。原八份模块、依赖、锁、默认 ready/boundary 入口不变；boundary 预计 383，独立真实 pg 20 项不变，不重复累计。下一步应在已认证同一受控连接的外部事务内实现固定扩展查询协议及逐请求结果/状态核验，再接入实际候选契约、独立数据库身份、GUC、回滚及物理资源门禁。没有实际 PostgreSQL、Docker、生产操作或正式全仓验收，所有真实准入仍关闭，PR #308 保持 Draft。

### 11.8.65 固定 RC25 计划及严格校验同一认证连接合成线协议

在 §11.8.64 的实际 SQL/参数名册与 §11.8.62 的认证及三步只读交接基础上，新增固定空目录计划/缺表校验合成线协议分支，保留原认证与 SELECT 1 分支。根据已取得的固定 RC25 请求原文、实际 pg 8.23.1 固定依赖的文本序列化契约，独立 Python struct 编码计算完整客户端批次的长度、SHA-256 与帧数。20 个固定规划批次后接去掉标记存在性查询的 19 个固定校验批次；有参请求固定 Parse/Bind/Describe/Execute/Sync，无参请求固定 Query。客户端完整批次匹配前零交付，服务端完整合成响应逐字匹配后才交付；保留方向、长度、截止、独占消费、固定结果及最终回滚标签和关闭门禁。无任意 SQL、实际连接配置或第三方响应授权；不允许额外 Sync、错参数、错误服务端响应或绕过认证进入规划。

原固定合成契约、预览、严格缺表三路径、GUC 行及恢复断言抽取为独立测试夹具，避免重复注册旧测试；同一已通过独立合成 SCRAM 证明/签名审核的真实 pg Client 在回环 TCP 与真实固定 RC25 公共驱动之间执行实际查询对象，逐条与原 SQL/参数模型及合成行投影比较。固定计划仍只返回 additive 建表预览，严格校验仍拒绝缺表。服务端响应由共享合成线协议金样生成，并非独立 PostgreSQL 后端；空结果使用合成零列 RowDescription，不证明真实目录列元数据，GUC/事务状态仅为夹具。成功两场景均 39 条目录请求（25 扩展、14 简单）、141 个客户端查询帧含 BEGIN/ROLLBACK、328 个事务交接协议消息；分别完整批次和双向逐字节分片。逻辑控制关闭与物理连接、监听和本地终止回收保持分离。四类负例：响应篡改、Bind 参数篡改、额外 Sync、错误 SCRAM 签名，均拒绝且无成功报告，后两种客户端篡改未交付任何规划请求，错误签名未进入事务。原准入字段 planningConnectionVerified、databaseAdmissionPassed 仍为 false。

固定 Node 24.18.0 非 root 联合 73/73（原 67 + 新 6），局部 TS6.0.3 strict checkJs、六份 MJS 语法及局部原中文检查器通过。仍未执行真实 PostgreSQL、实际候选十表契约、数据库角色/集群/ACL/GUC/事务核验、Docker、正式 Windows Vite+ 或全仓质量链。下一步扩展固定实际候选契约的请求及结果名册，独立审查真实后端事务与身份门禁、GUC 恢复和失败资源回收，仍不得启动真实数据库或扩大权限。原默认入口、依赖、锁文件及所有真实准入不变，PR #308 保持 Draft。

### 11.8.66 实际可信采集十表同连接规划取证与接线设计

本轮限定 §11.8.65 后续原生合成协议扩展，不重新发射或生成历史离线迁移图，不进入实际数据库。对父提交 a89d4fd55166f3b81a7bad497f7f6feb883fe0ac 固定 contract.prisma、initial-comments.sql、gateway-trust.prisma、gateway-trust-comments.sql 和 gateway-trust-inventory.json 独立复算五份 SHA-256，均匹配 gateway-trust-plan-review.mjs 已审阅值；独立 PSL 名称提取与库存比对如下（列为物理列，索引不含主键）。

| 增量表（scada_gateway_ 前缀） |  列 | 主键 | 索引 | 外键 | CHECK |
| ----------------------------- | --: | ---: | ---: | ---: | ----: |
| fence                         |   5 |    1 |    0 |    0 |     3 |
| registrations                 |   9 |    1 |    3 |    0 |     8 |
| mappings                      |   7 |    1 |    3 |    2 |     3 |
| mapping_tags                  |   6 |    1 |    1 |    1 |     2 |
| ownership                     |   5 |    1 |    1 |    1 |     0 |
| challenges                    |  13 |    1 |    4 |    2 |     8 |
| sessions                      |  15 |    1 |    4 |    1 |    10 |
| audit                         |   9 |    1 |    2 |    0 |     5 |
| receipts                      |   7 |    1 |    1 |    2 |     4 |
| projection                    |  12 |    1 |    3 |    3 |     3 |
| 合计                          |  88 |   10 |   22 |   12 |    46 |

所有表、列、主键、索引、外键、CHECK 名称与库存逐表一致，十二张原业务表与十张增量表无重名；22 非主键索引含 12 个唯一索引。130 条中文注释目标恰好覆盖 88 列、10 表和 32 物理索引，零缺项、额外目标或重复。十二外键均为 Restrict/Restrict，唯一跨增量边界引用 scada_gateway_mappings_version_fk 指向 scada_project_versions 的 tenantId/projectId/revision/contentHash，不能将十表片段作为独立空库目标，亦不能以无基准的单表夹具替代完整候选。

后续仍使用原固定审核输入：baseline/contract.json 字节 SHA-256 为 715e66ae145d69dbce57c56ddad7bf8cb4569b5ae047abc9bd9ffd73d8e0887d，candidate/contract.json 为 263df494f208f9d4d629bcbfe9c17647819c828cd2044eccc93d616bb6708e15，review.json 为 9e08c1ec2a65af6c72646444911e531cc587c603fb440834831595fccbd0ab7b。沿用已审核的 baseline storageHash 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436 与 candidate storageHash 2d92a256136a7a5eba77d08a936fe85e66c1d1632d43bbb759f00b5ddf3d41de；复用 reviewGatewayTrustPlanEvidence 对原始命名空间、原十二表不变、十表完整语义摘要及计数的审核，而非以自行组装 PSL/JSON 或历史数字代替发射原件。上述原件本轮未取得，因此未重新验证其原始字节或原生生成结果，也不将 storageHash 自动提升为实际 marker 允许值。

接线按以下合成场景顺序实施，继续保留原 SELECT 1、三步认证及单表 73 项历史回归，不将新夹具接入任意 SQL 执行入口：

1. 固定十二表合成基准目录，独立按已审阅原件、物理列/约束/索引及实际 RC25 自省结果字段建立行金样；先让原生 schemaVerify(strict=true) 对完整基准零差异。明确 marker 缺失/存在及其元数据使用何种合成状态，分别取证，不假定 marker 或空结果的零列 RowDescription 等于真实基准。
2. 对同一已认证合成连接和基准目录执行固定二十二表目标 dbInit(mode=plan)。十二表到二十二表的历史预期增量为 10 表 + 22 索引 + 12 外键 = 44 个操作，CHECK 与主键内联在创建表中；拒绝基准变更、额外 Schema、非批准对象和写入。此为历史离线边及待核验实时预期，不得直接复用原空库基线 45/46 项或历史完整图 90 项。具体操作 ID、顺序、类别及完整预览 SQL 须由固定 RC25 公开接口实际输出并经独立审阅；禁止将预览 SQL 发给连接。
3. 在同一连接保持原十二表目录不变，执行二十二表目标严格验证，必须拒绝缺少增量的实际差异，核对真实原生错误路径及完整结果，不预先臆造差异数量。另起独立合成匹配场景验证二十二表目录零差异，不能在原计划后通过修改夹具状态伪装已实施迁移。负例覆盖基准列/主键漂移、复合外键目标或顺序、唯一索引、CHECK、额外对象、行策略/权限证据及原始材料漂移；原生严格验证能力之外的目录与 ACL 仍由独立门禁验证。
4. 对每个场景以固定 RC25/pg 原件重新记录完整查询对象、参数序列、批次长度/SHA-256/帧数和响应列名/OID/NULL/行值/命令标签，区分简单 Query 与 Parse/Bind/Describe/Execute/Sync。现有单表 20/19 请求和 39 个线协议批次仅为历史固定探针，不推定候选请求数量、参数上限、结果元数据或摘要相同。新名册须独立于执行端响应构造审核，保持完整批次先核后交付、拒绝多余帧、篡改和任意 SQL，验证完整与逐字节分片、错误签名、失败取消及连接/监听回收。
5. 事务边界继续使用现有固定合成 BEGIN/ROLLBACK 及 GUC 模型，分别证明真实 SDK 在同一逻辑驱动内不产生第二连接或自行 BEGIN/COMMIT，结果只在完整验收及关闭后交付。真正的后端身份、事务只读/隔离级别、目录/权限、实际 GUC 恢复和资源回收仍待独立实机证据，不把合成状态或严格校验结果当作实际基准或准入。

本轮静态源核对及设计取证，不新增代码/测试/入口，不改依赖或锁。当前会话未恢复上轮固定 Node 24.18.0、pg/RC25 原件及发射证据，GitHub Git 直连 DNS 失败；AI_MISTAKES 最新全文已取得但未逐段通读，依 AGENTS 不开始代码修改。未复跑原 73 项、正式 Vite+、类型、中文、文档、完整 boundary、Windows 或 Docker，原 boundary 预计 383、独立 pg 20 项及全部实际准入不变。PR #308 保持 Draft，实际数据库、初始化、迁移、授权、生产和其他独立操作继续关闭。

### 11.8.67 固定实际十表候选原生合成计划及目录响应编解码实证

维护者重新附加原始 gateway-trust-contract-1KsPwn.zip、固定 Node 发行 ZIP、119 RC25 原件和 14 pg 原件。四 ZIP 原始摘要和 CRC 匹配历史证据，三份发射 JSON 原始摘要精确符合 §11.8.66，独立复算原十二表不变、新增十表完整语义摘要相同。固定 Node 24.18.0 二进制、133 槽位/205 边、5690 文件/150830573 字节及 SRI 名册与 §11.8.60～61 固定值一致；使用已审核紧凑图投影的独立临时加载器，不冒称原仓库材料加载器的 c90b3bb7 原始图文件通过，不修改依赖或锁、不重做历史发射/迁移包。

基于实际已审阅原始契约的独立临时目录行投影，使用真实 RC25 family/target/adapter/driver 和 Toolchain 公开 createControlClient。基准 12 表、85 列、28 主键列行、39 外键列行、66 索引列行、36 CHECK、12 RLS 状态；完整目标 22 表、173 列、46 主键列行、86 外键列行、136 索引列行、82 CHECK、22 RLS 状态。合成 marker 缺失、public 存在，无额外角色/扩展/策略；不将此状态当作真实集群或 ACL。基准严格匹配，计划与随后严格验证使用同一逻辑驱动、原基准行保持不变；独立完整目录另起驱动，避免以状态改写伪装已执行迁移。

真实 dbInit(mode=plan) 返回 44 个 additive 操作，逐个 ID 与新增十表、22 非主键索引、12 外键相符，预览 44 语句，不含基准变更或其他操作 ID，目标指纹保持已审核 candidate 值；完整计划公开 value 的 SHA-256 为 8221d9b911b37e7786a4c5bad7e1147e947f74f839477f20d8c990aeee04f86d。未执行或转发预览 SQL，未重新对照历史离线迁移包全部 SQL。随后严格验证真实返回 CONTRACT.SCHEMA_VERIFICATION_FAILED，188 个缺项（10 表、88 列、10 主键、22 索引、12 外键、46 CHECK），完整 issues SHA-256 fe6e2a216d14f7b64f5657acba6df800b35635d7e02ad2b2c7ee6e8a884de824。完整目标严格零差异。七类漂移分别实际拒绝：基准列可空性、基准主键列序、跨边界复合外键目标列序、唯一索引属性、删除 CHECK、额外表、RLS 状态。计划完整 SQL 语义及实际目录/ACL 后续仍需独立审核；由于目录行由待验契约生成，零差异仅证明合成输入与固定 RC25 实际解析/比较一致。

进一步将固定 20/19 查询的实际完整对象及有序参数交给固定 pg-protocol 序列化，所有请求摘要、批次长度和帧数与原单表名册实际相同（仅本轮 public 及 marker 缺失场景实测）。以独立临时合成 RowDescription/DataRow/CommandComplete/ReadyForQuery 帧和真实 pg-protocol Parser、pg Result 私有实现测试入口（仅探索）进行内存编解码，空结果仍有列描述，模拟文本 OID 与 NULL，完整批次及逐字节分片解析结果一致；未声称实际 PG19 返回同样 OID。原生计划及严格结果与直接逻辑探针一致。最终各探针 10 场景/11 调用；编解码 210 固定查询、742 客户端帧、5777 服务端帧、4881 行、720483 服务端字节，完整批次及分片不重复计数。每个逻辑驱动一次创建、一次逻辑 end，合成输出设置模型恢复、迁移目录空；真实事务/GUC 未证明。

非 root、固定 Node v24.18.0、清空环境、Node 文件系统读权限、宿主限时、实际 libseccomp 阻断六种 socket 系统调用并以 EPERM 探针确认，最终两次协议实验日志逐字节一致且退出 0。详细原件、响应向量、结果与日志摘要见 VALIDATION.md，独立证据包 ADui-SCADA-PR308-RC25-candidate-evidence.zip SHA-256 2b7f66161beaaa7ccfb5c4942bb93d28e2efe5f717d922e18a074717a33e1fe9。未建立真实 pg TCP 或认证连接，未将实验接入现有 SCRAM/事务传输，不等于 §11.8.65 的 73 项新版本回归。AI_MISTAKES 全文已取得但未逐段通读，依 AGENTS 本次仅提交实际取证记录，不修改正式代码、测试、入口、依赖或锁。正式 Vite+/全仓、Windows、Docker、PG19、集群身份及完整目录/ACL、真实回滚和后端回收仍待；原 boundary 预计 383、独立 pg 20 项和全部实际准入 false 不变。后续将已取证的基准/目标场景固定为受控仓库专项并接入原认证传输，不重新发射契约或重复历史迁移包审核，不合并 PR #308、不扩大独立授权。

### 11.8.68 实际候选固定双向完整批次门禁

沿用 §11.8.67 原始契约与独立合成目录，对相同实际固定 RC25/pg 内存编解码实验追加原始请求/响应捕获。隔离非 root 与六种 Socket 调用拒绝条件不变，实际 210 对批次长度及 SHA-256 与历史一致；将重复字节按摘要归并为 55 份唯一原件，十场景紧凑向量及原件单独固定，不以未来传输端返回值为授权名册。基准/完整目标及七类漂移各 19 请求；计划后基准不变并严格拒绝的 delta 场景为 20+19 请求，固定联合向量 SHA-256 aaa8114cf9981b077e5f3f777e0fe1bb5eb26cbff39d44c2a8993035ea291a44。

新增固定候选合成门禁：只接受明确场景，先验证有界原始向量、响应数量、各响应长度与 SHA-256；客户端必须完整批次摘要匹配后方可返回独立字节，服务端必须按固定顺序逐字并完整摘要匹配后返回；方向漂移、共享内存、空/额外字节、错误响应、提前或重复封存使本对象永久失效。对端读取预核验响应仅取得独立副本，不提供任意 SQL、Socket、实际查询或生产授权入口。完成只表示已固定合成批次全部匹配，不签发真实连接或数据库证据。

新增独立测试实际固定 Node v24.18.0 非 root 24/24；两份语法、局部 TS6 严格及原中文扫描器局部通过。外部固定原件及可复现证据见 VALIDATION.md。原认证传输保持不变，仍需将新门禁与固定候选原生控制接线纳入原 SCRAM 和只读事务生命周期，在实际合成 TCP 回环上证明签名失败、错误请求/响应、取消/关闭及重绑，并保留原 73 项联合回归。此批尚未完成该接线、正式质量链或真实数据库身份、目录、事务、GUC、ACL 和物理回收验收。依赖/锁、默认 boundary 预计 383、独立 pg 20 项、原 Draft PR 及所有真实准入和独立授权不变。

### 11.8.69 实际候选固定同一 SCRAM 认证连接规划及严格校验回环

复用原认证传输的固定 StartupMessage、SCRAM 形状门禁、实际 pg SDK 签名验证及连接 Promise 成功屏障。新增仅限已审核合成场景的交接入口，认证前验证全部候选向量及响应原件，仍在同一取消/截止、端口及 Promise 独占和独立关闭生命周期中；候选 read 先收齐匹配客户端完整批次，再收齐逐字和摘要匹配的服务端完整响应，响应最终封存与真实原生 read 结果均通过后方进入原固定 ROLLBACK。未提供通用 SQL 端口或真实凭据/数据库入口。原单表与固定只读交接逻辑保留。原 pg 回环夹具扩展固定候选对端、客户端与服务端故障，已审核批次逐帧登记，分片队列采用水位游标保持有界。

新增明确的紧凑图加载入口，固定摘要 16bfffb4d7438bf25bf211e18183a21b3092e0cff38212bd994e9b2a7258697b 来自 §11.8.61 独立锁图。旧 c90b3bb7 入口仍严格拒绝不同字节，紧凑入口继续复用完整 133 槽位、205 边、5690 文件、150830573 字节、固定 Node 24.18.0 及公开模块解析约束，错误摘要实际拒绝。新候选专项以原三份已固定契约发射字节、上一轮固定 305002 字节协议原件和真实 RC25 descriptor/Driver/Control 装配，只在已认证回环 Client 上进行固定读取；底层实际 pg 响应不由原单表逻辑替身替换。每次原生调用保留精确 DateStyle 注入、唯一逻辑驱动、固定 SQL/参数摘要、真实命令/行数、完整公开结果与实际结束计数。

在原十场景外新增明确 baseline-delta 组合：同一已认证 pg Client、同一逻辑控制器完成原十二表 strict 零差异（19 请求）、目标 plan 44 additive/44 预览（20 请求）、原目录不变下目标 strict 188 缺项（19 请求），再合成 ROLLBACK。58 请求组合完全复用原两场景向量，摘要 90d1c5e8de8b431719d2cfb33aef5908cddbbf3cfb17b2049adbc3be6a099d3c，206 客户端/1106 服务端目录帧、127739 响应字节，原计划及严格差异完整摘要不变；未执行预览或写入。独立完整二十二表 strict 零差异，七种结构漂移逐一匹配历史完整差异摘要。11 场景完整及逐字节均实际通过，八种认证/传输/结果故障及两项材料门禁正确拒绝；已启动原生调用逻辑创建/结束各一次并结算、双方 Socket/Client/stream/监听回收及端口重绑得到真实合成回环断言。失败后不转发后续回滚请求，不宣称真实数据库事务已回滚。

最终固定 Node 非 root 78/78、局部 TS6 严格/语法/中文通过，证据详见 VALIDATION 及 ADui-SCADA-PR308-candidate-tcp-evidence.zip（SHA-256 b737480914889dca9c9cac0dd3941badc161c8ceb23d820de8149814cc3e9688）。原历史 73 项联合未整体复跑，默认 boundary 预计 383、独立 pg 20 项、依赖、锁及实际入口不变。所有真实准入 false。仅连接自身 127.0.0.1 合成对端，非真实 PG19；合成输出设置模型及协议状态不证明物理目录、ACL、真实 GUC 恢复、实际事务/后端回收或生产安全。后续仍依既定路线独立完成实际隔离身份及物理目录/ACL 准入和正式质量链，不重新发射已审核契约，不启动、初始化、迁移或授权实际数据库。

### 11.8.70 十二表空库原生初始预览的独立合成模型及回环

继续以已固定原始十二表契约而非二十二表候选执行实际 RC25 plan 模式。此前 44 项十表增量不等于初始规划；此前合成目录使用 Asia/Shanghai 等输出设置，不能直接当作已审阅安装角色的初始目录。新 initial 模型采用 public 已存在、未安装基准、固定安装角色 adui_scada_gateway_lab_owner、plpgsql 位于 pg_catalog、搜索路径 pg_catalog 和 UTC/ISO DMY/postgres/hex/en_US.utf8；角色、扩展及 locale 均为合成输入，不是 PG19 的实测状态。先在非 root、seccomp 禁止 Socket 系统调用的实际 RC25 内存探针上，得到 45 additive/45 预览，独立从当前十二表 PSL 提取的 12 表、20 非主键索引、13 外键的操作对象完整匹配；原目录不变时 strict 返回 189 缺项，含 11 列默认值。单独缺安装角色、缺 plpgsql、旧设置三个对照仍得到相同完整 plan 和严格差异；因此不得用计划成功或严格差异作为身份/ACL/环境的唯一判断。

另用实际 pg-protocol 及 pg Result 编解码固定 20 plan、19 strict 请求与响应的独立原件，包含恢复初始输出设置的完整参数，与旧恢复参数不同。向量摘要 c853ffe167a59e7f94616f5ba97da133c2a011ae9907702334f8343edbadcffc，外部原件 26079 字节 SHA-256 7ff137b8b2d0b8fde9bc20c46c539d9bb16dd18e93079d65c6e635a11915b755。新增 initial-preview 固定回环，保留旧合成场景及原授权边界；固定 39 请求及完整原生 plan、operations、preview、issues 摘要与探针一致，完整和逐字节双向通过，时区、角色、扩展、搜索路径、恢复响应和恢复 Bind 六故障在完整批次门禁拒绝。仍只通过真实 SDK 与合成 TCP 对端执行固定读取，预览 SQL 不转发；失败拒绝签发报告与后续回滚请求，并核对逻辑生命周期、双方 Socket/stream 和监听回收，绝不据此声称实际 PostgreSQL 已回滚或后端已回收。

父提交实测复跑 78/78，新增 10 项后实际联合 88/88，固定 Node 24.18.0 非 root、局部 TS6/语法/中文通过；证据详见 VALIDATION 及 ADui-SCADA-PR308-initial-preview-evidence.zip（SHA-256 5436bbe132a8b00faf53cdffc5a3783b7ec58b1ac3fb7a2a804fd1362ebb4c3c）。未执行原历史 73 项全联合及正式全仓质量链，默认 boundary 预计 383、独立 pg 20 项、依赖/锁与真实入口不变。独立真实安装身份/初始目录/ACL 仍需与同一连接的实际观察及事务边界绑定，不得把合成角色和设置匹配提升为实际准入。所有真实准入 false，保持原 Draft PR，不启动、初始化、迁移或授权真实数据库。

### 11.8.71 同一原生连接安装身份、初始目录与 ACL 接线审查

保持 §11.8.70 初始合成规划结果及十表增量证据，先补独立真实安装身份与初始目录/ACL 门禁，不扩大原阶段、真实启动或写入授权。本节为后续最小实现方案，不是新的执行入口或已批准的实际初始化政策。父提交 `321776cc80f96cdfdb5e2ce7e36ba0680b67c762` 的相关源码实际审阅与十项静态条件见 VALIDATION。

**复用既有核验，不叠加事务所有者。** `verifyGatewayTrustInitialConnection` 自行执行 BEGIN、六项 SET LOCAL、两次固定身份/集群/HBA/23 类空库查询、ROLLBACK 和 close；`verifyGatewayTrustNativeControlSession` 已核验同一后端 PID、后端启动微秒、事务启动微秒及 systemIdentifier，拥有独占消费、有界等待、未知在途时不再发送回滚及关闭，但其当前入口也自行 BEGIN/ROLLBACK/close，且控制 Driver 的 rows 不含底层命令标签。原候选认证交接仅三步合成事务。后续提取现有内部身份行与初始目录只读核查以复用，不把两个完整入口首尾相接，不暴露任意 SQL、连接工厂、活 Client 或可伪造登记。原独立 psql 与原生身份入口的行为及回归保持，单一原生生命周期拥有所有操作；底层 pg Client 与其方法引用、认证屏障、唯一驱动及同一已核验宿主记录绑定，命令标签、行数、事务状态和在途结算仍由独立底层门禁核对。

**固定目标与真实 GUC 必须独立观察。** psql 的 PGREQUIREAUTH 不适用于 node-postgres；PGOPTIONS 提供的 default_transaction_read_only=on 等不是固定 PostgreSQL serverOptions 已有设置。实际原生入口将来必须独立审核固定启动参数而非继承宿主环境或用户连接串，先证实实际 SCRAM 签名/就绪与目标、默认只读，再进入 REPEATABLE READ READ ONLY。复用六项固定事务设置及实际身份行；身份须与宿主登记的 systemIdentifier、后端 PID/启动时间/事务启动时间对应，原生计划前后独立核对 search_path、UTC、编码、标准字符串、超时等，以及 RC25 会临时改变的 TimeZone、DateStyle、IntervalStyle、bytea_output、lc_monetary 五项。旧合成 ISO DMY 与 locale 不是固定真实镜像的已证事实；只有真实观察与已独立审核的预期一致且恢复结果逐项一致才可继续。若真实初始值不同，先审核固定启动/会话契约及请求摘要，禁止将合成恢复 Bind 直接转发至实际连接或自动学习任意参数。原固定 39 查询双向字节金样只作合成回归，实际 PG19 动态 PID/时间/目录行不可直接使用固定响应摘要授权。

**初始与安装后 ACL 为不同阶段。** 保留四库、四 Schema、角色、HBA 和 23 类空库查询；现有 emptySql 的 extensions 仅检查 extname <> plpgsql，初始目录必须另证 plpgsql 唯一且存在、命名空间和所有者、版本/定义及成员等按固定镜像实际初始名册审阅，不能由计划成功推定。初始角色未创建 inspector；需要分别审核四库原始直接 ACL（包括 NULL、显式空和默认展开的区别）、public 原始 ACL、内置成员关系及选定系统对象 ACL（包括当前安装阶段 pg_control_system 的初始状态）、默认 ACL、角色设置和额外对象。已有安装后 catalog 模块的成员关系和系统 ACL 查询可作为复用依据，但其 inspector 六项共享依赖、marker 授权及收紧后的库权限不是初始金样。不得为通过核验执行 GRANT/REVOKE 或创建检查身份。初始名册应独立绑定固定 PG19 镜像和已审核初始化输入；数据库自报 pg_init_privs 比较是选定目录的一项证据，不能单独证明系统名册或全库完整性。实际初始 ACL 精确预期及覆盖范围仍须审阅，不将安装后金样或未经取证的默认值升格为事实。

**顺序及拒绝边界。** 原有单容器登记/refresh 不能直接用于附加工具阶段；先通过对应双容器阶段的宿主、独占网络命名空间、镜像及一次性记录门禁，不放宽原单容器核验。后续同一连接顺序为：固定 SCRAM 与就绪 → 唯一事务与固定设置 → 首次实际身份、初始目录及 ACL/GUC → 原生只读 plan 与严格缺项 → 末次身份、目录与 ACL/GUC → 已核对命令及 ReadyForQuery 的回滚 → 逻辑 Driver 和物理传输关闭 → 独立实际后端回收、宿主复核。计划、严格差异和输出只限已有审核范围，禁止预览 SQL 执行；任何身份漂移、缺项、额外 ACL、恢复差异、重复/并发/未知在途、取消或关闭不确认均永久拒绝后续步骤，不在未知查询状态下追加回滚。重复读取同一 REPEATABLE READ 快照不能证明无并发变化；pg_stat_activity 快照新鲜度及跨事务后端回收须另用实际、受控独立只读观察证明，不能用本地 close、Docker CLI 退出或合成 ROLLBACK 代替，不自动终止其他后端。

后续离线回归应覆盖两个历史入口不退化、独占消费、实际身份行各关键字段漂移、缺失/额外扩展、初始与安装后 ACL 混用、NULL 与显式空 ACL、角色成员关系及额外权限、GUC 恢复差异、预览前/后失败阻断、未知在途不发送回滚、逻辑关闭与实际回收分别判定；真实 PG19 SQL/权限/时序须经独立授权实测。此次未恢复固定 SDK 材料或逐段重读错误复盘，不实现代码或测试，不复跑历史 88 项，默认 boundary 预计 383 及独立 pg 20 项不变。所有实际准入仍 false，不连接、创建、启动、初始化、迁移、授权或写入数据库，不合并 PR #308。

### 11.8.72 初始原生控制会话离线候选与共享目录核验

落实 §11.8.71 的第一步，不增加真实连接、规划执行或宿主启动入口。原 psql 的 BEGIN/六项设置/身份/三项目录查询/ROLLBACK/close 行为保持，通过 `readGatewayTrustInitialCatalog` 共用固定集群、HBA、23 类空目录精确行核验。原生新增 `verifyGatewayTrustNativeInitialControlSession` 与原身份入口共用一次性消费、固定预算、驱动方法绑定、未知在途不回滚及脱敏清理；原身份入口仍只发送四条语句。新候选在一条事务内完成六项设置、首次身份、两轮各八条目录/补充查询及末次身份，再回滚关闭。没有将两个完整事务所有者串接，且没有外部 SQL 或实际原生 plan 回调。

新增 `gateway-trust-db-native-initial-evidence.mjs`，复用固定内置角色成员名册及系统 ACL 比较 SQL；安装后查询仍排除控制函数，初始阶段包含该函数，安装后两条 SQL 字节与父提交一致，固定成员名册深冻结。独立增加唯一 plpgsql 名称、pg_catalog Schema、owner OID 10 与有界版本观察；四库名册及所有者、选定越权布尔条件、原始 ACL NULL/显式空/文本观察；固定成员行、选定系统对象 ACL 和 UTC 等五项输出设置观察。初始扩展版本、四库原始 ACL、输出设置只作两次事务内一致性比较，不把数据库自报值作为独立金样，不回显原始值；成功仅返回有限候选标志，`initialIndependentBaselineVerified` 和所有实际认证、连接、目录/ACL、计划、回收、写入、启动及生产准入 false。显式空 ACL 两次一致仍不是实际独立基准匹配。真实 public 原始 ACL、独立扩展版本/成员、固定镜像初始名册、实际 GUC 恢复、认证和 RC25 规划接线、底层命令标签/ReadyForQuery、双容器宿主与独立回收仍待完成。

新增10项并入原 native-session cases，原17及原 psql8 一同使用连接器读取候选原文在 V8 适配执行，首轮34/35（E-286），修正后35/35（214ms）；适配 Node 内置接口及同步阻塞，不是正式 Node/TypeScript/Vite+ 或 PostgreSQL 实测。原测试入口和 ready 不改，默认 boundary 预计393、独立 pg20 不变；原88项未复跑。缺固定材料且 Git 直连 DNS 不通；重新获取错误复盘并核对相关条目，未逐段重新通读，明确保留 Draft 流程及正式验收缺口。详见 VALIDATION、E-285/E-286，不据此批准实际连接、初始化、授权、启动、写入或合并。

### 11.8.73 PostgreSQL 19.0 独立初始权限源证据及固定名册要求

以父提交 `50b098a1675d1aca82403a4b2022430a4db7e23e` 的实际候选为起点，独立取回上游 PostgreSQL REL_19_0 提交 `5c839a2a08b9b87a349be97371fac6c5a2873b10`，相关源 Blob/行见 VALIDATION。固定来源仅是源码证据，不证明 PostgreSQL 19.0-trixie 镜像已恢复或其打包二进制与源完全一致。固定引导不接受外部角色/库名，执行指定 initdb 与 createdb，无额外 GRANT/REVOKE；结合上游初始化及 ACL 实现，得到以下待镜像取证的初始候选：

| 数据库                       | 原始 datacl | owner 直接普通权限         | PUBLIC 直接普通权限 |
| ---------------------------- | ----------- | -------------------------- | ------------------- |
| adui_scada_gateway_trust_lab | NULL        | CREATE、CONNECT、TEMPORARY | CONNECT、TEMPORARY  |
| postgres                     | NULL        | CREATE、CONNECT、TEMPORARY | CONNECT、TEMPORARY  |
| template0                    | 显式非空    | CREATE、CONNECT、TEMPORARY | CONNECT             |
| template1                    | 显式非空    | CREATE、CONNECT、TEMPORARY | CONNECT             |

上游 initdb 对 template0/template1 明确撤销 PUBLIC CREATE/TEMPORARY；新库 ACL 不继承模板。每项 grantor 为 owner OID10，无显式 grant option；owner 的隐式授权能力不等于 ACL 项含 grant option。后续固定查询应分别检查 NULL/非 NULL 状态、原始显式数组非空及规范化展开的完整有序或多重集合（双向 EXCEPT ALL/等价精确比较），拒绝任一遗漏、额外、重复、错误 grantor/grantee/grant option。不要依赖 ACL 输出文本顺序、按权限子集过滤或将显式空数组回退为默认 ACL；原两个模板的 allowconn/template 状态沿用已核对条件。四库共18条展开直接权限（两个普通库各5、两个模板库各4）。public Schema 原始目录归属 pg_database_owner OID6171，initdb 另授 PUBLIC USAGE，源推导要求 owner CREATE/USAGE 与 PUBLIC USAGE、grantor owner、无显式 grant option，并核验原始非空及精确条目。当前库 selected ACL 和当前安装后收紧 ACL 不混用。

plpgsql 控制文件明确 1.0、pg_catalog、trusted、不可 relocate；初始化执行 CREATE EXTENSION，固定脚本定义三个函数 plpgsql_call_handler()、plpgsql_inline_handler(internal)、plpgsql_validator(oid) 与受信语言 plpgsql，语言 owner 指向扩展 owner。以此形成四个逻辑成员候选及固定签名、类型、所有者/依赖方向检查；实际 pg_depend deptype=e 的完整成员和命名空间/扩展依赖、语言与函数属性、控制文件和共享库字节须由独立指定镜像确认，不能只核对扩展名/版本或假定所有依赖数量。上游 pg_auth_members 初始化三项及默认授权属性与当前固定成员名册一致。pg_control_system 的 BKI OID3441、owner/security definer/ACL 默认属性已取得，未取得最终完整初始权限变更链，不凭 BKI 或 pg_init_privs 自证完成其最终 ACL/全库名册。

GUC：固定源码编译默认 DateStyle ISO MDY、IntervalStyle postgres、bytea_output hex、lc_monetary C；initdb 以 locale 设置 lc_monetary 并依据 lc_time 生成 DateStyle。项目指定 en_US.utf8、事务内固定 UTC；实际镜像 libc/locale 规范化结果及 pg 客户端启动选项仍须独立观察。不要将原合成 `[UTC, ISO DMY, postgres, hex, en_US.utf8]` 自动作为实际会话恢复值，必须独立批准实际固定设置及 RC25 restore 请求字节。当前原生认证入口仍只允许 adui_scram_probe 合成身份且 startup 无实际只读选项；实际连接需独立固定启动参数与 SCRAM/ReadyForQuery，不能直接修改探针目标以跨越门禁。

当前候选的实际六个 V8 合成读取中，稳定空 ACL、全 NULL、版本漂移和非基准输出设置可作为有限候选，额外越权标志拒绝；这与 §11.8.72 的未签发独立基准相符，不是真实权限已被绕过。下一次实现应把独立来源与镜像身份、引导输入和实际初始目录绑定，保留原始角色/ACL/扩展/GUC 负向案例，覆盖稳定但不匹配金样、来源缺失/篡改及错误阶段，禁止自行学习当前受检库作为独立金样；底层认证/查询标签/回收仍独立完成。

本轮未恢复实际固定 SDK、镜像或完整 Node 源码工作区，未执行真实 Node/TS/Vite+ 或数据库；重新取得错误复盘全文但未逐段重读，因此仅提交独立源码取证和实现设计，不修改代码、测试、依赖或入口。默认 boundary 预计393、独立 pg20 和全部实际准入不变，原 Draft PR 不合并。

### 11.8.74 初始四库精确 ACL 源码候选实现

承接 §11.8.73 固定 PostgreSQL REL_19_0 源码，替换初始四库单向 selectedAclMatched 布尔观察。固定 SELECT 分开读取 datacl IS NULL、数据库所有者及全量 aclexplode(COALESCE(datacl, acldefault))，使用 jsonb_agg/jsonb_build_object 聚合 grantor/grantee OID 文本、privilege、grantable；无 WHERE 子集过滤，空结果显式 []，保留真实 NULL 与显式 ACL 的区别。读取结果为有界 JSON 文本，按四库独立名册及每项完全相等且恰好一次的多重集合约束核验；数据库顺序及 ACL 顺序不影响结果。目标库与 postgres 必须原始 NULL 且 owner 三项/PUBLIC CONNECT、TEMPORARY；两个模板必须原始非 NULL 且 owner 三项/PUBLIC CONNECT；共18条，grantor OID10、无显式 grant option。稳定的错误名册、显式空、缺项、重复、额外、错误授权来源或选项也拒绝。报告只保留核验状态，不输出 ACL 文本或原始 GUC。

依据独立源码固定唯一 plpgsql 1.0（已有 Schema/所有者核验保留）、UTC、IntervalStyle postgres、bytea_output hex；固定镜像 locale 和实际启动参数未确认前，DateStyle 仅接受 ISO 的已限定顺序格式，lc_monetary 仍为有界无控制字符文本，二者须同事务双次一致且不进入报告，不把候选输出值冒充实际 RC25 恢复值。成员关系及初始/安装后系统 ACL SQL 与原文一致；既有一次性驱动、六项 SET LOCAL、双次身份/目录、未知在途、回滚及关闭边界不变。真实扩展依赖成员、指定镜像及其完整系统 ACL 初始证据尚未取得，故 initialIndependentBaselineVerified 和实际认证、ACL/目录、规划、写入、启动、生产等准入始终 false。

本批通读 AI_MISTAKES 全2484行；实际核心 Node22 独立合成探针6/6，核心语法及 TS5.8.3 strict checkJs 通过；最终仓库用例 V8 适配38/38（30+8），未恢复完整工作区执行正式 Node/Vite+。新增3项，默认 boundary 预计396、独立 pg20 不变；历史88项未复跑。保持 Draft PR #308，不新增执行入口、不启动真实容器或数据库，不改变锁文件与授权边界。详见 VALIDATION 同批记录。

### 11.8.75 原生扩展 e 类成员精确候选

按固定 PostgreSQL REL_19_0 提交 `5c839a2a08b9b87a349be97371fac6c5a2873b10` 的 plpgsql 安装脚本、控制文件、pg_proc、proclang、pg_depend、functioncmds 和固定类型/语言目录，精确读取并核验指向唯一 plpgsql 1.0 的全部 e 类成员依赖：三个 C 函数和一个受信过程语言，双端 subid 为0，固定 Schema/所有者/参数类型/返回类型/严格性/函数种类/安全属性/库路径及 C 符号，语言必须引用实际三函数 OID。未知对象类别保留后拒绝；稳定错误、缺项/重复/额外及错误关联拒绝。动态成员 OID 仅用于同事务两轮精确一致性，不固定实际数值、不进入报告。扩展不可迁移且无配置表及条件；原八项读取/轮、事务边界、四库 ACL 和安装后核验均不变。未涵盖其他类型依赖边、全部函数属性、实际共享库字节或完整系统 ACL；不得视为独立镜像基准。

固定成员定义：plpgsql_call_handler() RETURNS language_handler（非 STRICT），plpgsql_inline_handler(internal) RETURNS void（STRICT），plpgsql_validator(oid) RETURNS void（STRICT），均 LANGUAGE c、非 SECURITY DEFINER、模块路径 $libdir/plpgsql、C 符号等于函数名。固定类型 OID 分别为2280、2281、2278、26，C 语言 OID13；语言对象 plpgsql 为受信过程语言，owner OID10，handler/inline/validator 必须逐一绑定三个成员。来源为上述固定提交的 src/pl/plpgsql/src/plpgsql--1.0.sql（Blob `6e5b990fccc068e1782f72b58684a6efd29dbdcb`）、plpgsql.control（Blob `42e764bf36b11a5909ad493a9c0214c53262f8bd`），及固定目录定义和创建代码，不能替代实际包取证。

本批已逐段通读 AI_MISTAKES 全2484行。实际 Node22.16.0 隔离 ESM 探针6/6（合成目录行、真实 node:test/assert），新核心 Git Blob 与本地字节一致，语法和 TS5.8.3 strict checkJs 通过。仓库新增3项尚未运行完整 Node runner，默认 boundary 预计399、独立 pg20 不变；历史88项未复跑。固定 Node24/TS6/Vite+、中文/文档检查、实际镜像/数据库及 RC25 原件仍待验收；所有实际准入保持 false。保持原 Draft PR，不启动容器或数据库，不接通写入、认证或生产准入。

### 11.8.76 指定镜像目录复核与初始系统 ACL 独立源码名册

本轮锁定 PR #308 父提交 `1d09c0eef164305993cdfe54fde43f521b213f11`。仅追加可复核的来源证据、独立名册及已发现的候选兼容缺陷，不修改 SQL、生产代码、测试、依赖、锁文件或执行入口；未取得固定镜像文件字节，不启动数据库。下列名册是独立上游源码的候选预期，不是指定镜像实际目录、完整系统 ACL 或生产安全验收。

#### 固定镜像目录与打包边界

重新取得 [官方镜像目录固定提交](https://github.com/docker-library/repo-info/blob/c0314bde8d86ef4bdf06678d1dd8634e9afdcb86/repos/postgres/remote/19.0-trixie.md)（Blob `6c4e28de4671640705e961330d751b57cb3349a2`），核对既有 index `sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e`、linux/amd64 manifest `sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e`、配置摘要 `sha256:d4bc84774caeb69f85d1453368c340824392d6ca9bca20ba8594b7f47ffa39e2` 全部一致。目录声明 AMD64 manifest MIME 为 `application/vnd.docker.distribution.manifest.v2+json`；12 个压缩层，逐层大小合计 169873667 字节，与目录总量精确一致。不是本机镜像 ID 或 OCI 原始 manifest 字节的重新取证。AMD64 层按目录原顺序如下：

| 层  | 压缩摘要                                                                  |      字节 |
| --- | ------------------------------------------------------------------------- | --------: |
| 1   | `sha256:40748add9f4f6f944f334cbfc286590d6e93f60fb06f6ee7ffa1b894080ad861` |  29842182 |
| 2   | `sha256:8e4857f35fce73aad47b496a1215535e53afd4569e5da9752fdb36d353e72cd1` |      1323 |
| 3   | `sha256:0f12a37b90bb44ba2571f9c7da1866392a1f332eee16bc005a61f2ef3a12ad85` |   6443052 |
| 4   | `sha256:c1436cf65049ed841d4391597d4bdcf41607103a66053ed0761099afef6d4fb4` |   1258018 |
| 5   | `sha256:a1361b767ece3435b3e26a41b38d9a35f529778e561e75f3b6ef30c00de978ab` |   8203882 |
| 6   | `sha256:84a852dae169d14c1f9a8f525fe3d6e83c12a2af5a5ad93c5a3633050402137c` |   1311678 |
| 7   | `sha256:7fe3468bf416fb7a1659e90a66dc9e6d01de7a848a647e910dd066982b9044b1` |       116 |
| 8   | `sha256:0afa8bd0fe3a1f756353f51a16a54519b0896cc43f56a75b7aa508949d4d6437` |      3142 |
| 9   | `sha256:81b91bcf5b27b56c94859e0036fe12cc71af39b686badf7310e0554cd58f285f` | 122782383 |
| 10  | `sha256:4b2aec9a26463e39f39a97e1e06af0c41c4ae65a78f700e886a8b9879ef74195` |     21604 |
| 11  | `sha256:5545577f5e01590b8a82154edd5ea7a85912da9e352c5dfbaa9ca82902ae6b80` |      6104 |
| 12  | `sha256:d1b64c50365452a183ca76a849593e89bcad9957e39abb72aadda1ecfeef53e9` |       183 |

固定 [Dockerfile](https://github.com/docker-library/postgres/blob/431640c75318610961eabb6417cd3ea8140c643f/19/trixie/Dockerfile)（Blob `abaa075ecc62590ae68ec93e6ab13808b538e39a`）及上述镜像目录均明确 PG_VERSION 为 19.0-2.pgdg13+1，AMD64 安装 trixie-pgdg 二进制包，生成 en_US.utf8，PGDATA 为 /var/lib/postgresql/19/docker。不能仅凭上游 REL_19_0 标签假定该 Debian 包未打补丁或所有生成文件及库与上游一致。实际镜像归档、manifest/config/layer/DiffID 字节、软件包及 PostgreSQL 安装文件仍待独立取得；不得以公开目录替代本机核验。下一步在不启动镜像前提下独立读取实际归档中的 postgres、initdb、postgres.bki、system_functions.sql、system_constraints.sql、system_views.sql、information_schema.sql、snowball_create.sql、plpgsql 控制/安装文件及共享库，并绑定软件包、固定平台配置及文件摘要。实际数据库目录核验随后另行授权，不从受检库自学习金样。

#### pg_proc 初始显式 ACL

固定 PostgreSQL REL_19_0 提交 `5c839a2a08b9b87a349be97371fac6c5a2873b10` 的 [pg_proc.dat](https://github.com/postgres/postgres/blob/5c839a2a08b9b87a349be97371fac6c5a2873b10/src/include/catalog/pg_proc.dat)（Blob `35d7d3c55a8f43e334f0de80a295f482ff5fd975`）中逐记录提取显式 proacl；同时独立按字段出现次数核对，均为 67，OID 互不重复，全部 pg_catalog、owner OID 10。51 个仅 owner、11 个 owner + pg_monitor（3373）、5 个 owner + pg_read_all_stats（3375），合计 83 条直接 EXECUTE 授权；无 PUBLIC 或显式 grant option。依据 [pg_authid.dat](https://github.com/postgres/postgres/blob/5c839a2a08b9b87a349be97371fac6c5a2873b10/src/include/catalog/pg_authid.dat)、[acl.c 第 380—427 行](https://github.com/postgres/postgres/blob/5c839a2a08b9b87a349be97371fac6c5a2873b10/src/backend/utils/adt/acl.c#L380-L427)，省略 grantor 的 BKI ACL 授权来源为 bootstrap superuser OID 10。以下为显式 ACL 源记录全集，不是所有内置函数名册：

|  OID | 函数                                     | 输入类型              | 直接 EXECUTE 授权对象 OID |
| ---: | ---------------------------------------- | --------------------- | ------------------------- |
|  764 | `lo_import`                              | `text`                | 10                        |
|  767 | `lo_import`                              | `text oid`            | 10                        |
|  765 | `lo_export`                              | `oid text`            | 10                        |
| 6230 | `pg_stat_have_stats`                     | `text oid int8`       | 10                        |
| 2274 | `pg_stat_reset`                          | 无                    | 10                        |
| 3775 | `pg_stat_reset_shared`                   | `text`                | 10                        |
| 3776 | `pg_stat_reset_single_table_counters`    | `oid`                 | 10                        |
| 3777 | `pg_stat_reset_single_function_counters` | `oid`                 | 10                        |
| 6387 | `pg_stat_reset_backend_stats`            | `int4`                | 10                        |
| 2307 | `pg_stat_reset_slru`                     | `text`                | 10                        |
| 6170 | `pg_stat_reset_replication_slot`         | `text`                | 10                        |
| 6232 | `pg_stat_reset_subscription_stats`       | `oid`                 | 10                        |
| 3329 | `pg_show_all_file_settings`              | 无                    | 10                        |
| 3401 | `pg_hba_file_rules`                      | 无                    | 10                        |
| 6250 | `pg_ident_file_mappings`                 | 无                    | 10                        |
| 2172 | `pg_backup_start`                        | `text bool`           | 10                        |
| 2739 | `pg_backup_stop`                         | `bool`                | 10                        |
| 3436 | `pg_promote`                             | `bool int4`           | 10                        |
| 2848 | `pg_switch_wal`                          | 无                    | 10                        |
| 6305 | `pg_log_standby_snapshot`                | 无                    | 10                        |
| 3098 | `pg_create_restore_point`                | `text`                | 10                        |
| 3071 | `pg_wal_replay_pause`                    | 无                    | 10                        |
| 3072 | `pg_wal_replay_resume`                   | 无                    | 10                        |
| 2621 | `pg_reload_conf`                         | 无                    | 10                        |
| 2622 | `pg_rotate_logfile`                      | 无                    | 10                        |
| 3800 | `pg_current_logfile`                     | 无                    | 10、3373                  |
| 3801 | `pg_current_logfile`                     | `text`                | 10、3373                  |
| 2623 | `pg_stat_file`                           | `text`                | 10                        |
| 3307 | `pg_stat_file`                           | `text bool`           | 10                        |
| 2624 | `pg_read_file`                           | `text int8 int8`      | 10                        |
| 3293 | `pg_read_file`                           | `text int8 int8 bool` | 10                        |
| 3826 | `pg_read_file`                           | `text`                | 10                        |
| 6208 | `pg_read_file`                           | `text bool`           | 10                        |
| 3827 | `pg_read_binary_file`                    | `text int8 int8`      | 10                        |
| 3295 | `pg_read_binary_file`                    | `text int8 int8 bool` | 10                        |
| 3828 | `pg_read_binary_file`                    | `text`                | 10                        |
| 6209 | `pg_read_binary_file`                    | `text bool`           | 10                        |
| 2625 | `pg_ls_dir`                              | `text`                | 10                        |
| 3297 | `pg_ls_dir`                              | `text bool bool`      | 10                        |
| 5052 | `pg_get_shmem_allocations`               | 无                    | 10、3375                  |
| 4100 | `pg_get_shmem_allocations_numa`          | 无                    | 10、3375                  |
| 6508 | `pg_get_dsm_registry_allocations`        | 无                    | 10、3375                  |
| 2282 | `pg_get_backend_memory_contexts`         | 无                    | 10、3375                  |
| 4543 | `pg_log_backend_memory_contexts`         | `int4`                | 10                        |
| 6003 | `pg_replication_origin_create`           | `text`                | 10                        |
| 6004 | `pg_replication_origin_drop`             | `text`                | 10                        |
| 6005 | `pg_replication_origin_oid`              | `text`                | 10                        |
| 6006 | `pg_replication_origin_session_setup`    | `text int4`           | 10                        |
| 6007 | `pg_replication_origin_session_reset`    | 无                    | 10                        |
| 6008 | `pg_replication_origin_session_is_setup` | 无                    | 10                        |
| 6009 | `pg_replication_origin_session_progress` | `bool`                | 10                        |
| 6010 | `pg_replication_origin_xact_setup`       | `pg_lsn timestamptz`  | 10                        |
| 6011 | `pg_replication_origin_xact_reset`       | 无                    | 10                        |
| 6012 | `pg_replication_origin_advance`          | `text pg_lsn`         | 10                        |
| 6013 | `pg_replication_origin_progress`         | `text bool`           | 10                        |
| 6014 | `pg_show_replication_origin_status`      | 无                    | 10                        |
| 3400 | `pg_config`                              | 无                    | 10                        |
| 3353 | `pg_ls_logdir`                           | 无                    | 10、3373                  |
| 3354 | `pg_ls_waldir`                           | 无                    | 10、3373                  |
| 6400 | `pg_ls_summariesdir`                     | 无                    | 10、3373                  |
| 5031 | `pg_ls_archive_statusdir`                | 无                    | 10、3373                  |
| 5029 | `pg_ls_tmpdir`                           | 无                    | 10、3373                  |
| 5030 | `pg_ls_tmpdir`                           | `oid`                 | 10、3373                  |
| 6270 | `pg_ls_logicalsnapdir`                   | 无                    | 10、3373                  |
| 6271 | `pg_ls_logicalmapdir`                    | 无                    | 10、3373                  |
| 6272 | `pg_ls_replslotdir`                      | `text`                | 10、3373                  |
| 6399 | `pg_get_aios`                            | 无                    | 10、3375                  |

[pg_proc.h](https://github.com/postgres/postgres/blob/5c839a2a08b9b87a349be97371fac6c5a2873b10/src/include/catalog/pg_proc.h#L128-L129) 给出缺省 proacl 为 NULL；[pg_proc.dat](https://github.com/postgres/postgres/blob/5c839a2a08b9b87a349be97371fac6c5a2873b10/src/include/catalog/pg_proc.dat#L12316-L12347) 的 pg_control_system()（OID 3441）、checkpoint、recovery、init 四条控制函数未声明显式 ACL。对于 pg_control_system()，固定源码初始候选为 owner OID 10、原始 proacl NULL、owner/PUBLIC 各一条 EXECUTE（grantor 10、无显式 grant option），且无对应 i 类 pg_init_privs 记录。该推导另外核对 initdb 后续顺序、系统函数/视图/信息 Schema 的授权语句、约束生成器及 snowball 生成器，未发现修改该函数 ACL 的后续路径；仅限已取得固定源文件与项目固定引导（initdb + createdb，无额外授权），不能保证打包后字节一致。安装后控制函数授权另有严格专用契约，禁止把初始 PUBLIC EXECUTE 作为安装后放行依据。

#### information_schema 在 pg_init_privs 初次采集后创建

已确认共享候选 `systemAclSql` 的自比较假设存在源码层面兼容缺口，尚未执行真实 SQL。依据 [initdb.c 第 3121—3146 行](https://github.com/postgres/postgres/blob/5c839a2a08b9b87a349be97371fac6c5a2873b10/src/bin/initdb/initdb.c#L3121-L3146)，顺序是系统视图 → setup_privileges → setup_schema → load_plpgsql。setup_privileges 对已存在的非 NULL ACL 记录 i 类 pg_init_privs；setup_schema 才运行 information_schema.sql。普通授权不会自动补录初始 ACL：[aclchk.c 第 4611—4624 行](https://github.com/postgres/postgres/blob/5c839a2a08b9b87a349be97371fac6c5a2873b10/src/backend/catalog/aclchk.c#L4611-L4624) 的 recordExtensionInitPriv 只在创建扩展或 binary-upgrade 特殊模式记录；information_schema.sql 不处于这两个模式。原 `gateway-trust-db-native-initial-evidence.mjs`（Blob `bb33a286420b90fed1e0b45cdd0f147ebf6e3041`）却对 information_schema 一并使用 COALESCE(i.initprivs, acldefault)，将没有初始记录的对象当作只有默认授权。共享安装后目录入口也引用该 SQL，不能仅修补初始入口或把两阶段控制函数权限混同。

固定 [information_schema.sql](https://github.com/postgres/postgres/blob/5c839a2a08b9b87a349be97371fac6c5a2873b10/src/backend/catalog/information_schema.sql)（Blob `49adf66ba9b291d0084b1d80c1475eff1cdda186`）实际提取 69 个关系声明（65 VIEW、4 TABLE），63 条 GRANT（Schema PUBLIC USAGE 1、关系 PUBLIC SELECT 62，其中 VIEW 59、TABLE 3）。关系声明和授权目标分别无重复、62 个授权目标均唯一对应关系；另外 7 个关系未授 PUBLIC SELECT。下面列出全量关系声明及 PUBLIC SELECT 候选状态：

| 对象                                    | 种类  | PUBLIC SELECT |
| --------------------------------------- | ----- | ------------- |
| `information_schema_catalog_name`       | VIEW  | 有            |
| `applicable_roles`                      | VIEW  | 有            |
| `administrable_role_authorizations`     | VIEW  | 有            |
| `attributes`                            | VIEW  | 有            |
| `character_sets`                        | VIEW  | 有            |
| `check_constraint_routine_usage`        | VIEW  | 有            |
| `check_constraints`                     | VIEW  | 有            |
| `collations`                            | VIEW  | 有            |
| `collation_character_set_applicability` | VIEW  | 有            |
| `column_column_usage`                   | VIEW  | 有            |
| `column_domain_usage`                   | VIEW  | 有            |
| `column_privileges`                     | VIEW  | 有            |
| `column_udt_usage`                      | VIEW  | 有            |
| `columns`                               | VIEW  | 有            |
| `constraint_column_usage`               | VIEW  | 有            |
| `constraint_table_usage`                | VIEW  | 有            |
| `domain_constraints`                    | VIEW  | 有            |
| `domain_udt_usage`                      | VIEW  | 有            |
| `domains`                               | VIEW  | 有            |
| `enabled_roles`                         | VIEW  | 有            |
| `key_column_usage`                      | VIEW  | 有            |
| `parameters`                            | VIEW  | 有            |
| `referential_constraints`               | VIEW  | 有            |
| `role_column_grants`                    | VIEW  | 有            |
| `routine_column_usage`                  | VIEW  | 有            |
| `routine_privileges`                    | VIEW  | 有            |
| `role_routine_grants`                   | VIEW  | 有            |
| `routine_routine_usage`                 | VIEW  | 有            |
| `routine_sequence_usage`                | VIEW  | 有            |
| `routine_table_usage`                   | VIEW  | 有            |
| `routines`                              | VIEW  | 有            |
| `schemata`                              | VIEW  | 有            |
| `sequences`                             | VIEW  | 有            |
| `sql_features`                          | TABLE | 有            |
| `sql_implementation_info`               | TABLE | 有            |
| `sql_parts`                             | TABLE | 无            |
| `sql_sizing`                            | TABLE | 有            |
| `table_constraints`                     | VIEW  | 有            |
| `table_privileges`                      | VIEW  | 有            |
| `role_table_grants`                     | VIEW  | 有            |
| `tables`                                | VIEW  | 有            |
| `transforms`                            | VIEW  | 无            |
| `triggered_update_columns`              | VIEW  | 有            |
| `triggers`                              | VIEW  | 有            |
| `udt_privileges`                        | VIEW  | 有            |
| `role_udt_grants`                       | VIEW  | 有            |
| `usage_privileges`                      | VIEW  | 有            |
| `role_usage_grants`                     | VIEW  | 有            |
| `user_defined_types`                    | VIEW  | 有            |
| `view_column_usage`                     | VIEW  | 有            |
| `view_routine_usage`                    | VIEW  | 有            |
| `view_table_usage`                      | VIEW  | 有            |
| `views`                                 | VIEW  | 有            |
| `data_type_privileges`                  | VIEW  | 有            |
| `element_types`                         | VIEW  | 有            |
| `_pg_foreign_table_columns`             | VIEW  | 无            |
| `column_options`                        | VIEW  | 有            |
| `_pg_foreign_data_wrappers`             | VIEW  | 无            |
| `foreign_data_wrapper_options`          | VIEW  | 有            |
| `foreign_data_wrappers`                 | VIEW  | 有            |
| `_pg_foreign_servers`                   | VIEW  | 无            |
| `foreign_server_options`                | VIEW  | 有            |
| `foreign_servers`                       | VIEW  | 有            |
| `_pg_foreign_tables`                    | VIEW  | 无            |
| `foreign_table_options`                 | VIEW  | 有            |
| `foreign_tables`                        | VIEW  | 有            |
| `_pg_user_mappings`                     | VIEW  | 无            |
| `user_mapping_options`                  | VIEW  | 有            |
| `user_mappings`                         | VIEW  | 有            |

因此在固定源模型中，information_schema Schema 和上述 62 个显式授权关系的当前 ACL 至少各有一条合法 PUBLIC 权限，但 i 类记录缺失；原回退只产生 owner 默认权限。即使数据库完全没有权限篡改，这 63 个对象也构成原双向 EXCEPT ALL 的反例。这里只证明源码逻辑冲突，不宣称实际镜像已产生 63 个错误行或维护者遭遇失败。反过来，若非法修改当前 ACL 及自报初始 ACL 使二者相同，现有自比较也不能独立证明其完整性。

后续候选必须以已审核的对象类别、身份、所有者、原始 ACL 状态、完整展开权限与初始记录状态分别核验；上述 63 个对象仅作为明确的后置初始化授权来源，不得整 Schema 跳过、不以任意现有 ACL 填补基准、不单独按 PUBLIC 权限布尔值或总数判断。对 67 个 BKI 显式 ACL、初始控制函数、information_schema 声明及授权逐项进行缺失、重复、额外、所有者、grantor、grant option、raw NULL/空数组、伪造 initprivs 和前后稳定错误的负向回归。保留原系统对象其余范围与安装后专用控制函数门禁；关系/列、类型、语言、TOAST、完整系统对象身份及 GUC 仍须补齐独立证据。

本批仅源取证和候选修正设计，未逐段重读 AI_MISTAKES 全文，故遵循 AGENTS 不修改代码。未执行正式 Node、TypeScript、Vite+、真实 SQL、Docker 或 PostgreSQL；默认 boundary 预计399、独立 pg20 不变，原始历史88项未复跑。实际镜像、完整系统 ACL、原生 SCRAM/RC25 同连接与回收仍未验收；所有真实准入保持 false。保持原 Draft PR #308，不合并、不启动或写入数据库。

### 11.8.77 系统 ACL 独立源码候选门禁实现

父提交 `e4e4181a9dbdb761846111269fc5810071bcfa50`。按 ADR-0080 §11.8.76 将固定 REL_19_0 67 个显式 proacl 函数（83 条直接 EXECUTE）、information_schema 一个 Schema 与全部69个关系（62个 PUBLIC SELECT、7个未授予），以及初始 pg_control_system() 精确候选名册接入初始和安装后共享 SQL。两个阶段分别核验138/137个对象；按固定名称、类别、函数 OID/输入类型 OID、owner、原始 ACL NULL 状态、完整 grantor/grantee/privilege/grantable 及初始记录 subid/类型/完整授权匹配。只排除进入独立名册核验的对象原通用自比较，列/类型/语言及其余系统对象保留原双向 EXCEPT ALL；安装后控制函数仍由原专用契约核验。额外显式或记录初始 ACL 的 pg_catalog 函数进入独立比较后拒绝，不按权限过滤授权条目；无序名册、稳定错误、伪造初始 ACL 和错误阶段独立验证。仍为上游源码候选，动态关系/Schema OID 不作为固定金样，其他对象完整独立名册与实际指定镜像待核实。

初始控制函数固定 OID3441、空输入签名、owner/PUBLIC EXECUTE、原始 NULL、无对应初始记录；安装后仍执行已批准的原控制函数角色授权契约，不把初始 PUBLIC 权限带入安装后放行。67 个函数原始非 NULL、初始记录恰有一条 subid0/i 且授权精确相等；information_schema Schema 与62个公开关系原始非 NULL，7个未公开关系原始 NULL，均无对应初始记录。关系 owner 八项（INSERT、SELECT、UPDATE、DELETE、TRUNCATE、REFERENCES、TRIGGER、MAINTAIN）来自固定源码 acl.h 的 ACL_ALL_RIGHTS_RELATION；Schema owner CREATE/USAGE，PUBLIC 仅固定 USAGE 或 SELECT。直接授权来源 OID10、无显式 grant option；固定输入类型来自 §11.8.76 对应 pg_type.dat（text25、oid26、int8 20、bool16、int4 23、pg_lsn3220、timestamptz1184）。

共享固定 SELECT 保留单行返回，除原其余对象比较布尔值外，新增独立 ACL JSON 文本，读取实际所有授权及选定对象全部 subid 初始记录，避免按预期过滤，256 Ki 字符上限与原传输预算独立。名册内部固定、返回新副本，不接受外部预期或 SQL。对象及各授权集合双向精确匹配、无序、每项恰好一次；拒绝缺项、重复、额外、字段错误、显式空、稳定错误、同值伪造的当前和初始 ACL、错误阶段及有界结果形状不符。初始同事务双次读取及安装后已有门禁、异常回滚/关闭及原报告字段不变；原始授权不进入报告。

边界：目前只对上述候选对象具备独立精确权限名册，其他系统对象继续自比较，尚不证明完整对象存在性及全部初始授权（包括普通默认函数、列、类型、语言、TOAST 或其他目录对象）；也不证明包内实际文件、真实查询执行、无并发或 GUC 恢复。本批已逐段通读父提交 AI_MISTAKES 全2484行（补读截断段）；新核心及独立回归的最终 Git Blob 与本地逐字节一致。固定源码重新逐项解析和对比 67/67 函数、69/69 关系、62个唯一 PUBLIC SELECT 及 Schema USAGE 一致。Node22.16.0 实际运行新增独立仓库专项6/6（合成目录证据和固定 SQL 字符串检查；524.658863ms，零失败/取消/跳过），两文件 node --check 与 TS5.8.3 strict checkJs 通过；初始/安装后合成 JSON 字节43007/42812，初始 SQL 字节5160，不改变已有查询数、超时、输出预算或驱动权限。新增会话集成用例1项、扩充安装后既有回归，两个入口和测试配置静态核对通过，未运行完整会话/边界套件或固定 Node24/TS6/Vite+、全仓中文/文档检查、真实 SQL、Docker、PG 或 RC25。默认 boundary 预计406（399+7）、独立 pg20 不变，历史88项未复跑。独立镜像基准与全部真实准入保持 false，原 Draft PR 不合并。

### 11.8.78 固定 PostgreSQL 镜像原件采集与软件包来源边界

父提交 `5c52cf1e7671c0198d30068dbfcc057d313c1b69`。已核实 [PGDG 官方软件包目录](https://ftp.postgresql.org/pub/repos/apt/pool/main/p/postgresql-19/) 列有 `postgresql-19_19.0-2.pgdg13+1_amd64.deb`，目录日期 2026-11-20 17:54（原目录未标时区），大小 7728968 字节，与既有固定 Dockerfile 声明的 PG_VERSION 一致；对应 client 包目录大小 2220368 字节。公开目录不是包的 SHA-256、APT 签名、真实安装文件或镜像身份。

协作容器实际 Node 22.16.0，找不到 Docker、skopeo、crane 或 psql；curl 访问 registry-1.docker.io 与 apt.postgresql.org 均为 DNS 无法解析（退出 6、HTTP 000），网页端固定 registry manifest 及确切 .deb/.buildinfo 不能直接读取，二进制下载端口失败。未取得任何镜像或包原始字节；不宣称实际 PostgreSQL 19 安装内容通过。

原 `gateway-trust-db-native-archive.mjs` 的 reviewArchive 绑定 Buildx metadata、实际 inspect 及工具身份；`gateway-trust-db-native-filesystem.mjs` 的 finish 要求两个 workspace node_modules 根存在，不能直接将 PostgreSQL 归档作为成功的工具镜像输入。已有 `reviewNativeToolBaseMetadata` 可供独立原始三件套结构设计参考，但不凭其名称直接签发数据库镜像证据。

**原件采集优先顺序**（只读公共对象，不安装、执行或启动）：

1. 按 [Registry API 2](https://docs.docker.com/reference/api/registry/latest/) 的匿名 pull scope，从固定 library/postgres 仓库获取 §11.8.76 原始索引、平台清单及配置。用原始响应字节计算 SHA-256，不能 JSON 重新序列化；明确唯一 linux/amd64 descriptor、媒体类型、长度和配置身份。
2. 只取该固定平台 manifest 的12个层 Blob，保留原始压缩字节及顺序；逐项与 §11.8.76 固定摘要及长度比对。下载可能经过 HTTPS CDN 重定向，不转发登录凭据，不用 tag、其他平台或重建镜像兜底。原始证据包只包含三个 JSON 与十二个层对象，不包含 Docker 认证 token、宿主环境、任何数据库目录或秘密。独立核对解压 DiffID、完整输入与预算后，才可应用文件系统层。
3. 若仅本机已有固定平台镜像，依据 [Docker image save](https://docs.docker.com/reference/cli/docker/image/save/) 的 --platform（API 1.48+），可独占地使用 `docker image save --platform linux/amd64 --output <新建临时目录内的归档> docker.io/library/postgres@sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e`，不自动 pull、load、create、run 或访问卷。导出原始 tar 不展开到宿主，不重新编码 JSON。导出后独立记录 SHA-256 与字节数。根据 §11.8.22，传统存储可重新生成 manifest、不同存储可能重压缩或省略原始索引；此备用归档不能自动证明全部15个 registry 原始对象。仍须与独立固定 config 的有序 DiffID 逐项匹配并审阅缺失证据。
4. 按完整层顺序复核目录、普通文件、链接、whiteout 和 opaque directory；只做内存或受控离线读取，不把不受信任 TAR 路径直接写到宿主。不以单个含 PostgreSQL 的122782383字节层替代所有层；后续层可能覆盖文件。分别取得 postgres、initdb、postgres.bki、system_functions.sql、system_constraints.sql、system_views.sql、information_schema.sql、snowball_create.sql、plpgsql 控制/安装文件、共享库与包版本证据的实际字节、文件类型、大小及 SHA-256。固定 PGDG 包原件、签名 Packages 记录与实际镜像文件的比较属于独立来源证据，不以 APT 目录大小代替摘要。

保留原生工具归档的构建回执及依赖目录约束，不为官方 PostgreSQL 镜像伪造工具构建回执或修改该门禁。只在实际原件取得后评审独立 PostgreSQL 审核路径；不将受检镜像自报文件或数据库目录用作独立预期。默认 boundary 预计406、独立 pg20 不变，历史88项及正式质量链未复跑。已重新取得当前错误复盘2490行并筛查相关条目，未逐段通读；本批仅取证及文档，不编写或修改仓库代码、测试、配置或依赖。所有真实数据库、启动、写入与生产准入仍关闭，PR #308 保持 Draft。

### 11.8.79 维护者批准的非生产集成验证范围收敛

维护者于 2026-12-12 明确同意收敛验证范围、优先真实 PostgreSQL 集成验证。维护者 Windows 实际执行 `docker image inspect postgres:latest --format '{{json .RepoDigests}}'`，返回 `["postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e"]`，与已锁定 index 完整摘要一致。这是本地 RepoDigest 观察，不是 AMD64 manifest/config 原始字节或实际运行版本的证明；仍使用 §11.8.76 固定 AMD64 manifest（`sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e`），禁止按 latest 启动。

本次批准调整的是验证范围，不是执行许可或安全放行。保持 A9-07c3b2 及 c3c/c3d、c4/c5、d/e/f 原阶段顺序；保留既有实现、离线证据、测试及拒绝门禁。完整 OCI 层/文件/软件包原件自研审核和全量 PostgreSQL 内置系统对象独立 ACL 名册列为延期的专项审计，不再作为开发、准备及经独立授权的非生产真实集成验证的串行前置。不要求维护者导出上传镜像，不再追加原件解析器；不得把延期标为已通过，不从受检库学习独立金样，不伪造完整镜像/ACL 基准或将生产、数据库写入及计划准入置 true。

复用当前 `pnpm run db:prisma8:gateway:host:preflight`（固定 Windows 本机 Docker Runner，仅读取 info/inspect/ls，检查固定 manifest 引用、平台和同名/同项目资源为空并双次复核；不拉取、创建、删除、启动或访问库）。实际预检未取得，不能以 RepoDigest 替代。若固定 manifest 无法在本地解析或资源不为空，停止并诊断，不自动拉取、接管、清理或改锁。

后续真实 Lab 验证必须按顺序完成：固定隔离目标与一次性资源台账、独占 internal 网络/新卷/无宿主端口、独立随机秘密及最小权限；单独授权后受控启动并核验 PG19 实际版本/集群/目标库、同连接 SCRAM、事务与空库；单独授权后使用已批准的十二表基准及原生 Prisma 8 RC25 路径初始化并核验完整业务目录、119 条中文注释、marker、原生严格存储校验、有效角色权限（含 PUBLIC、默认 ACL、跨库权限和系统敏感函数）、允许读取/禁止越权、异常回滚及连接回收；最后才评审同一实际目标的只读十表增量规划。未验证的完整系统 ACL 不影响开展有限非生产实验，但完整性状态继续明确未验证，不得假称 c3b2 总验收或生产安全通过。不得改写正式业务库白名单、调用现有正式初始化入口、使用其他项目容器/卷或连接真实设备。

本节取代 §11.8.78 将完整镜像原件作为后续研发前置的安排，保留原审计边界作为延期记录，不降低 §11.8.1～11.8.4 的实际身份、最小权限、完整业务目录、原生事务及独立授权要求。本次仅核对维护者提供的完整摘要、远端固定候选与现有只读入口；未取得原始 registry 对象、未运行 Docker 宿主预检、数据库、原生 Prisma、正式 Node/Vite+ 或文档质量链。协作环境只有 Node 22.16.0，未找到 Docker、pnpm、vp，Git 克隆因 DNS 失败；未修改代码、测试、配置、依赖或执行入口，不宣告任何新增测试通过。默认 boundary 预计 406，原独立 pg20 与历史 88 项证据不变，PR #308 保持 Draft，待独立操作授权。

### 11.8.80 固定 Index 的 AMD64 本地解析兼容修复

维护者 Windows 宿主预检先报“可信采集宿主查询失败：固定本地镜像”，退出 1。随后同机只读对照：直接 `docker image inspect --format ... docker.io/library/postgres@sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e` 返回 No such image（退出 1）；以 `postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e` 并显式 `--platform linux/amd64` 查询退出 0，Id 与 descriptor.digest 均为固定 AMD64 manifest，媒体类型为 application/vnd.oci.image.manifest.v1+json、size=3251、os=linux、architecture=amd64、版本 annotation=19.0。证明该本地存储未提供可独立解析的子 manifest 仓库引用，但已能通过固定 index 选择目标平台；不等于完整镜像原件或 PostgreSQL 实际运行版本验收。

最小修复：宿主只读 inspect 改用固定 index 引用及显式 AMD64 平台，非镜像 inspect 参数不变；停止态 PostgreSQL 创建同步使用相同固定 index、原有 --platform linux/amd64 和 --pull never。仍严格核验选定平台 manifest Id/描述符或既有传统固定 Config Id 形态，拒绝用 index Id 代替平台身份、摘要/架构/描述符异常及查询失败；不使用 latest、不切换镜像、不重试或拉取。资源独占、双次复核、停止态/运行态容器实际 Image 身份核验、密码、ACL 和全部准入门禁原样保留。真实容器创建的选定镜像身份仍须在独立授权后实测；不能由 inspect 成功推断 create 成功。

协作 Linux Node 22.16.0 使用从本次候选实际提取的 inspect/readImage、固定身份与容器创建参数函数（引导命令采用有限替身）运行独立原生 node:test 6/6，0 失败、取消、跳过（94.570806ms）；两份提取模块 node --check 通过。覆盖真实返回形状、传统 Config、错误平台/摘要/描述符、缺失时无回退及脱敏、非镜像参数保持、固定创建参数及禁止拉取。提取模块 SHA-256 分别为 d57bd745dd78f73f2c7f188ccd3274945f50792982a8cdf523d1aac97c4f40ef 和 490b7501694de9249d06cfe85d1d0bb39ccb970c5f574845933e09f3b505bed3。五份候选 MJS 使用移除 ESM 导入/导出及替换 import.meta.url 的 V8 适配语法解析通过，非完整 Node 模块执行。新增一项宿主回归，扩充原宿主、资源及引导测试断言；未执行完整仓库宿主联合测试、正式 Node24/Vite+、中文或文档门禁、修复后 Windows 宿主预检和真实 Docker/PG19。错误复盘重新获取完整 2490 行并核对 E-187/E-204/E-235 等相关案例，未将历史结果作为本轮实测。

本轮不改依赖、锁文件、业务库、网络/卷隔离或生产权限；不创建、启动、删除资源或操作数据库。按 §11.8.79 继续原 Draft PR #308，全部实际准入保持 false。下一步只需维护者复验 `pnpm run db:prisma8:gateway:host:preflight`；正式宿主回归和质量检查集中执行，不重复原镜像取证或 c3b1。

### 11.8.81 Windows 宿主实际验收及隔离 Lab 首次运行边界

维护者于 2026-12-12 提供修复后 Windows 实际命令 `pnpm run db:prisma8:gateway:host:preflight` 的完整 JSON：version=1、status=GATEWAY_TRUST_HOST_PREFLIGHT_PASS、imageId=imageManifestDigest=sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、imageIdKind=TARGET_DESCRIPTOR、descriptorSize=3251、descriptorMediaType=application/vnd.oci.image.manifest.v1+json、resourcesAbsent=true、preparedHostVerified=false。databaseAccessed、databaseWritten、resourcesCreated、resourcesRemoved、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 全部 false。终端正常返回提示符，未单独打印数值退出码和本机 HEAD，不将日志严格绑定到某 SHA。E-288 实际只读宿主解析阻塞关闭，不再重复取证或预检验收；后续实际创建前的程序内身份复核仍保留。

协作环境实际 Node v22.16.0，仍缺 Docker/pnpm/vp，GitHub 直接 git ls-remote DNS 失败。通过 GitHub 读取并恢复引导模块，git hash-object 与远端 Blob 9d32d38bd33f38d6fa392b84980770f9b27197f5 一致；实际 node --check 及 Node assert 独立三组局部检查退出 0：固定 index+AMD64+--pull never、固定网络与禁止端口/特权等参数；四种非法创建记录拒绝；固定 Bash 脚本 /bin/bash -n 仅解析成功。原 cases 文件本地 Base64 转录失败，Blob 不匹配，未运行该文件，不宣称完整 Node 测试套件通过。上一轮提取函数 6/6 属历史报告，本轮不重复计入实测。正式宿主/边界联合回归、Vite+、中文、文档及真实 Docker 创建/PG19 未执行。

下一可交付范围：一次性本机隔离 Lab 准备及实际空库核验的受控编排。复用 createLocalDockerRunner、preflightGatewayTrustDbHost、createGatewayTrustSecretLease、reserveGatewayTrustDbResources、createStoppedGatewayTrustDbContainer、startGatewayTrustDbContainer、registerGatewayTrustDbInitial；在同一 Node 进程和同一 runner 中保留实际记录，不跨进程序列化恢复，不允许使用任意容器、库、SQL 或口令。目标仅 adui-scada-gateway-trust-postgres、adui-scada-gateway-trust-net、adui-scada-gateway-trust-data、adui_scada_gateway_trust_lab；无宿主端口，随机秘密，固定 SCRAM、实际集群身份、初始目录、回滚与本地关闭。当前 package.json 仅有实际只读 host:preflight CLI，创建和启动仍为内部候选。不得通过临时拼接命令绕过审批或将同进程创建记录持久化冒充有效授权。编排须先明确成功后远端资源生命周期及后续原生阶段衔接，避免单次运行留下无法按现有记录接管的 Lab；失败保留实际现场，禁止自动重试、接管或删除。集中完成编排和定向回归后再安排真实实验。普通继续开发不替代具体实际创建、启动、空库引导及后续业务基准写入授权。正式业务库、其他项目资源、生产准入和十二表原生初始化均不在本次授权范围内。

本轮仅实际预检验收记录、原引导模块局部核验与既有内部入口衔接审查。重新获取当前 AI_MISTAKES 全文 2496 行，未逐段完整重读；因此不修改代码、测试、配置、依赖，不新增可执行入口。未创建、启动、停止、删除 Docker 资源或连接数据库。原 Draft PR #308 保持不合并，准入全部关闭。

### 11.8.82 首次隔离空库真实入口（2026-12-12）

维护者已明确同意首次专用隔离 Lab 的网络、数据卷、容器创建、启动及空库只读核验，不授权业务基准写入、既有资源删除、生产部署或合并。新增 `pnpm run db:prisma8:gateway:lab:empty --confirm-create-start-empty-lab`，仅接受固定确认参数及 Windows，实际 Docker 入口独立于 ready。复用既有固定镜像、宿主预检、随机凭据、登记、创建、引导、SCRAM、初始目录、回滚及传输关闭模块；同一 runner 和进程保持对象身份。引导交接后只在固定容器回环执行 pg_isready，最多六次，只有退出码 1/2 且无输出及执行异常可有限等待；实际认证和初始化不重试。成功必须匹配本次集群/宿主指纹及 23 类空库证据。任何阶段失败停止后续步骤，独立尝试关闭本地附着及释放本地凭据，固定脱敏诊断。成功同样关闭本地附着及释放凭据，不自动停止、删除或接管远端资源，不宣称关闭附着后远端运行态已验证，不持久化可接管的会话记录；首次有限验证结束后保留专用现场，禁止自行重跑。后续十二表原生初始化须在独立授权下设计同进程完整流程及专用资源生命周期，不复用本次已关闭的凭据租约，不直接接管遗留 Lab。实际成功时 clusterInitialized/databaseWritten/databaseAccessed 为 true（只包含新集群引导及目标库创建等），businessSchemaWritten、数据库/计划/写入/生产准入均为 false，inspectorAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession 为 false。

协作环境实测 Node v22.16.0，核心 Blob 340ac5db644bf2b0a002fd0bc83357b8d61ffb56、CLI Blob 8b1d59af006b36407841b93ac16142e282f127a0 本地 git hash-object 与远端候选逐字节一致；两个 node --check 通过；TypeScript 5.8.3 对核心 strict checkJs 通过。基于精确核心及 CLI 的独立替身 Node 探针实际 8/8 通过，覆盖参数/平台拒绝、阶段顺序、同一对象、就绪超时及异常输出、指纹/证据缺失、失败脱敏、两项独立回收、CLI 拒绝。正式新增 cases Blob 0abe13fcf8b5c4298c9c0eba9bfde74f47bd8612 本地传输解码不一致（E-171 同类）而未运行该文件，不将独立探针算作正式仓库测试；新增 cases 已接入原宿主回归脚本及共享配置检查，脚本映射静态核对通过。协作环境无 Docker、psql、pnpm、Vite+，未执行全量正式 Node24、Vite+、中文、文档门禁或真实 Docker/PostgreSQL，不声称实际空库验证通过。

维护者在本机同步当前 Draft 后运行正式宿主回归及配置/中文检查，通过后仅执行一次上述实际命令，返回脱敏报告或失败阶段。成功标记为 GATEWAY_TRUST_EMPTY_LAB_VERIFIED，需实际核验返回结果。PR #308 保持 Draft，原业务基准和后续阶段不变。

### 11.8.83 首次真实隔离空库失败及现场只读诊断（2026-12-12）

维护者 Windows 同步父提交 216b10a 后执行宿主专项 118 项（117 通过、0 失败、1 项 Windows Bash 平台跳过），共享配置 11 个消费端及中文文案 776 个文件通过；首次实际空库入口在“停止态容器创建与核验”阶段退出 1，随后再次运行在“固定宿主预检”阶段退出 1。首次失败发生在启动入口之前，第二次失败可能与首次保留资源有关，尚无现场目录证据，不能认定具体 Docker 失败原因或资源状态；禁止继续重试。

新增固定 Windows 本机只读入口 `pnpm run db:prisma8:gateway:lab:diagnose`，仅通过原 Runner 执行 info、ls、inspect，核对固定容器、网络、卷、创建标签、镜像摘要类别、启动策略及挂载的脱敏观察，复用原停止态快照断言，不恢复原登记或凭据、不生成可启动记录。输出 GATEWAY_TRUST_STOPPED_LAB_DIAGNOSTIC；CONTAINER_ABSENT 表示现场未找到目标容器，CREATE_RESULT_UNKNOWN 不是证明未发生创建；MISMATCH、READ_FAILED 或 METADATA_MATCH_ONLY 均不是原创建证据、数据库身份或准入，后者只表示本次观察目录符合当前比较条件。READ_FAILED 退出 1，其他观察结果退出 0，不表示空库成功。原创建失败只从本模块签发的对象映射 CREATE_PRECHECK、CREATE_COMMAND、CREATE_POSTCHECK；编排仅输出固定白名单，不传播外部错误文本。

协作环境 Node v22.16.0，缺 Docker、pnpm、Vite+，GitHub Git 直连 DNS 失败；从实际远端候选 Blob 提取固定宿主函数及原夹具、执行新增资源测试 6 项及 Lab 编排测试 9 项，V8 适配 15/15，使用密码学摘要、随机数、深比较、计时及 Node 断言替身，未执行真实 CLI 子进程项；五份 MJS 去除 ESM 声明并替换 import.meta.url 后适配语法解析通过，非原生 Node、TypeScript 或 Vite+ 通过。正式宿主专项预计 126 项（原 118 + 新 8），配置、中文、文档及真实只读诊断待本机验证。不重新运行已失败的空库入口。

原固定镜像、资源独占、双次核验、同进程记录、认证及生产/计划/数据库写入准入保持拒绝；不创建、启动、接管、删除资源，不执行 SQL 或 Prisma，不合并原 Draft PR #308。下一步只收集现有现场脱敏诊断，然后针对实际拒绝项修正；现场处置及下一次实际运行须独立授权。

### 11.8.84 固定 Index 容器引用与实际平台描述符绑定（2026-12-12）

维护者 Windows 同步 70b89d7 后执行固定 `pnpm run db:prisma8:gateway:lab:diagnose`，实际退出 0，返回 MISMATCH / CONTAINER_IDENTITY_OR_STATE。同名及项目容器各 1、网络及卷各 1；volumeReferencesMatch、creationLabelsMatch、neverStarted、bootstrapMatches、securityOptionsMatch、tmpfsMatches、dataMountMatches 均 true。本地 imageIdKind=TARGET_DESCRIPTOR，容器 .Image=INDEX_DIGEST，实际 ImageManifestDescriptor=TARGET_DESCRIPTOR，原直接比较结果 containerImageMatches=false。六项准入及资源创建/删除、数据库访问/写入均 false。此为实际现场只读观察，证明原直接摘要等式拒绝已创建且从未启动的目标容器；不证明其余完整停止态断言均通过，也不证明可接管、空卷内容或实际数据库。E-289 诊断入口实机有效，首次创建后核验的已知身份不兼容定位完成。

最小兼容修复：在同一次固定容器 inspect 投影中读取 .ImageManifestDescriptor，沿用原本地 linux/amd64 平台及固定镜像摘要核验。传统 CONFIG_DIGEST 模式仍仅接受固定 config 摘要、无描述符；TARGET_DESCRIPTOR 模式仅允许容器 .Image 为固定 index 或固定平台 manifest，同时强制实际描述符 digest 等于锁定 AMD64 manifest，size 与本地已核验描述符一致且为正安全整数，mediaType 与本地一致且属于允许的 manifest 类型；若提供 platform，必须为 linux/amd64。仅索引、描述符缺失、错误摘要/大小/类型/架构、其他镜像引用均拒绝。原停止态、运行态、双容器数据库宿主核验及旧准备态宿主核验共享该判定；原始引用及描述符留在快照指纹内，单库启动前后保持一致，双容器交接原完整比较也拒绝该漂移。只读诊断新增 containerImageIdentityVerified，保留 containerImageMatches 表示原始值严格相等，固定 Index 表示下后者 false 并非单独拒绝原因；不再分两次读取容器描述符。不得以现场自报身份恢复原登记、凭据或签发启动准入。

本轮 Node v22.16.0 独立原生探针 7/7（0 失败、0 跳过），仅对从候选提取的 matchesContainerImage 函数及固定摘要运行，函数源码 1166 字符、FNV-1a 7327151e 一致，不是完整仓库测试。实际四份候选 MJS 适配语法解析通过；提取固定宿主函数并使用原资源/宿主/双容器测试夹具，V8 适配 41/41（含新增 6 项），密码学、Node 断言、附着及子进程为替身。正式宿主专项预计 132 项（126 + 6），Windows 正式 Node、Vite+、中文、文档及实际诊断复验待执行。协作无 Docker、pnpm、Vite+，不宣称实际镜像全量验证或真实数据库通过。

现有专用容器、网络、数据卷均保留，不执行删除、停止、启动、创建、接管、SQL 或 Prisma；旧一次性进程登记不可恢复，不能直接启动现有容器。更新后先运行原固定只读诊断，检查 containerImageIdentityVerified=true 与完整快照是否返回 METADATA_MATCH_ONLY；如仍不匹配，保留现场继续定位。即使只读匹配，也须另行明确授权并设计固定资源精确处置及新一轮同进程 Lab，禁止自动清理或重试。原路线不变，所有业务/生产准入关闭，PR #308 保持 Draft。

### 11.8.85 镜像身份实机复验与专用停止态现场独立处置（2026-12-12）

维护者 Windows 同步 42e0bfb8 后执行 `pnpm run db:prisma8:gateway:lab:diagnose`，退出码 0，实际返回 GATEWAY_TRUST_STOPPED_LAB_DIAGNOSTIC、METADATA_MATCH_ONLY、rejectedCheck=NONE、containerImageIdentityVerified=true、containerImageMatches=false、localImageKind=TARGET_DESCRIPTOR、containerImageKind=INDEX_DIGEST、containerManifestKind=TARGET_DESCRIPTOR。固定容器、网络、卷各 1，创建标签、独占卷引用、neverStarted、引导命令、安全选项、tmpfs 和数据挂载均匹配；访问、写入、资源变更、恢复记录、启动及生产准入均 false。E-290 镜像身份兼容问题的实际只读复验通过，不再重复镜像取证；这不是空卷内容、数据库启动、SCRAM、业务基准或生产安全验收。

新增独立维护处置入口 `pnpm run db:prisma8:gateway:lab:cleanup --confirm-delete-disposable-stopped-lab`。维护者执行该命令须明确确认仅这三个专用资源可丢弃，特别是 adui-scada-gateway-trust-data 的内容无需保留；不得仅凭 neverStarted 或元数据推断数据卷为空。关闭其他可能操作这些资源的进程，确保 Docker 独占维护窗口。真实入口仍仅 Windows 本机 Docker Desktop、固定目标及唯一明确参数，独立于 ready 与空库入口。复用原诊断的完整停止态快照，私有保存本次观察对象、删除前再次核对，不恢复旧创建登记或凭据；依次使用非强制 container rm 完整 ID、volume rm 固定名称、network rm 完整 ID。每次删除后检查项目及创建标签、同名资源、独占卷引用、网络成员、剩余卷和网络身份；漂移、失败或结果未知立即停止并保留剩余资源，不重试、强制删除、prune、停止容器或自动启动新实验。最终要求原标签全部消失及原新建前预检通过，才返回 GATEWAY_TRUST_STOPPED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true，其余数据库及生产准入仍 false。Docker inspect 与删除不是原子操作，卷删除不可恢复；不抵御同宿主高权限操作者并发替换，不支持运行过、部分残留或不匹配资源的自动清理。

最终候选两份 MJS 适配语法解析通过；提取实际候选宿主函数和原资源夹具，V8 适配 21/21（新增处置 6 项），Node 密码学及断言为替身。覆盖缺少确认、全流程精确处置、已启动或身份漂移、逐项删除失败、外部引用、卷/网络身份及最终残留。另扩展原真实 CLI 子进程参数拒绝用例（本轮未运行），脚本和共享配置静态映射一致，默认宿主专项预计 138 项（原 132 + 6）。协作环境 Node v22.16.0，缺 Docker、pnpm、Vite+；未执行完整正式 Node、Vite+、中文、文档门禁或真实 Docker 处置。已获取 AI_MISTAKES 全文并核对相关历史约束，未逐段完整重读。

维护者同意继续原阶段；先集中执行 `pnpm run test:gateway:trust:host`、`pnpm run config:check`、`pnpm run messages:check`、`vp check`、`pnpm run docs:check`。全部通过并明确确认专用卷可删除后，仅执行上述独立处置一次，核对其退出 0 与删除/无残留字段；随后由维护者明确执行一次原 `pnpm run db:prisma8:gateway:lab:empty --confirm-create-start-empty-lab`，使用新的同进程创建记录与凭据，保留原有失败门禁及新实验现场。禁止直接恢复原容器、自动重试、运行十二表基准或连接正式库。PR #308 保持 Draft，原路线与依赖、锁文件不变；实际处置及空库验证尚未执行，不视为已授权合并。

### 11.8.86 正式宿主专项通过与格式后质量门禁修复（2026-12-12）

维护者 Windows 在 53cb6dff 及格式提交 511b1e16 上两次完成宿主专项 138 项（137 通过、1 项 Windows Bash 平台跳过、0 失败），共享配置 11 个消费端通过。首次中文检查 776 个文件通过，随后 Vite+ 报 106 个文件格式问题；维护者执行 vp check --fix，740 个受检文件零错误、4 警告，并推送 106 文件格式提交 511b1e164a891b3d43944a98f66e82ce87951d75。再次验收在中文检查报告 8 处 JSDoc 缺少中文后中止，未执行 docs:check、专用资源删除或新空库实验。未将格式提交说明视为零警告或全部验收。

最小修复：三份原生测试的 JSDoc 类型断言补充中文解释，避免格式器将双重断言分行后触发既有中文检查；删去未使用 expectedFailure，边界测试保留 close 参数并按既有约定命名为 _role。两个归档路径控制字符正则改为 E-242 已用的 charCodeAt 逐码元拒绝 0～31、127，原绝对路径、固定目录及文件名、扫描器命令和输出容量规则不变，不关闭 Lint 或调整中文检查。新增两项定向测试，穷举全部 33 个 ASCII 控制字符，分别验证容量降级及扫描器调用前拒绝；保留合法空格路径。

协作 Node v22.16.0 独立探针 4/4，通过固定候选提取的控制字符函数及 Docker 容量函数 FNV-1a 指纹核对（90e24e3e、bb02d739），使用实际 node:path、全部 65536 个 UTF-16 码元及 Windows/POSIX 路径语法，零失败。候选八份 MJS 移除 ESM 声明后的 V8 语法解析通过；按原中文检查规则在八份源码上复现原 8 处失败、修复后 0 处，原风险入口路径前置检查片段拒绝 33/33 控制字符且接受合法空格路径（路径替身，未执行扫描）。Git 直连 DNS 失败，协作无 pnpm、Vite+、Docker，未运行正式全仓质量链、SDK 原件测试或真实资源操作；已重新取得 AI_MISTAKES 全文并审阅相关复盘，未逐段完整重读。

正式验收先执行 vp check --fix，再检查中文文案、Vite+ 零警告、共享配置及文档，定向验证两处路径守卫；保留既有 511b1e16 的宿主专项证据（本批未改变宿主编排、身份和认证逻辑，最终全量验收仍待实际执行）。通过后由维护者明确确认专用数据卷可丢弃，再执行已有 lab:cleanup 和一次 lab:empty；任何失败保留现场，不重试、不接管、不执行十二表初始化。PR #308 继续 Draft，不合并，不改变依赖、路线或生产准入。

### 11.8.87 真实空库验收及后续同进程生命周期边界（2026-12-12）

维护者 Windows 从 511b1e16 快进至 b9603c2cc9be214e33eb84a73f7fe591ea6084d6 后执行集中验收。vp check --fix 后 messages:check 776 个自有文件通过；vp check 929 个文件格式正确、740 个受检文件零警告/Lint/类型错误；config:check 11 个 TSConfig 消费端通过；两份路径安全及原生镜像风险专项 26/26，零失败、取消、跳过（95.4449ms），覆盖全部 33 个 ASCII 控制字符拒绝；docs:check 114 份 Markdown 通过，git diff --check 通过。git status --short 仍显示 scripts/gateway-trust-db-native-package-patch.cases.mjs 有本机修改，未提供差异原文或格式提交；以上质量证据绑定格式化后的实际工作区，不冒称远端 HEAD 逐字节一致或该测试文件已执行完整边界专项。既有宿主专项 137 通过、1 平台跳过、0 失败不重复计数；E-291 的中文与 Lint 阻塞在本机工作区关闭。

维护者输入 DELETE-LAB 后实际执行原固定停止态专用资源处置，返回 GATEWAY_TRUST_STOPPED_LAB_REMOVED：resourcesAbsent、containerRemoved、volumeRemoved、networkRemoved、resourcesRemoved 均为 true，databaseAccessed、databaseWritten、resourcesCreated 及全部准入为 false。随后一次独立 lab:empty 实际退出 0，返回 GATEWAY_TRUST_EMPTY_LAB_VERIFIED：resourcesCreated、resourcesRetained、clusterInitialized、databaseWritten、databaseAccessed、ownerScramVerified、initialClusterCatalogChecked、hbaFileChecked、initialSchemasChecked、initialPublicAclChecked、initialLocaleChecked、transactionRolledBack、transportClosed、localAttachmentClosed、hostSecretLeaseReleased 均为 true，checkedEmptyCategories=23。databaseWritten=true 指本次专用 PostgreSQL 集群引导而非业务写入；businessSchemaWritten=false。remoteRuntimeAfterDetachVerified、reusableSession、inspectorAuthenticated、databaseBackendsReclaimed、baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。HBA 文件核验不是完整生效策略证明，本地关闭及秘密释放不是远端进程、数据库后端或资源回收证明。按实际证据完成有限真实空库验收，不宣告 A9-07c3b2 整体通过。

源码核对：runGatewayTrustEmptyLab 在返回报告前独立关闭本地附着和释放秘密租约；registerGatewayTrustDbInitial 与 verifyRegisteredGatewayTrustDbInitial 使用本进程 WeakMap/WeakSet 绑定原 Runner 和运行态登记，refreshGatewayTrustDbInitial 仅支持仍有效的原单数据库容器阶段。上次报告、集群标识、容器 ID 或指纹均不是新进程连接凭据，不可重新登记、接管或恢复已关闭的租约。当前返回 resourcesRetained=true 且未核验脱离附着后的远端运行态，保留新现场，不推断其运行或停止状态；既有 lab:cleanup 仅允许精确核验从未启动的停止态现场，不得用于本次已初始化集群，不重复执行 lab:empty、自动停止/删除、重置口令或扩大 HBA。

下一研发项限定在原 A9-07c3b2、§11.8.79 的非生产范围：先设计并实现针对已运行过的专用 Lab 的独立只读状态诊断及经维护者明确批准的精确退役流程，先区分运行、退出、部分残留、外部引用和未知状态，不恢复旧记录；确认退役范围和新一次性实验授权前不调用任何破坏性命令。后续以新的同进程资源登记、独立秘密租约和固定镜像身份装配双容器；原宿主 prepareGatewayTrustDbDualStoppedPlan 消费单库停止态登记，requestGatewayTrustDbDualStoppedCreation 与 startGatewayTrustDbDualNativeProbe 当前审批分支固定拒绝，native-entry 只是固定握手探针，不读取秘密或连接数据库。不得绕过审批、把握手探针当作认证或从已保留的单容器现场直接拼接工具。先在不访问真实数据库的候选中打通一次性编排、真实工具身份及固定输入/回收证据，保留独立启动与操作门禁，再按原路线评审原生只读控制会话及初始目录/ACL、RC25 十二表 45 项空库预览（不等同离线 46 项）、严格验证、安装角色和检查角色、119 条中文注释、业务目录、marker、最小 ACL、回滚及后端回收。实际十二表初始化、授权及后续写入须分别取得明确操作许可，生产/写入/计划准入持续拒绝。完整镜像原件与全量内置系统 ACL 专项仍按 §11.8.79 延期，不重做已通过的宿主和空库证据，也不标记延期审计为通过。

本轮只记录维护者日志、核对实际远端实现并锁定下一研发边界；重新取得错误复盘全文并筛查相关条目，未逐段完整重读，按 AGENTS.md 未修改代码、测试、配置、依赖或锁文件。协作未执行新的正式质量链、Docker 或 SQL，不声称本次文档提交已通过本机检查。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.88 保留现场独立只读诊断（2026-12-12）

新增 `pnpm run db:prisma8:gateway:lab:diagnose-retained`，仅允许 Windows 本机 Docker Desktop 已有受限 Runner 的 info、list、inspect 读取，精确命令行参数，不纳入 ready 自动执行。复用原固定项目、创建标签、资源独占、实际 AMD64 镜像身份、引导命令、权限、网络及数据卷核验；内部快照明确区分 created、running、exited，运行/退出均要求可解析且非零的启动时间，退出态要求网络无活动成员。双次复核、拒绝同名工具及外部引用。原停止态处置仍要求从未启动，新诊断不向处置提供私有快照。

报告 `GATEWAY_TRUST_RETAINED_LAB_DIAGNOSTIC` 区分 METADATA_MATCH_ONLY、RESOURCES_ABSENT、MISMATCH、READ_FAILED；容器状态为 CREATED、RUNNING、EXITED、OTHER 或 UNKNOWN，仅是元数据观察，漂移时不证明当前状态。读取失败退出 1，其余结构化诊断退出 0，不得将退出 0 或 METADATA_MATCH_ONLY 当作退役、集群身份或连接许可。完整无残留需要固定名称及项目标签重复核对；部分残留、未知状态、隔离漂移或读取失败保留现场。报告不输出口令、宿主路径、原始容器/网络 ID 或未知外部错误原文；不恢复旧登记、秘密租约或会话，retirementAdmitted、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、数据库访问/写入、资源创建/删除及既有全部准入字段保持 false。

协作环境以远端候选精确宿主核心、引导常量、资源夹具及新增测试原文进行 V8 适配执行，新增 5/5 通过；覆盖两类镜像存储及三态、空现场/部分残留/同名工具/项目额外资源、异常容器状态、外部卷引用、网络成员及权限挂载漂移、两次观察变化和读取失败，并验证旧处置拒绝已启动现场。使用深等、摘要、随机字节、断言、Docker 等替身，不是 Node 原生完整测试。静态核对注册快照调用、CLI 分支、JSON 脚本及共享配置断言；旧 CLI 非法参数测试扩充但未实际运行。新增后完整宿主专项预计 143 项，原平台跳过项保留。已逐段通读当前 AI_MISTAKES 全文 2524 行。协作无 pnpm、Vite+、Docker，完整 Node/Vite+/中文/共享配置/文档门禁及真实诊断待维护者本机执行。上轮本机未提交格式差异保持不动。

通过本机质量链后，仅执行一次新只读入口并回传脱敏 JSON；仍不执行原 lab:cleanup、lab:empty，不停止、删除、接管或重启现有资源，不读数据库秘密或执行 SQL。取得实际状态证据后再设计并单独授权已使用专用现场精确退役及新同进程双容器编排；原阶段、依赖/锁文件、镜像固定身份、十二表基准及所有生产/计划/写入门禁不变，原 PR #308 保持 Draft。

#### 11.8.89 已使用实验现场独立停止候选（2026-12-12）

维护者 Windows 从 b9603c2c 快进至 afe92f85 后执行正式增量验收：宿主专项 143 项，142 通过、1 个既有 Windows Bash 平台跳过、零失败/取消/todo（15856.4948ms），新增保留现场诊断五项通过；中文文案 776 文件、Vite+ 929 格式文件及 740 受检文件零警告/Lint/类型错误、共享配置 11 个消费端、114 份 Markdown、Git 差异检查通过。实际独立只读诊断返回 GATEWAY_TRUST_RETAINED_LAB_DIAGNOSTIC、containerState=RUNNING、METADATA_MATCH_ONLY、rejectedCheck=NONE、containerImageIdentityVerified=true、neverStarted=false、容器/网络/卷各一且创建标签、独占引用、固定引导、安全选项及挂载匹配，退出码 0；原始容器引用与本地 Id 不等是已确认的固定索引/平台描述符合法形态。所有认证、集群身份、后端回收、会话复用、退役及实际操作准入仍 false。随后维护者提交并推送 a1e796e9ed8296186b7cf051ad19f33fc9598ba9；远端三文件 diff 仅排版，包含此前未提交的原生包补丁测试格式差异。不将该日志扩展为完整 boundary 套件或数据库后端实测。

新增 `pnpm run db:prisma8:gateway:lab:stop:plan` 只读核对固定 RUNNING 现场。私有元数据快照在既有独占资源、固定镜像、命令、隔离、挂载门禁上，追加同次容器 Id、状态、实际正 PID、启动时间、未结束时间、退出码、OOM 和错误为空等固定字段的独立两次复核；禁止同名工具或漂移。SHA-256 stopFingerprint 绑定用途版本、完整快照及当前进程代次，仅供维护者确认目标，不是数据库身份或操作授权。公开原诊断不返回私有快照，既有仅从未启动的 lab:cleanup 限制不变。独立停止入口 `pnpm run db:prisma8:gateway:lab:stop` 仅接受精确 `--confirm-stop-retained-lab` 及本次实际摘要；未获明确实际停止许可不执行，不能根据上次报告或摘要恢复登记。

停止编排再次读取并核对摘要后，仅对核验的完整容器 Id 发送一次 `docker container kill --signal SIGINT`，按 Docker 官方 CLI 的显式信号语义和 PostgreSQL 19 的 Fast Shutdown 语义设计（https://docs.docker.com/reference/cli/docker/container/kill/ ，https://www.postgresql.org/docs/19/server-shutdown.html）；可能中断活跃事务、写入内部持久化状态。仅一次 `docker container wait`（https://docs.docker.com/reference/cli/docker/container/wait/），沿用 30 秒单命令预算，要求返回唯一零退出码，再独立双次复核 EXITED、PID=0、退出码 0、非 OOM、无状态错误、同一启动代次、合法结束时间，固定镜像/容器/卷/网络身份与数据挂载不变，仅允许已复核的运行状态和网络端点、非持久挂载表示变化。资源全部保留；不执行 Docker 默认 SIGKILL 或超时升级、不发第二个信号、不执行 SQL、读取口令或删除资源。任何失败脱敏、非零退出、保留现场并停止编排；跨进程的人工重复调用和外部并发操作不由指纹原子阻断，必须独占本机 Docker 且失败后禁止重跑停止命令，改用只读诊断。成功仅证明同次容器退出元数据，不独立证明 PID1 的实际二进制、PostgreSQL 内部事务回收/磁盘内容、集群身份或清洁检查点；databaseWritten=false 指本入口未执行 SQL 写入，postgresMayFlushData=true 明确保留可能的数据库关闭内部写入。退役删除、原生工具双容器、业务初始化及计划/数据库写入/生产准入保持关闭。

本轮协作 Linux Node.js 22.16.0 实际从候选恢复独立停止核心 7900 UTF-8 字节（FNV-1a 1b322208，与远端提取一致），执行 node --check 及真实 Node 原生探针 8/8（111.960374ms，零失败、取消、跳过），使用 Node crypto、assert/strict、util 和受限宿主替身，验证稳定 SHA-256 与 PID 变化、拒绝非法参数/旧摘要、单次 SIGINT 与等待、非预期信号输出/等待结果、后置进程/资源漂移及生命周期复验。实际远端候选宿主和资源夹具原文的 V8 适配回归 13/13（原保留诊断 5 项+新增停止 8 项），摘要、随机字节、Node 断言和 Docker 使用适配替身，不是完整 Node ESM 执行。四份 MJS 适配语法解析通过：首次解析遇原有 import.meta 非模块语法限制，替换适配器中的 import.meta 后通过，未修改仓库 ESM；不计正式语法验收。JSON 解析、两个脚本及共享配置精确断言核对通过，原 ready 和宿主测试入口逐字不变，真实入口不进入默认链。当前错误复盘全文重新获取（2524 行，同上一轮版本），结合前轮全文与相关 E-222/E-224/E-241/E-289/E-290/E-291 核对，未逐段重新通读；协作缺固定 pnpm/Vite+、Docker 且 GitHub Git 直连 DNS 失败，未执行正式全仓 Node/TS/Vite+/中文/文档质量链、真实只读计划、停止或数据库操作。宿主正式增量预计 151 项（143+8），保留 1 项平台跳过，须以维护者实际日志为准。

维护者下一步仅执行定向质量验收和新只读停止计划，回传脱敏 JSON（不回传容器原始标识或秘密）。当前继续保留运行现场，不执行 stop、旧 cleanup、lab:empty 或任何删除/启动、SQL 操作；取得实际 stopFingerprint 后，停止本次专用运行 Lab 仍需独立明确许可。后续在实际同次零退出及资源保留证据基础上另行设计并明确授权已初始化专用卷精确退役；不得自动清理、重启、创建新库或改变原路线、依赖、锁文件及所有准入门禁。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.90 独立停止计划实际验收及单次停止边界（2026-12-12）

维护者 Windows 从 a1e796e9 快进至 d6dbcac67e0f43cbcc71807ea5a6f0d234cc9527 后先格式化，再完成中文文案 776 文件、Vite+ 929 格式文件及 740 受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、正式宿主专项 151 项（150 通过、1 个既有 Windows Bash 平台跳过、零失败/取消/todo，15897.2012ms）、114 份 Markdown 及 Git 差异检查。新增停止编排八项均实际通过。维护者随后提交并推送 ceeb2950a9ed526ef7d82f5601647a463a2c6af7；已核对远端两份 MJS 差异，仅 CLI 布尔表达式与测试调用排版调整（10 行新增、2 行删除），未发现逻辑或断言改变。上述证据对应格式化后的实际工作区，不冒称最终提交后再次运行完整质量链或关闭全部数据库专项。

真实 `pnpm run db:prisma8:gateway:lab:stop:plan` 返回 GATEWAY_TRUST_RETAINED_STOP_PLAN、containerState=RUNNING、diagnosticOnly=true、resourcesRetained=true，退出码 0。固定 TARGET_DESCRIPTOR 平台描述符 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、3251 字节、OCI Manifest 媒体类型与原身份一致；stopFingerprint 为本次实际生成的合法 64 位小写十六进制 SHA-256，完整值保留于维护者原始日志，不写入仓库。stopAdmitted、retirementAdmitted、containerStopped、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、数据库访问/写入、资源创建/删除及既有全部准入均 false。只读停止计划验收关闭，不代表实际停止、远端数据库后端回收、完整退役或业务准入通过。

维护者在提供上述实际验收日志和停止计划后回复“同意，继续”；本轮将其限定为继续当前专用 Lab 的单次受控停止，不扩展为数据卷删除、其他容器操作、新建或业务初始化授权。由维护者在本机独占 Docker 环境，核对专用实验允许中断后，以原计划摘要和固定 `--confirm-stop-retained-lab` 参数执行既有 `pnpm run db:prisma8:gateway:lab:stop` 一次。不得使用自动生成的新摘要替换原确认目标；若当前快照与原摘要不符、发送信号结果未知、等待非零/超时或退出后复核失败，保留现场，不重试停止、不升级信号、不清理，仅独立只读诊断并回传结果。成功需实际返回 GATEWAY_TRUST_RETAINED_LAB_STOPPED、EXITED、containerExitCode=0、containerStopped=true、fastShutdownSignalSent=true、exitMetadataVerified=true、resourcesRetained=true、resourcesRemoved=false、postgresMayFlushData=true，所有退役及既有数据库/生产准入仍 false。仍不证明 PostgreSQL 内部事务回收或清洁检查点。当前不执行旧 lab:cleanup 或 lab:empty；取得实际退出证据后另行设计并明确授权已初始化专用资源精确退役，再按原顺序推进同进程双容器和原生基准。

本批仅同步维护者实测证据、审查远端格式提交及现有停止入口，未修改代码、测试、配置、依赖或锁文件，不重复正式测试、镜像取证或实际空库实验；协作环境未连接维护者本机 Docker、未发送任何停止信号、未访问数据库、未创建或删除资源。新增文档尚待静态文档检查。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.91 受控停止实机验收及已初始化现场精确退役候选（2026-12-12）

维护者 Windows 从 ceeb2950 快进至 e3441f4807385d214e790b8289387c04b8de6ae1，114 份 Markdown 静态检查通过；以此前真实计划原摘要执行一次固定 stop 入口，实际退出码 0，返回 GATEWAY_TRUST_RETAINED_LAB_STOPPED、containerState=EXITED、containerStopped=true、containerExitCode=0、fastShutdownSignalSent=true、exitMetadataVerified=true、resourcesRetained=true、postgresMayFlushData=true。固定平台描述符仍为原 TARGET_DESCRIPTOR、3251 字节。resourcesRemoved、databaseAccessed、databaseWritten、resourcesCreated、retirementAdmitted、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。关闭本次实际受控停止专项，不据此宣告 PostgreSQL 内部事务、清洁检查点、集群身份或磁盘内容验收通过；停止可能刷新数据。保留原 151 项正式宿主（150 通过、1 平台跳过、0 失败）和零警告质量证据，不重复停止或空库实验。

新增独立 `pnpm run db:prisma8:gateway:lab:retire:plan`，只读取现有专用 EXITED 零退出现场。复用 readRetainedRetirementSnapshot 的完整固定镜像、容器、独占网络/卷、创建标签、权限/命令/挂载、同次启动及结束时间、PID=0、非 OOM、无状态错误及双次复核；拒绝 CREATED、RUNNING、其他状态、外部引用、未知或漂移现场。新 retirementFingerprint 使用独立 GATEWAY_TRUST_RETAINED_RETIREMENT_V1 用途及完整当前退出快照 SHA-256，不接受此前 stopFingerprint，报告不返回原始 ID、路径或口令。该摘要绑定本次重新观察的现场而不是历史停止报告的签名证明；dataVolumeDeletionRequired=true、dataVolumeContentVerified=false、retirementAdmitted=false，不证明卷内无数据或可自动删除。

独立 `pnpm run db:prisma8:gateway:lab:retire` 只接受精确 `--confirm-delete-disposable-retained-lab` 加实际退役摘要。重新核验完整退出现场和摘要后，固定顺序单次删除完整容器 ID、专用卷名、完整网络 ID；不使用 force、prune、compose down、自动重试或其他容器/镜像操作。每次删除后复用原 reserveSnapshot 的项目和创建标签名册、卷引用、固定镜像和网络隔离核验，确认剩余卷身份、空活动网络成员、网络身份及同名原生工具不存在后才继续。最后执行宿主只读预检、原镜像身份、同名工具、原创建标签及固定资源名册复核；仅全部满足才报告 GATEWAY_TRUST_RETAINED_LAB_REMOVED、retirementCompleted=true、resourcesAbsent=true、resourcesRemoved=true、三项删除与 imageRetained=true。失败只报告固定阶段，保留剩余现场，禁止重新发出删除命令；不恢复旧会话、读取卷内容、SQL、创建或启动资源。Docker 卷按名称删除，重复读取不是原子锁或安全擦除证明，必须独占本机 Docker，确认已初始化专用数据卷永久删除且无需备份；跨进程竞争或外部管理员行为不由摘要防止。原从未启动的 lab:cleanup 函数逐字保持，退役及计划不纳入 ready；所有数据库、启动、业务写入和生产准入继续拒绝。

协作对远端候选原文、原资源/停止/旧清理夹具和新增用例进行 V8 适配执行，27/27（新增退役 8、保留诊断 5、停止 8、旧清理 6），使用摘要/随机字节/深等/Node 断言及 Docker 替身，不是完整 Node ESM 或真实 Docker；覆盖两种镜像存储、稳定摘要与结束代次、错误确认和旧停止摘要、异常退出/状态/卷、唯一删除顺序、删除失败或结果未知、外部引用、同名工具、网络漂移及最终残留。四份候选 MJS 移除模块声明并替换 import.meta 后适配语法解析通过；package JSON 解析及两条共享配置断言核对通过，原 ready、宿主专项脚本和旧处置函数逐字不变。实际协作 Node v22.16.0 可用但 GitHub Git 直连 DNS 失败，无固定 pnpm、Vite+ 和 Docker；本轮未运行完整原生 Node、Vite+/中文/共享配置/文档质量链或任何真实退役操作。AI_MISTAKES 重新读取全文 2526 行、358746 字符，按全部 285 段程序筛查并定向复核资源回收/漂移相关案例及 JSDoc、共享脚本约束；未人工逐行完整通读，不宣称完成该层级的复核。正式宿主预计 159 项（151+8），保留 1 项平台跳过，以维护者实际日志为准。

本轮仅批准代码候选、正式质量复验及实际只读退役计划；不将维护者“同意，继续”扩大为已初始化卷永久删除授权。质量门禁通过后只执行 retire:plan，取得实际 retirementFingerprint 及脱敏报告再明确确认删除；不执行 retire、旧 lab:cleanup、lab:empty 或任何停止、启动、SQL、强制清理。取得实际退役无残留证据后，按原路线推进新同进程双容器编排，原生工具身份、十二表初始化、角色与 ACL、事务及各级准入分别评审。PR #308 保持 Draft、Assignee adui-dev，不合并，不改变依赖或锁文件。

#### 11.8.92 独立退役实机验收关闭及新同进程双容器编排边界（2026-12-12）

维护者 Windows 从 e3441f48 快进至 3d1deff34e187e9c74ebea539a23c0350787509c，先格式化再完成正式宿主专项 159 项（158 通过、1 个既有 Windows Bash 平台跳过、零失败/取消/todo，15853.2787ms），新增退役八项均通过；中文文案 776 文件、Vite+ 929 个格式文件/740 个受检文件零警告/Lint/类型错误、共享配置 11 个消费端、114 份 Markdown、Git 差异检查通过。维护者随后推送 de003c1f36b9c48104b874c1e94dc836931f5941，已核对两份测试文件差异（10 行新增、6 行删除），仅数组与条件表达式排版，未发现逻辑或断言变化。上述证据对应格式化工作区，不声称最终提交后重复正式质量链。

实际 `pnpm run db:prisma8:gateway:lab:retire:plan` 返回 GATEWAY_TRUST_RETAINED_RETIREMENT_PLAN、EXITED、containerExitCode=0、exitMetadataVerified=true、diagnosticOnly=true、resourcesRetained=true、dataVolumeDeletionRequired=true，退出 0，固定 TARGET_DESCRIPTOR、3251 字节及 OCI Manifest 与原身份一致。取得独立 64 位十六进制 retirementFingerprint，完整值仅保留在维护者日志；dataVolumeContentVerified、retirementAdmitted、resourcesRemoved 与数据库各项准入均 false。

维护者明确同意并在 Windows 以原摘要和 `--confirm-delete-disposable-retained-lab` 执行 `pnpm run db:prisma8:gateway:lab:retire` 一次，实际退出 0，返回 GATEWAY_TRUST_RETAINED_LAB_REMOVED、resourcesAbsent=true、containerRemoved=true、volumeRemoved=true、networkRemoved=true、imageRetained=true、retirementCompleted=true、resourcesRemoved=true。固定 PostgreSQL AMD64 manifest sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e 保留；retirementAdmitted、dataVolumeContentVerified、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、startupAdmitted、databaseAccessed、databaseWritten、resourcesCreated、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。按该实际报告关闭本次单库实验的精确退役专项，不把 Docker 无残留解释成 PostgreSQL 内部后端回收或安全擦除，不重复原空库、停止或退役。

依 §11.8.79、§11.8.87 推进新同进程双容器候选，不改变阶段编号或延期审计范围。实际审查 scripts/gateway-trust-db-host.mjs 与 gateway-trust-db-lab-run.mjs：旧单库入口只装配原停止态、单库启动、就绪及初始认证；双容器 prepareGatewayTrustDbDualStoppedPlan 消费原停止态记录，绑定原 NativeImageProof 与宿主端口；requestGatewayTrustDbDualStoppedCreation、startGatewayTrustDbDualDatabase、startGatewayTrustDbDualNativeProbe 的独立审批仍固定拒绝。registerGatewayTrustDbDualStopped 的外部 ID 只读登记不证明真实创建来源，不可替代 request 入口。探针结果仅有双运行/退出快照与本地附着回收接口，原生认证、业务目录及 ACL 未通过。

下一增量在无 Docker 副作用的候选编排中接入固定本机镜像证据取得、宿主预检（包括同名工具）、新凭据租约、独占网络卷及数据库停止态、一次性双容器候选、受控工具创建与来源核验、数据库交接、固定探针及最终本地回收；所有实际创建与启动门禁保持拒绝，尚无可签发操作授权。必须先完成只读证据和审批准备再允许新建远端资源，不能在已知固定拒绝时先创建新数据库或占用卷。不得接收外部 JSON 自报身份、工具 ID、任意命令或审批器覆盖真实入口，不复用退役报告或旧 WeakMap 登记；按所有权独立撤销尚有效候选/登记、关闭已取得附着并释放租约，任一失败固定分类、保留远端现场、不重试或自动删除。明确验证顺序、错代次/错端口、创建来源、任一阶段失败、回收双失败及所有准入保持 false；后续原生同连接 SCRAM、只读初始目录/ACL、45 项十二表实时预览和实际初始化分别按原路线及独立操作授权实施。完整镜像原件和全量系统 ACL 仍按 §11.8.79 延期，不标为已通过。

本批仅同步维护者实机验收、审查现有接线和记录下一增量边界。重新取得 AI_MISTAKES 全文 2526 行、358746 字符，程序化筛查并复核相关 E-222/E-224/E-241/E-258/E-259/E-289/E-290/E-291；未逐段完整通读，按 AGENTS.md 不修改代码、测试或配置。协作 Node 22.16.0 可用，Git 直连 DNS 失败，缺固定 pnpm、Vite+ 与 Docker；未运行新的正式检查、真实资源或数据库操作。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.93 原生工具双容器同进程候选编排（2026-12-12）

新增 `scripts/gateway-trust-db-dual-lab.mjs` 作为无 Docker 导入、无 CLI、无真实审批签发的内部编排候选；新增 `runGatewayTrustDbDualLab` 固定宿主接线，绑定原 runner.run 和同模块原生工具镜像审核对象，先双次核验工具镜像及同名工具不存在并复用 PostgreSQL 固定镜像/空资源预检，再检查现有三项独立操作门禁。当前门禁固定拒绝，不接受外部审批器、命令、资源 ID、凭据或 JSON 自报身份，不在已知审批拒绝前创建凭据、网络、卷或容器。后续各阶段仍由原宿主门禁独立核验；不得将无副作用预检视为批准。

编排候选依序进行审批后预检、独立凭据租约、租约准备后再预检、新独占网络卷及数据库停止态、同进程工具候选及固定创建来源核验、数据库引导交接与原登记复核、固定工具探针及退出快照核验。严格区分两个完整容器 ID、原镜像与创建代次；原宿主入口消费登记前后不复制、不回退单库、不自动重试。错误阶段固定脱敏；尚未消费的候选或双容器登记独立撤销，已交接的数据库本地附着与凭据租约分别回收，任一回收失败不返回成功，不将本地回收等同远端退出、资源删除或后端回收。编排完成报告只说明候选探针和本地回收，不返回凭据、原始 ID 或授权记录，认证、业务 Schema、运行隔离完整证明、完整目录/ACL、后端回收及全部准入仍 false。

协作 Linux Node.js 22.16.0 实际执行新增 `gateway-trust-db-dual-lab.cases.mjs` 8/8、零失败/取消/跳过，两个新增 MJS node --check、TypeScript 5.8.3 局部 strict checkJs 通过；首次 checkJs 发现夹具自引用类型推导 TS2502，改为直接结构注解后复验通过（E-292）。实际测试使用固定操作替身，非真实 Docker 或数据库，实测两个 Git Blob 为 f951464b19fcb4319d401a5191820e092cc03522（核心）、9dfe8a0c0892afcbfdda906140b2ee60f194d3d6（测试），已与提交候选一致。新增两项既有宿主资源夹具测试核验固定接线只读拒绝、同名工具、镜像漂移及复制对象；正式整组尚未执行。宿主专项入口追加新测试文件并同步共享配置精确断言，预计 169 项（159+10），保留 1 个既有 Windows Bash 平台跳过。

本批以现有同模块原始镜像审核对象为内部输入；从固定构建原始材料取得该对象的独立实际装配仍待接线验证，不新增外部 CLI 或任何真实创建/启动许可，不修改依赖、锁文件、数据库 Schema、原单库入口及路线编号。未运行完整 Windows Node/pnpm/Vite+、中文、共享配置、Markdown、真实 Docker/数据库；协作缺固定 pnpm、Vite+、Docker，Git 直连 DNS 失败。编码前重新取得 AI_MISTAKES 全文 2526 行、358746 字符并对全文分段程序化筛查、定向复核相关案例；未逐段人工通读，不冒称逐段完成。下一步完成原生工具固定真实身份及独立操作批准的接线准备，再开展有限双容器运行实测，仍不执行十二表初始化或 SQL 写入；完整原件及全量系统 ACL 审计继续按 §11.8.79 延期。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.94 双容器候选正式回归及原生工具真实镜像身份装配（2026-12-12）

维护者 Windows 从 de003c1f 快进至 6a855d49 后先执行格式化，中文文案 778 文件、共享配置 11 个消费端、正式宿主 169 项（168 通过、1 个既有 Windows Bash 平台跳过、零失败、零取消、零 todo，15897.3541ms），含新增编排和固定接线 10/10；114 份 Markdown 及 Git 差异检查通过。Vite+ 931 个格式文件、742 个受检文件零错误但有一条 typescript(unbound-method) 警告，不能以退出码 0 或提交说明宣告零警告。维护者推送 f49b20d22283da2924a9c4988858c78b8419cbca，已核对两份 MJS 差异仅排版（47 行新增、9 行删除）。本批只将 `const original = f.operations.preflight` 改为 `f.operations.preflight.bind(f.operations)`，保留第二次/第三次预检漂移的真实断言；新增 E-293 复盘，正式零警告待复验。

依 §11.8.79、§11.8.92 和 §11.8.93 完成原生工具同进程身份候选接线。原 `reviewGatewayTrustNativeToolArchive` 返回展开后的独立报告，不能恢复 native-tool 模块 WeakMap 中的原审核对象；不以自报摘要、报告复制或历史退役记录代替。将原外层 OCI 目标、AMD64 清单、配置和构建元数据/inspect 原始字节审核提取为共享私有 `readArchiveIdentity`；新增 `reviewGatewayTrustNativeToolArchiveIdentity` 只返回原 `reviewGatewayTrustNativeToolBuildOutput` 审核对象。原完整归档后续逐层、DiffID、证明及额外 Blob 检查保持，不因独立元数据模式而放宽；元数据模式不证明镜像层内容或来源，完整原件审核仍按 §11.8.79 延期。

新增 `runGatewayTrustNativeToolIdentityExport`，复用现有固定回执复验、同一本机 Docker 端口、完整 ID 的 inspect/image save/inspect、2 MiB inspect、512 MiB 有界归档、30 秒/900 秒期限、原始字节 SHA-256、临时归档回收及原回执后置复核；仅在全部成功后返回同模块原对象与独立元数据报告。旧 `runGatewayTrustNativeToolExport` 固定完整审核模式，仍必须取得 layerDigestsVerified=true，新的独立身份报告固定 false，不接受外部审核器替代固定元数据审核。抽取 `preflightGatewayTrustDbDualHost`，现有同进程候选与新只读入口复用该检查，两次工具原对象/名册复核与 PostgreSQL 固定镜像及空资源核验。

新增独立 `pnpm run db:prisma8:gateway:lab:dual:identity --confirm-review-gateway-trust-dual-identity`，仅允许 Windows 本机，标准输入必须为独立保留的原构建报告，不自动选取最新报告、重建镜像、拉取、启动、创建或删除 Docker 资源，不读取数据库秘密。输出 GATEWAY_TRUST_DUAL_IDENTITY_PREFLIGHT_PASS、原生工具 image/manifest/config/target/buildMetadata 摘要及 buildMetadataBound、retainedEvidenceRechecked、localImageIdentityBound、archiveReclaimed、resourcesAbsent=true；layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、全部资源变更、数据库访问和各级操作准入 false。CLI 退出后同进程审核对象不再可用；JSON 不作为未来实际创建凭据，实际双容器入口必须重新同进程装配并取得独立许可。新入口独立于 ready。若尚未保留真实原构建报告或原镜像，先按既有固定材料及独立构建确认流程准备，不重建或替换已有有效回执。

协作 Linux Node 22.16.0 从前次实测原测试和维护者实际格式差异恢复最终源码，应用唯一绑定修复；最终测试 Blob 2953ed7ee02d60fa4234845987b188018c2fa7cf 与候选逐字一致，node --check 与原生 Node 8/8（68.098326ms，0 失败/取消/跳过）通过。新增六项 `gateway-trust-db-native-archive.cases.mjs` 测试（该文件由 10 增至 16），包含三类镜像身份、WeakMap 原对象与复制拒绝、原始元数据篡改、完整层门禁不变、固定导出/漂移/回收、真实 CLI 参数/空报告拒绝。新增六项尚未实际执行。七份变更 MJS 经移除模块声明及替换 import.meta 的 V8 适配语法解析通过，不是完整 Node ESM 或正式类型检查；package JSON、新入口及共享配置精确断言、ready 排除静态核对通过。未运行完整 pnpm/Vite+/中文/文档、真实 Docker 及数据库操作；协作缺固定工具链和 Docker，Git 直连 DNS 失败。错误复盘全文重新取得 2532 行、359235 字符并分段程序筛查及相关条目复核，未逐段人工完整通读。

本轮不重复 PostgreSQL 单库空库、诊断、停止或实际退役，未改变依赖、锁文件、数据库 Schema、业务表或原路线，不新增真实创建/启动审批。维护者集中增量复验固定质量链及受影响宿主/归档/导出测试，取得真实镜像只读身份预检后再评审有限双容器操作授权与实际运行，不提前原生 SCRAM、十二表初始化、SQL 写入、角色/ACL 或生产准入。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.95 原生工具身份装配正式质量验收及真实回执准备（2026-12-12）

维护者 Windows 从 f49b20d2 快进至 207b003829d157301606518cd2699d420ffbdfa0 后先执行 vp check --fix，再完成中文文案 779 文件、Vite+ 932 个格式文件及 743 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、正式宿主 169 项（168 通过、1 个既有 Windows Bash 平台跳过、零失败/取消/todo，15909.3803ms）、原生工具归档 16 项和导出 15 项合计 31/31（2443.7712ms，零失败/取消/跳过）、114 份 Markdown 与 Git 差异检查。本次合计 200 项（199 通过、1 跳过、零失败）；关闭 §11.8.94 新增六项和 E-293 未绑定方法警告的正式质量验收。上一轮预计导出 13 项有误，实际包含原有同次独立审核两项，共 15 项，以本次真实日志为准。维护者提交并推送 f5497a19ff142d39c1b5faa8fb1ffe43320c4876，已核对远端仅 gateway-trust-db-native-archive.cases.mjs 一份测试的 18 行新增、4 行删除排版，未发现断言或逻辑变化；证据对应格式化工作区，不声称提交后重复执行完整链。

本次日志未执行 `db:prisma8:gateway:lab:dual:identity`，未包含实际 GATEWAY_TRUST_DUAL_IDENTITY_PREFLIGHT_PASS、独立真实原构建报告或工具镜像 ID，不能认定工具已经构建、没有构建或实际身份审核通过。按 §11.8.79、§11.8.94 保持真实创建、数据库启动、工具启动三道审批固定拒绝；不以测试夹具或退役记录替代真实原件，不提前初始化十二表、执行业务 SQL 或开放生产/写入/计划准入。

下一步优先使用维护者已独立保留的真实 `GATEWAY_TRUST_NATIVE_TOOL_BUILD_RECEIPT_RECORDED` 原始 JSON 与对应镜像及 `.artifacts/gateway-trust-native-tool/build-evidence-*` 四件套，不自动选择最新报告、复制文件伪造回执或重建。如果明确尚未构建且没有待诊断的旧现场，则按现有固定构建入口准备 `.artifacts/gateway-trust-native-tool/bootstrap/` 中 `pnpm-12.23.0.tgz` 与 `exe.linux-x64-12.23.0.tgz`（分别来自官方 pnpm 与 @pnpm/exe.linux-x64 的 12.23.0，严格使用 gateway-trust-db-native-build.mjs 锁定 SHA-512；已有文件不覆盖，失败停止）。固定构建器、原 Git 材料、Node 基础镜像、锁和补丁仍由现有脚本审核，不使用任意标签、升级或更换依赖。构建入口须维护者明确选择，仅调用一次 `node scripts/gateway-trust-db-native-build-run.mjs --confirm-build-gateway-trust-native-tool`，将 stdout 单独保存到独占的新 JSON 文件（避免包管理器命令横幅）；退出非零、回执不完整或既有构建证据状态不明时停止，保留现场，不自动重试、重建或删除。镜像构建不是容器启动许可。

使用已独立保存的原构建报告作为标准输入，执行 `pnpm run db:prisma8:gateway:lab:dual:identity --confirm-review-gateway-trust-dual-identity`。只接受真实 GATEWAY_TRUST_DUAL_IDENTITY_PREFLIGHT_PASS、退出 0、buildMetadataBound=true、retainedEvidenceRechecked=true、localImageIdentityBound=true、archiveReclaimed=true、resourcesAbsent=true 及原生工具 image/manifest/config/target/buildMetadata 摘要；layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、资源创建/删除、数据库访问/写入及全部准入仍 false。该报告不是可复用原 WeakMap 对象或实际操作授权。通过后再进入原路线限定非生产双容器操作审批与同进程重新取得原对象。完整原件和全量系统 ACL 仍按 §11.8.79 延期，不标为通过。

本批只记录维护者实机质量证据、核对远端格式差异和既有实际构建/身份入口，不改代码、测试、配置、依赖、Schema 或锁；无新增宿主测试或真实 Docker 操作，未在维护者机器上检查构建文件、镜像或执行新文档检查。已通过的质量专项不重复执行，后续代码变更集中验收；原单库空库、停止、退役均不重跑。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.96 真实原生工具镜像身份预检及独立操作审批评审（2026-12-12）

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

核对父提交 `c0b0a2f404cf7cf0e52674816accc3b68a385031` 的 gateway-trust-db-dual-identity-run.mjs、gateway-trust-db-dual-lab.mjs 与 gateway-trust-db-host.mjs：独立身份 CLI 退出后原审核对象失效，固定 runGatewayTrustDbDualLab 仍在创建秘密及资源前依次检查 requireDualCreationApproval、requireDualDatabaseStartupApproval、requireDualNativeProbeApproval，均固定拒绝；各阶段另有独立门禁。因此不把上述 JSON、退出码、摘要或继续研发同意转换成执行许可，不绕过现有拒绝。依 §11.8.79，完整镜像原件与全量内置系统 ACL 审计保持延期及未通过；下一阶段可评审一次性有限非生产操作，而非生产镜像批准。

独立审批候选范围（本次为设计评审，未签发许可）：

- 创建：固定 Windows 本机 Docker Desktop、原固定 PG19 AMD64 与上述原生工具候选，重新从原报告及四份证据装配同进程原审核对象，先重新核验本机镜像和空资源名册；只允许本次独占 internal 网络、全新专用数据卷、数据库和工具两个固定停止态容器。不允许已有资源接管、任意名称/ID、可变标签、拉取或重建。
- 数据库引导：仅本次真实创建来源和完整停止态双容器登记，原独立随机凭据租约、固定 PostgreSQL 引导、回环 SCRAM、专用空库及交接；明确引导会创建实验集群、专用空库等必要持久状态，不等于业务十二表初始化或只读数据库操作。不得执行正式业务初始化、业务 DDL/DML、角色授权或连接其他库。
- 工具探针：只允许同次工具容器固定 Node 探针（READY、唯一 FINISH 与 EOF、DONE、实际零退出及独立快照）；原非 root、只读根、无额外能力、固定限额、共享本次数据库网络命名空间且不挂数据库卷/秘密、无宿主端口策略不变，不连接数据库、不传任意命令或启动常驻 Shell。
- 审批与生命周期：三项各自独立确认、范围和当次实际镜像身份绑定；未来候选须在任何秘密及资源创建之前拒绝缺项，并在每阶段按实际完整资源 ID、创建代次、原 runner、镜像对象及阶段登记复核并一次性消费。不得接收调用方布尔值、可注入审批器或先前 CLI 输出作为可信审批凭据，不将测试替身或记录复制当授权。拒绝缺失、重复、错阶段、漂移、跨进程重放及额外输入；失败保留远端现场，独立回收本地附着和凭据，不自动重试、停止或删除。成功也不推定远端数据库退出、后端回收或实际认证通过。后续原生同连接 SCRAM、实时 45 项新增对象预览、十二表初始化、119 条注释、目录/ACL、事务及回收按既定顺序另行评审。

本次仅提交实机证据和下一阶段操作审批设计，不改变业务代码、测试、依赖、锁、Schema、默认 ready 或任何真实门禁。未执行新增文档质量链、真实 Docker 或数据库操作；未逐段重新通读 AI_MISTAKES 全文，故不开始修改代码。已有 199/200 正式质量结果（1 既有平台跳过、0 失败）保持，不要求重复构建、身份专项或已关闭单库实验。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.97 双容器独立审批及有限实机入口候选（2026-12-14）

维护者在 §11.8.96 实际镜像身份预检通过后明确同意三项有限非生产操作的范围：创建本次专用独占网络、数据卷和两个固定容器；启动固定 PG19 并执行专用实验空库引导；启动固定 Node 工具探针并核验握手、隔离快照和退出。此为实现及有限实验范围授权，不包含业务十二表初始化、业务 DDL/DML、原生实际数据库连接、检查角色授权、生产部署或风险普遍接受。每次实际入口仍须维护者显式在 Windows 本机独占 Docker Desktop 执行三项确认，不把本段文档或聊天记录当作可重放凭据。

新增 gateway-trust-db-dual-approval.mjs 纯状态机，固定 §11.8.96 已评审的实际 image/target、manifest、config、buildMetadata 摘要及原未准入标志，不接受镜像替换、额外参数、遗漏/重复/乱序确认或其他平台。三项确认作为本次固定 CLI 输入，不接受调用方布尔审批或外部审批器；纯状态机合成对象不能被宿主导入为真实授权。新增 gateway-trust-db-dual-run.mjs，固定入口以原构建回执 STDIN 重新取得原生工具同模块审核对象及原本机 Runner，要求身份导出、原回执复核和临时归档回收通过；固定入口自身与宿主均核对三项参数，且宿主无参真实入口核对实际入口路径、每进程仅一次调用。原 runGatewayTrustDbDualLab 保持无授权拒绝，额外审批参数不生效。

宿主在任何秘密或远端资源创建之前进行固定双镜像与空资源预检、检查本次全部确认；租约前后原预检保留。资源创建前消费本次申请阶段，在真实停止态数据库登记后把私有审批绑定原数据库对象及 Runner，再由原工具创建、数据库引导及探针启动门禁各自消费。核对原镜像、原端口、完整数据库和工具 ID、创建标签（32 位小写十六进制）、真实停止态及交接对象；拒绝复制、阶段重入、端口和身份漂移。数据库交接绑定在原启动函数的附着回收保护内执行；失败不恢复登记，编排结束撤销私有审批，保留原本地附着与租约独立回收及远端保留、不重试、不自动删除语义。无可序列化授权或跨进程续接；新进程重新调用须由维护者重新显式确认且通过空资源预检，失败禁止自行重跑。完整 OCI 层/内容/安全和全量内置系统 ACL 仍按 §11.8.79 延期，不标为通过。

成功报告候选为 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE，limitedNonProductionOperationsConfirmed、resourcesCreated、experimentDatabaseInitialized、databaseAccessed、databaseWritten=true（真实专用空库引导本身有必要写入），resourcesRemoved、businessSchemaWritten、databaseAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession、runtimeIsolationVerified、layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved 及各级准入仍 false。原探针固定 READY/FINISH/EOF/DONE、双运行/退出快照、实际工具退出及本地附着/秘密回收边界不变；不得将本地附着关闭推断为远端 PostgreSQL 已退出或认证成功。固定工具不读取数据库秘密、不连接数据库。后续实际认证、45 项空库预览、十二表与中文注释、目录/ACL、事务及后端回收仍按原路线和独立审批推进。

协作 Linux Node.js 22.16.0 新增独立审批 9/9（285.467611ms、0 失败/取消/跳过），覆盖三项固定参数、五个摘要字段与拒绝标志、顺序、重放、复制、错误端口/创建代次、停止态及交接证据、失效和四种真实 CLI 子进程非法确认。三份新 MJS node --check、两个独立审批 MJS TypeScript 5.8.3 strict checkJs（使用已安装 ts-node 的 Node 声明目录）通过；实际本地 Git Blob 分别 cf164ffe54c136d7c64afd50ba0542d7bf450305、11f6b5d9be16670ba3762ccfd792194c825952e9、3a653a93a495d372517691f79436848d613638ae 与远端候选一致。真实 Linux 完整三确认 CLI 也在导入宿主模块前退出 1；未运行 Windows 正向入口。

从候选 Git Blob 提取原同进程编排及新增宿主接线、三道真实门禁和私有登记函数，用固定合成端口执行 V8 适配 5/5（正向顺序、默认拒绝、复制 Runner、复制交接、漂移）；无真实 Docker、凭据或数据库。四份变更 MJS 移除 ESM 声明、替换 import.meta 的 V8 语法解析通过，不是完整 Node/TS/Vite+ 检查。package JSON 与共享配置精确测试入口及实际入口排除 ready 静态核对通过。新增既有宿主两项拒绝回归尚未在真实 Node 完整仓库执行；正式宿主预计 180 项（169+9+2，保留 1 个既有 Windows Bash 跳过）。AI_MISTAKES 重新取得全文 2540 行、360024 字符并程序扫描全部条目、复核相关 E-015/016、E-169、E-263/265、E-288～293 等，不冒称逐段人工通读。协作缺 Docker、pnpm、vp，Git 直接连接 DNS 失败，未完成正式 Windows/Vite+、中文、共享配置、文档或实际双容器运行；没有新增依赖、锁、Schema、原生工具构建定义变化。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

质量验收先格式化再执行 `pnpm run messages:check`、`vp check`（必须零警告错误）、`pnpm run config:check`、`pnpm run test:gateway:trust:host`、`pnpm run docs:check`、`git diff --check`；不重复此前真实构建、身份独立验收或归档/导出 31 项。正式质量通过后，使用已保留原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 的原始标准输入运行固定命令：

```powershell
Get-Content -Raw -LiteralPath ".artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json" |
    pnpm run db:prisma8:gateway:lab:dual:probe --confirm-create-gateway-trust-dual-resources --confirm-bootstrap-gateway-trust-dual-database --confirm-start-gateway-trust-dual-probe
```

本次不要求重新构建、重选报告、自动重试、清理现场或操作其他容器；取得实际 JSON、退出码后再核验远端资源状态与独立处置方案。

#### 11.8.98 独立审批正式质量通过与双容器引导实机阻塞（2026-12-14）

维护者 Windows PowerShell 7.6.11 从 f5497a19 快进至 72ce4726，先执行 vp check --fix（746 个受检文件零警告/Lint/类型错误），随后中文文案 782 文件、Vite+ 935 个格式文件及 746 个受检文件零警告错误、共享配置 11 个 TSConfig 消费端、正式宿主 180 项（179 通过、1 个既有 Windows Bash 平台跳过、0 失败/取消/todo，15901.2378ms）、Markdown 114 份及 Git 差异检查通过，增量质量链退出 0；新增独立审批 9 项与既有宿主拒绝 2 项全部通过。维护者推送 cad7d21424ea15e85028040936e3c50aafc64566，远端比较为 72ce4726 的直接后续提交，6 份文件、160 行新增/65 行删除，逐文件核对两份文档表格与四份 MJS 仅排版，未发现执行逻辑或断言变化。正式质量证据对应格式化工作区，未声称格式提交后重复执行整组。

随后维护者使用既有原构建报告 build-report-b2813a6a71b94d908f8fe92de7e31e72.json 与三个固定确认实际执行 db:prisma8:gateway:lab:dual:probe，首次运行返回“可信采集双容器实验失败：可信采集双容器候选失败：数据库引导与交接；保留远端现场，禁止重试或自动删除”，退出码 1。按当前编排源码阶段顺序，前置身份复验、空资源检查、独立审批、凭据租约、网络/卷、数据库停止态创建、工具停止态创建及来源核验已进入后续阶段；但这是依据失败阶段的程序路径判断，未独立获取当前 Docker 目录、实际数据库启动或退出状态，不能宣称集群初始化、运行隔离或工具退出已通过。外层只保留固定“数据库引导与交接”，而 startGatewayTrustDbDualDatabase 内部还有启动前停止态复核、独立数据库审批、引导及凭据/附着、交接态双次快照、原运行审批绑定与回收等拒绝路径；本次无法由日志区分。属于 E-289 已有诊断粒度问题的同类风险；暂不编造真实故障根因或已修复的新错误记录。

下一步先通过现有 createLocalDockerRunner 的固定本机端口，仅执行本次专用项目容器、网络、卷的 ls/inspect 投影；收集两座容器是否存在、状态、启动及退出时间、PID、退出码、OOM、错误字段是否为空、同次创建标签是否一致、工具网络模式与原数据库完整 ID 是否匹配、网络成员及卷引用名册。不读取 Config.Env、日志、原始 State.Error、口令、数据库或业务数据；不使用原单库诊断/停止/退役入口接管双容器现场，不重新生成授权或恢复原进程登记。根据真实现场再定位失败发生在启动之前、启动期间或交接后复核，后续如需增加阶段分类必须独立测试固定脱敏与伪造异常拒绝；若需重新运行或处置远端资源必须另行审批，不自动重试、停止、删除、拉取、重建或执行 SQL。

本批仅记录维护者实机证据、核对远端格式差异及现有失败路径；未修改代码、测试、配置、依赖、锁、Schema 或门禁，未执行新增文档质量检查，也未连接维护者 Docker。原 180 项质量链通过（179 通过、1 跳过），不要求重复执行或重新构建镜像；真实双容器引导专项未通过，原生认证、业务十二表、业务 SQL、生产/计划/数据库写入准入保持未验收及关闭。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.99 双容器保留现场观察与未发布端口兼容候选（2026-12-14）

维护者 Windows 固定本机只读观察返回 GATEWAY_TRUST_DUAL_RETAINED_OBSERVATION、退出 0；项目容器 2、固定数据库和工具各 1、固定网络及数据卷存在、卷引用 1、工具网络模式匹配。数据库完整 ID 52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286，运行态 PID 12449，StartedAt=2026-12-13T23:52:51.472839974Z（北京时间 2026-12-14 07:52:51），FinishedAt 为零值；工具完整 ID 6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c，created、PID 0、起止时间均零值，从未启动；两座均 OOMKilled=false、Error 为空，工具 NetworkMode 为 container: 加数据库完整 ID。数据库运行态 ExitCode=0 不代表已经正常退出。诊断自身 resourcesCreated/Removed、databaseAccessed/Written、productionAdmitted 全 false，不代表此前实际实验未创建或写入专用集群。已确认固定资源及数据库容器实际启动，工具未启动；未获得进程名称、原引导帧、当次停止态快照、当前端口投影或数据库认证，不宣告实际引导或交接通过。

源码核对发现 E-294：原 registeredSnapshot 允许未发布端口空映射，而 reviewGatewayTrustDualDatabaseTransition 的 stableSnapshot 仍直接比较 container.ports；Moby 上游 daemon/container_operations.go 在端点加入时更新 NetworkSettings.Ports，daemon/network.go getEndpointPortMapInfo 为已声明而未绑定宿主端口记录 nil（核对 master 文件 Blob efa72c13f57d604a53f89a1a6259e68b6496a3d6；上游源码不等于本机确切版本证据）。旧实现对 {} 到 {"5432/tcp":null} 的合法未发布形态在实际 Node 独立探针中明确拒绝；该代码缺陷已复现，但当前现场未提供实际 Ports、原停止态快照或精确失败子阶段，不能认定它是本次真实引导失败的唯一或已证实根因。另确认外层 executeGatewayTrustDualLabCandidate 吞掉 startGatewayTrustDbDualDatabase 固定子阶段，属于 E-289 诊断粒度同类复发。

最小候选：仅在双容器数据库过渡比较中先独立拒绝不属于 null、空对象、固定 5432/tcp:null 的端口投影，再从过渡稳定比较中剔除已核验的 ports 字段；真实绑定、未知端口、空数组、缺失/非法字段均拒绝，原 HostConfig.PortBindings、PublishAllPorts、镜像身份、独占网络、持久卷、工具配置及其余原证据检查不变。宿主增加本模块私有 WeakMap 签发的失败分类，区分创建来源、停止态、审批、固定引导、运行态目录、过渡比较、再次核验、附着/租约、审批交接登记；外层只接受固定子阶段及布尔回收标志，一次读取分类字段，不信任外部异常文本或额外输入，分类失败不影响原本地回收。固定引导内部失败仍须按实际证据区分，未宣称可恢复旧进程记录。所有审批、业务 SQL/十二表、原生认证及生产门禁保持原边界；未新增依赖、锁、Schema、真实命令或清理入口。

协作 Node v22.16.0 实际恢复候选 runtime 文件并校验 Git Blob 79f7d4cf8ed96dab2d5a7fa69fe1901f3ef8f47a；由候选逆向恢复原文件并重算原 Blob 92c50394466b2b65b41c7f6a95a852724cfa4f28 一致。真实 Node 独立探针 4/4（84.571156ms、0 失败/跳过）：旧拒绝及新兼容、九种无发布组合、七种非法端口形态、宿主绑定及其他身份负例；候选 runtime 的 node --check 与 TypeScript 5.8.3 strict checkJs 使用既有 Node 声明通过。完整候选 runtime cases 本地压缩传输一次出现无效距离，未写入错误文件，不冒称正式 Node 12/12；E-171/E-272 同类验证边界保留。基于最终候选 Git Blob 的 V8 适配完整 runtime 12/12、lab 10/10（合计 22/22，Node 断言/深比较/克隆采用局部替身）；提取实际宿主函数与固定合成端口，九类子阶段含独立租约失败、回收失败及成功路径 12/12，拒绝复制异常；宿主与资源测试文件适配语法解析通过，不等于真实完整宿主 ESM、TS、Vite+ 或 Docker 验收。新增正式测试 5 项（运行态 3、编排 2），既有宿主一项增加真实分类对象及伪造异常断言；预计正式宿主 185 项（旧 180+5，保留 1 个既有平台跳过）。本轮重新取得 AI_MISTAKES 全文 2540 行、360024 字符，筛查相关 E-169、E-171、E-272、E-288～293，未逐段人工通读。Git 直连 DNS 失败，协作无 Docker/pnpm/vp，未执行完整正式 Vite+、中文、共享配置、文档、实际实验或真实现场读取。

下一步只读收集当次数据库完整 ID 的当前 NetworkSettings.Ports、HostConfig.PortBindings、Config.ExposedPorts、PublishAllPorts，并以 Docker top 的 pid/comm 投影观察原 PID 当前是否已为 postgres，核对当前两座容器的创建标签和固定网络名册；不打印环境、命令参数、日志、口令或业务数据，不执行 docker exec/SQL。即使当前为固定未发布映射及 postgres，也不能恢复已丢失的启动前快照/原附着/秘密租约或追认本次成功。当前专用资源保留；若需再次实际运行，先由维护者独立批准双容器停止及专用数据卷可丢弃，评审精确退役，不调用旧单库处置入口、不自动清理或重试。继续原 PR #308 Draft，Assignee adui-dev，不合并。

#### 11.8.100 PostgreSQL 主进程与未发布端口实机证据、双容器退役评审（2026-12-14）

维护者 Windows 第二次固定只读观察返回 GATEWAY_TRUST_DUAL_HANDOFF_OBSERVATION，退出码 0。数据库 running、PID 12449，Docker top 的 pid/comm 投影确认同一 PID 主进程为 postgres；NetworkSettings.Ports={"5432/tcp":null}，HostConfig.PortBindings={}，Config.ExposedPorts={"5432/tcp":{}}，PublishAllPorts=false。原生工具仍为 created、Ports={}、PortBindings={}；同次创建标签及工具共享数据库网络模式配置匹配。本次观察 databaseAccessed、databaseWritten、resourcesModified、productionAdmitted 均 false。结合 §11.8.98～99 的真实失败和首次只读报告，确认 PostgreSQL 主进程已切换、工具未启动、无宿主端口发布；固定引导源码表明到达引导末段，不等于原附着已收到交接帧、数据库就绪或认证成功。

当前本机运行态端口形态与 E-294 已复现的未发布映射一致，支持 5188a418 的限定兼容修正；原失败时的停止态原快照及具体子阶段未保存，仍不能认定唯一根因或关闭真实回归。原执行进程已经结束，不能从只读结果恢复原附着、秘密租约及私有审批登记；不再重复同类诊断，不启动保留工具或接管已初始化集群。

现有 readRetainedRetirementSnapshot 与 observeGatewayTrustDbStoppedLab 明确要求工具名册为空，旧单库停止/退役不能直接处理当前双容器，禁止通过剥离检查绕过。下一步仅评审本次数据库完整 ID 52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286、工具完整 ID 6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c、专用网络 adui-scada-gateway-trust-net 和专用卷 adui-scada-gateway-trust-data；网络模式记录 e9a26f58e47107c3c08b33a218849821c2d4b0c354de40f2d0cc9d24a9c1ea1e 尚须独立核验为实际网络 ID。停止候选应重新绑定原工具构建证据、两份镜像、两容器完整 ID、实际网络、创建标签、卷创建时刻、数据库启动代次、工具从未启动、资源名册与独占性，形成停止摘要。维护者确认后仅单次快速关闭信号与等待零退出，核验同代次、工具未启动及资源仍保留。退役另形成独立新鲜摘要，须另行明确批准专用卷永久丢弃；按从未启动工具、已退出数据库、专用卷、专用网络顺序非强制删除，每一步核验剩余资源，最终确认仅本次资源缺失且两镜像与原构建证据保留。任何漂移、外部引用、非零退出、超时或结果未知均停止，不自动重试、追加信号、强制删除、删除镜像或清理其他资源。以上为拟评审边界，非已实现入口或实际许可。

本轮只同步实机日志与处置评审，不修改代码、测试、依赖、锁、Schema、门禁或实际 Docker 资源，未执行新增文档检查。维护者尚未明确批准停止及永久删除本次专用数据卷；不得以只读日志或继续研发授权替代。正式 185 项预计回归及 Vite+ 等集中质量验收仍待执行；后续停止、退役与重跑必须各自明确确认。原 PR #308 保持 Draft，Assignee adui-dev，不合并、不重复构建、不访问业务数据库。

#### 11.8.101 双容器独立停止与退役纯证据核心（2026-12-14）

维护者已批准本次双容器停止与专用数据卷永久丢弃的研发范围，实际停止与永久删除仍须分别取得新鲜摘要及明确确认。新增纯证据校验模块 `scripts/gateway-trust-db-dual-retirement.mjs` 与原生 Node 测试：独立停止/退役 SHA-256 审批摘要、数据库主进程与原启动代次、零退出、工具从未启动、固定名册及稳定身份、原构建报告/元数据摘要绑定；四阶段剩余资源按工具、数据库、卷、网络顺序单次消费，差异即关闭。纯投影不能认证真实宿主，不恢复丢失的会话或审批登记。未接入 Docker 停止或删除入口，原单库处置保持不变。

协作 Linux Node.js 22.16.0 重新执行两份 MJS node --check、实际 `node --test scripts/gateway-trust-db-dual-retirement.cases.mjs` 12/12（91.023033ms，零失败、取消、跳过）、TypeScript 5.8.3 strict checkJs，全部通过；实际本地及远端 Git Blob 分别为 f390eda3792b4acc43b3a8c572204a30b83155e6、4b87982d37ec18178a67ee04c88197f6e2c343a6。已将该组并入原 test:gateway:trust:host，保持 ready 字符串不变，同步共享配置精确断言并静态核对 JSON/命令。集中预计 197 项（原 185+12，保留 1 个既有平台跳过），仅本轮实际 12 项，不冒称全量已通过。协作环境 GitHub Git 直连 DNS 失败、缺 Docker/pnpm/vp，未执行正式 Windows、Vite+、全仓配置/中文/文档或真实 Docker/数据库。错误复盘当前父提交全文已重新获取并检索相关条目，本轮只交付上一轮已编写并实测的两份候选原件及必要配置/文档接线，未逐段重新通读全文或开始新宿主副作用实现。

下一步复用既有固定镜像与原构建回执验证、真实宿主目录及独占性核验，独立绑定实际保留的两容器及专用网络卷；分别设计只读停止计划、单次 SIGINT/等待零退出、只读退役计划与四步非强制删除入口。实际资源、镜像、原报告及所有业务/生产准入不变。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.102 双容器独立停止与精确退役宿主接线候选（2026-12-14）

完成本次 §11.8.100 已取证保留双容器的独立停止与精确退役候选接线。仅固定 Windows 本机 Docker Desktop，数据库/工具完整 ID、原启动时刻和 PID 固定，网络 ID 取此前观察的网络模式标识 e9a26f58…，必须重新核验为实际精确网络 ID，若不同即拒绝，不自动更换。复用原固定 PostgreSQL 平台镜像、原工具构建回执和 OCI 元数据身份导出、独占卷与 internal 网络、容器生命周期/启动/挂载核验，工具必须从未启动；共享已评审工具镜像五项摘要约束，不恢复原进程登记或改变创建/启动审批。原构建报告以独立保留的原始 JSON 标准输入读取，每次计划及执行均重新绑定其 SHA-256，复用已有镜像，不重建、不拉取；身份导出会使用临时镜像归档并要求回收，不代表完整层或内容安全审核。

四个入口均不进入 ready：`db:prisma8:gateway:lab:dual:stop:plan`、`db:prisma8:gateway:lab:dual:stop`、`db:prisma8:gateway:lab:dual:retire:plan`、`db:prisma8:gateway:lab:dual:retire`。停止计划只读，实际停止必须使用 `--confirm-stop-retained-dual-lab` 和当次停止 SHA-256；只发送一次 SIGINT 并等待零退出，复核同启动代次和工具/卷/网络保留，PostgreSQL 可能正常持久化内部状态。退出后的退役计划另行只读生成摘要，实际退役必须使用 `--confirm-delete-disposable-retained-dual-lab` 及新的退役 SHA-256。按未启动工具、已退出数据库、专用卷、专用网络顺序非强制删除，每一步前后双次重新读取并比较实际资源、两份镜像、创建标签及原报告。其他容器只读取有限的网络/共享命名空间/卷来源/链接引用字段和实际名册，最多 128 个容器；拒绝未知、外部引用及未确认结果，不读取其他项目环境、命令或业务内容，不改其他资源。每个固定命令 30 秒预算，失败无自动重试、追加信号或补偿删除；重复读取不能抵御外部并发替换，维护者须独占 Docker。原单库入口保持原有门禁。

本轮协作 Linux Node 22.16.0 实际联合两组 23/23（89.932294ms，原证据 12、新编排 11，零失败、取消、跳过）；两组四份 MJS 语法检查、TypeScript 5.8.3 strict checkJs 通过。编排与测试实测 Blob 9644c57d9014be1df8ba1198e0db3b4f0b01da55、577d158ff00a7821227969a57e3341cc92a61d79。首轮 21/23 及类型失败见 E-295。实际候选宿主和原资源/工具审核源码、原夹具的 V8 适配新增五项 5/5（使用 Node 断言、摘要、Buffer、随机数和 Docker 替身，非完整 Node ESM）。实际恢复 CLI 与拆分镜像身份审批模块，Git Blob 7aa02e7f7b65bf10ddc9b5cb27ff0fb39854a0d9、1bcb070bbce5e21447fa96ae3cf2cbe3799a025b 字节一致，node --check 通过，审批模块局部 strict checkJs 通过；实际 Node 子进程三个拒绝探针（缺失确认、额外参数、Linux 正确计划）全部退出 1、无 stdout、固定脱敏诊断，未加载真实 Docker。新增宿主测试另含一个正式真实 CLI 子进程用例，Windows 正确参数空原报告须到达读取阶段，未在 Windows 实际运行。六份候选 MJS 的 ESM 剥离 V8 语法解析通过，新增五项适配测试字节与最终文件一致，package/共享配置精确入口静态核对通过。新增正式测试 17 项（11 编排、5 宿主、1 CLI），集中预计 214 项（原 197+17，保留 1 个既有平台跳过），不把各类替身、旧实测或三个子进程探针累加为正式专项通过。错误复盘当前父提交 2552 行已重新完整获取、程序化扫描并核对相关 E-169/E-171/E-187/E-199/E-204/E-222/E-235/E-258/E-265/E-272/E-288～294，未逐段人工重读。协作环境无法直接 Git 拉取全仓，缺 Docker/pnpm/Vite+；完整 Windows ESM、Vite+、共享配置、中文、文档、真实原回执、实际停止及退役均待验收。

维护者的此前批准仅覆盖研发范围与专用数据卷可丢弃；未执行真实停止、删除、启动、镜像导出、数据库查询或写入，未改根 .env、镜像、原构建报告、生产库、其他 Docker 项目、依赖、锁、Schema 或真实生产准入。先集中完成正式质量链（格式化后再中文检查、宿主专项、Vite+ 零警告、共享配置及文档），再取得只读停止计划并单独确认；实际停止和实际永久退役分开审批，成功退役后才进入修正后的双容器实验及原生 SCRAM。E-294 实际回归尚未关闭，PR #308 保持 Draft、Assignee adui-dev、不合并。

#### 11.8.103 双容器独立停止与精确退役正式质量验收（2026-12-14）

维护者 Windows 于 2026-12-14 从 cad7d214 快进至 3221ba40 后，执行 vp check --fix、完整 test:gateway:trust:host、config:check、messages:check、vp check、docs:check 与 git diff --check，增量质量链完成。实际宿主专项 214 项：213 通过、0 失败、0 取消、1 个既有 Windows Bash 平台跳过、0 todo（15875.896ms）；双容器独立退役证据、11 项编排、5 项宿主替身及真实 CLI 拒绝回归均通过，E-294 固定未发布端口及宿主子阶段候选的正式回归也通过。共享配置 11 个 TSConfig 消费端、中文文案 787 个自有文件、Vite+ 940 个格式文件和 751 个受检文件零警告/Lint/类型错误、Markdown 114 份、Git 差异检查通过。维护者提交并推送 f3d5633738a90dc25be0d809945dd784f609e742（8 个文件、673 新增/180 删除）；已回读远端 PR HEAD、父阶段差异，逐个补丁核对并在忽略空白及尾随逗号后比较差异，未发现逻辑或断言变化。E-295 的正式代码质量阻塞关闭；E-294 的真实交接复验仍待完成。不重复已通过的质量链或原镜像构建。

下一步依 §11.8.102 仅将独立保留的原始构建报告以原有标准输入方式传给 `pnpm run db:prisma8:gateway:lab:dual:stop:plan`，不改报告、不重新选择镜像。该入口会重新审核原回执、导出固定本地原生镜像的临时归档并回收，复核原两容器、原数据库启动时刻和 PID、实际网络 ID、专用卷及外部引用，成功应输出 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、stopFingerprint（64 位十六进制）、diagnosticOnly=true、resourcesRetained=true，且数据库访问/写入、资源创建/删除及全部准入仍为 false。失败或身份不符保留现场，不自动重试或变更固定身份。只有实际计划成功并取得维护者对该摘要的独立停止确认后才允许单次 SIGINT 和等待零退出；永久退役须在停止成功后另行生成摘要和确认。不启动保留工具，不执行 SQL，不操作主开发环境、其他容器/卷/网络、镜像及根 .env。

本次仅同步正式验收记录和只读停止计划边界，不修改代码、测试、依赖、锁、Schema、准入门禁；未执行新文档的本机检查、真实停止计划、停止或永久退役、重新实验或原生 SCRAM。PR #308 保持 Draft，Assignee adui-dev，不合并。

#### 11.8.104 双容器真实只读停止计划通过（2026-12-14）

维护者 Windows 于 2026-12-14 使用独立原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 经原标准输入方式执行 `pnpm run db:prisma8:gateway:lab:dual:stop:plan`，实际返回 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、diagnosticOnly=true、resourcesRetained=true、退出码 0。原数据库完整 ID 52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286、工具完整 ID 6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c、实际网络 ID e9a26f58e47107c3c08b33a218849821c2d4b0c354de40f2d0cc9d24a9c1ea1e、专用卷 adui-scada-gateway-trust-data、创建标签 991503c5f2d2a014b44f38a665b6c3d1、数据库原启动时刻 2026-12-13T23:52:51.472839974Z。数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e，工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e，原构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60，原构建报告输入字节摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f。依据已验收入口的固定检查，实际网络 ID 不确定项已消除，数据库主进程、工具从未启动、原回执、专用资源与外部引用双次核验通过。报告 databaseAccessed、databaseWritten、resourcesCreated、resourcesRemoved、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。

维护者提交以上计划日志并同意继续本次独立停止。停止审批摘要 deb1d28ad5e07f943faa3b80831bec99c3f07c2df023d0f3e79d9e071cc72581；下一步由维护者在同一独占 Windows Docker 环境、使用同一原报告输入执行 `pnpm run db:prisma8:gateway:lab:dual:stop --confirm-stop-retained-dual-lab deb1d28ad5e07f943faa3b80831bec99c3f07c2df023d0f3e79d9e071cc72581`。执行前重新核验原回执、全部资源及摘要，不匹配即拒绝；仅向固定数据库发送一次 SIGINT、等待零退出并复核原启动代次和全部保留资源。PostgreSQL 正常关闭可能持久化内部状态，不执行 SQL 或业务数据写入。成功预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolNeverStarted=true、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false，全部准入仍为 false。失败禁止重试、追加信号或自动清理。退役另行生成新摘要、独立确认，禁止复用停止摘要。

本次只登记维护者实际计划日志、核对当前远端固定入口及提供下一步本机命令；未执行真实停止、永久退役、工具启动、SQL、镜像构建或重新实验。未修改代码、测试、依赖、锁、Schema、主开发环境、其他 Docker 资源、镜像、原报告及根 .env。新增文档尚未执行本机文档检查；E-294 实际交接与 SCRAM 仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.105 双容器真实停止通过（2026-12-14）

维护者 Windows 使用 §11.8.104 的原构建报告及已批准停止摘要 deb1d28ad5e07f943faa3b80831bec99c3f07c2df023d0f3e79d9e071cc72581，实际执行 `pnpm run db:prisma8:gateway:lab:dual:stop --confirm-stop-retained-dual-lab` 并传入该摘要，返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED，命令退出码 0、containerStopped=true、containerExitCode=0、toolNeverStarted=true、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false。逐项比对维护者实际日志与 §11.8.104，原两容器完整 ID、实际网络 ID、专用卷名称及创建标签、数据库原启动时刻、两镜像、原构建元数据与输入字节摘要一致。依已验收的固定编排入口，单次 SIGINT、等待零退出及原代次复核通过；PostgreSQL 正常关闭可能持久化内部状态，不等于业务 SQL 写入。全部数据库访问/写入、资源创建/删除、集群身份与认证、会话恢复及各项准入标志均为 false。真实停止专项通过，不恢复原附着或私有登记，不启动保留工具，不重复停止。

#### 11.8.106 双容器真实只读永久退役计划通过（2026-12-14）

维护者随后将同一独立原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 以原标准输入方式传入 `pnpm run db:prisma8:gateway:lab:dual:retire:plan`，实际返回 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false、退出码 0。报告原数据库完整 ID 52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286、工具完整 ID 6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c、实际网络 ID e9a26f58e47107c3c08b33a218849821c2d4b0c354de40f2d0cc9d24a9c1ea1e、专用卷 adui-scada-gateway-trust-data、创建标签 991503c5f2d2a014b44f38a665b6c3d1、原数据库启动时刻 2026-12-13T23:52:51.472839974Z、数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e、构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60、原报告字节摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f 均与 §§11.8.104～105 相符。报告 databaseAccessed、databaseWritten、resourcesCreated、resourcesRemoved、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 全部为 false。固定入口已复核已停止数据库、从未启动工具、原构建证据、专用资源及外部引用；未重新构建、启动、访问数据库或删除资源。

新退役审批摘要 dd3c7c95628e1412c6b2ad49057f58adacbaae26fda48ad4160af4b7eed6de60，不复用停止摘要。维护者提交本次计划日志并同意继续，结合此前明确批准本次专用实验卷可永久丢弃的范围，下一步在同一独占 Windows Docker Desktop 环境使用同一原报告输入，执行 `pnpm run db:prisma8:gateway:lab:dual:retire --confirm-delete-disposable-retained-dual-lab dd3c7c95628e1412c6b2ad49057f58adacbaae26fda48ad4160af4b7eed6de60`。按 §11.8.102 顺序非强制删除未启动工具、零退出数据库、专用卷、专用网络；每步前后双次核验。预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true、toolRemoved=true、databaseRemoved=true、volumeRemoved=true、networkRemoved=true、imagesRetained=true、originalBuildEvidenceRetained=true、dataVolumeContentVerified=false，退出码 0；数据库访问/写入、资源创建和所有准入保持 false。失败保留剩余现场，禁止重试、强制删除或补偿清理。永久删除仅限本次专用卷，不读取或备份卷内容，不触碰其他 Docker 项目、两镜像、原构建证据、主开发环境或根 .env。

本轮仅同步维护者实测日志与下一步边界，未执行真实永久退役、重新实验、工具启动、数据库连接或写入。未修改代码、测试、依赖、锁、Schema、门禁或研发路线，不重复已通过的集中宿主质量验收；新增文档本机检查待执行。实际退役成功后才进入修正双容器实验的独立授权及 E-294 实际交接复验，原生 SCRAM 未完成。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.107 双容器真实永久退役通过及修正实验独立复验（2026-12-14）

维护者 Windows 以 §11.8.106 同一原构建报告和已确认新退役摘要 dd3c7c95628e1412c6b2ad49057f58adacbaae26fda48ad4160af4b7eed6de60，实际执行 `pnpm run db:prisma8:gateway:lab:dual:retire --confirm-delete-disposable-retained-dual-lab` 并传入该摘要，返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true、toolRemoved=true、databaseRemoved=true、volumeRemoved=true、networkRemoved=true、imagesRetained=true、originalBuildEvidenceRetained=true、dataVolumeContentVerified=false、退出码 0。报告两容器完整 ID、实际网络完整 ID、专用卷 adui-scada-gateway-trust-data、创建标签、原数据库启动时刻、两镜像及原构建元数据/报告字节摘要逐项与 §11.8.106 一致。依已验收的固定编排，四阶段非强制删除与最终资源缺失、两镜像及原证据保留复核通过；不声称卷内容曾被验证或备份。databaseAccessed、databaseWritten、resourcesCreated、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。旧双容器保留现场处置专项关闭，不重复清理或重新构建。

维护者提交实际退役成功日志并同意继续下一代修正实验。重新独立确认的范围沿用 §§11.8.96～97 的有限非生产三项操作：创建全新专用网络、卷和两容器，固定 PG19 引导专用实验空库，固定 Node 工具探针握手及退出。核对父提交 eff73646c7193c3ae0249bbfff60bae22499d5bd 的 package.json、gateway-trust-db-dual-run.mjs、gateway-trust-db-dual-approval.mjs、gateway-trust-db-host.mjs、gateway-trust-db-dual-lab.mjs 及数据库过渡比较：实际无参宿主入口仅限固定 Windows CLI 单次调用，重新读取原构建报告、导出/回收临时镜像归档、同进程绑定原审核对象及三项确认，并在创建前反复核验空资源。使用 §11.8.96 原报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 经标准输入，执行 `pnpm run db:prisma8:gateway:lab:dual:probe --confirm-create-gateway-trust-dual-resources --confirm-bootstrap-gateway-trust-dual-database --confirm-start-gateway-trust-dual-probe`。不复用已退役资源 ID、创建代次、原秘密或审批对象，不必重复独立身份预检、镜像构建或已通过的宿主质量链。每次实际执行仍须三个固定确认，失败保留新现场，不重试、停止、自动删除或扩大范围。

实际成功预期 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE，databaseBootstrapHandoff、toolCreationVerified、toolProbeCompleted、toolExitSnapshotMatched、databaseLocalAttachmentClosed、hostSecretLeaseReleased、limitedNonProductionOperationsConfirmed、resourcesCreated、experimentDatabaseInitialized、databaseAccessed、databaseWritten=true，退出码 0。实验空库引导会持久化必要状态，并非全程只读；resourcesRemoved、businessSchemaWritten、databaseAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession、runtimeIsolationVerified、baselineCatalogVerified、baselineAclVerified、layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 仍 false。成功不等于远端 PostgreSQL 已退出或通过实际原生 SCRAM；E-294 实际交接回归须依据新实验结果关闭，若失败则按固定脱敏子阶段取证。不得初始化业务十二表、执行业务 DDL/DML、授予检查角色权限、操作其他 Docker 项目、主开发环境或根 .env。

本轮仅提交维护者真实退役证据和下一步固定入口范围，未执行新实验、资源创建、数据库引导、实际认证或任何真实 Docker 命令，未改代码、测试、依赖、锁、Schema、门禁、路线或原构建证据。新增文档本机检查待集中执行；PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.108 修正双容器数据库交接回归通过及固定工具探针阻塞（2026-12-14）

维护者 Windows 以 §11.8.107 的独立原构建报告及三个固定确认实际执行 `pnpm run db:prisma8:gateway:lab:dual:probe`，返回“可信采集双容器实验失败：可信采集双容器候选失败：固定工具探针及退出核验；保留远端现场，禁止重试或自动删除”，退出码 1。核对远端 59095375036380f54c903ff0a6195b2aa0d7f7e1 中 executeGatewayTrustDualLabCandidate 的严格串行阶段，只有固定双镜像/空资源/审批、同次独立凭据与资源登记、两容器创建、数据库引导与过渡比较、交接记录及再次复核全部通过后才进入该失败阶段。因此 E-294 原数据库交接阻塞的实际回归通过；不将此前未保存的原始失败快照或具体唯一根因追认为已证明，不将本次局部通过当作双容器完整实验通过。当前未取得新容器、网络、卷及创建代次的实际 ID，工具是否实际启动、就绪、接收完成输入、零退出或超时仍未知。原编排未报告数据库本地附着及凭据回收失败，但该日志不构成工具附着回收、远端退出、实际认证或后端回收的独立证据。

源码审查发现 E-296：startGatewayTrustDbDualNativeProbe 将启动前复核、固定审批、启动附着、双运行态快照、生命周期过渡、完成帧、远端退出及最终证据等失败进一步包装，外层 executeGatewayTrustDualLabCandidate 仅对数据库引导分支保留私有子阶段分类，工具分支仍输出一个宽泛阶段。另一方面 reviewGatewayTrustNativeProbeTransition 的 stable 比较除 State 生命周期字段、Mounts 及 proof.status 外保留原工具完整 inspect 投影，既有生命周期夹具未覆盖共享网络派生字段。Moby 上游 daemon/container_operations.go 的共享容器网络初始化会继承目标容器 Hostname、Domainname，daemon/container_operations_unix.go 的 initializeNetworkingPaths 会继承 HostnamePath、HostsPath、ResolvConfPath，daemon/inspect.go 又公开这些字段。因此真实共享网络容器启动时存在合法派生字段变化被严格比较拒绝的具体代码风险。上游源码不是维护者本机引擎版本及本次失败的直接证据；15 秒工具探针窗口及多次同步宿主查询也可能影响真实执行，未取得本次时长或实际拒绝条件，不宣称唯一根因或已修复。

下一步仅通过现有 createLocalDockerRunner 固定本机端口，一次性读取当前项目名册、两容器完整 ID/固定名称/镜像/创建标签、状态/PID/起止时间/退出码/OOM 与 Error 是否为空，专用网络和卷身份及引用；对共享网络模式、未发布端口、五项继承字段仅输出有限投影及数据库/工具一致性布尔值，不回显原路径、主机名、环境、命令或日志，不读取卷内容，不执行 docker exec/SQL。用工具生命周期时长辅助区分未启动、运行、非零退出或零退出后的复核问题，但不凭当前快照重建原进程私有登记或断言已丢失的 READY/FINISH/DONE 证据。依据新现场证据再定向修正工具过渡比较与脱敏子阶段分类；保留完整身份、权限、挂载、镜像及独占性约束，不仅凭字段名扩大允许变化集合。不使用旧现场固定 ID 退役入口接管新现场，不重复构建、启动、停止或删除；任何后续不可逆处置或重新实验须另行确认。

本轮只登记维护者真实日志、核对仓库代码及上游网络初始化机制，并提供只读诊断；未访问维护者 Docker、未运行新增代码/测试、未变更代码、依赖、锁、Schema、门禁或路线。AI_MISTAKES 当前全文已重新取得并核对 E-294～295 等相关内容，但未逐段重读，故不开始修改代码。新增文档本机检查待集中执行；原生 SCRAM、业务十二表、目录/ACL、事务及后端回收均未验收，生产及各级准入仍拒绝。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.109 E-296 新现场真实取证及共享网络过渡定向修正（2026-12-14）

维护者 Windows 固定只读诊断返回 GATEWAY_TRUST_DUAL_NATIVE_PROBE_OBSERVATION，退出 0，Docker Engine 29.10.1。数据库完整 ID c28f760b98b2270fd4ae7bdd24a3c3e0784841838d39135599a34dcf9b1e63a1，running、PID 84752、StartedAt=2026-12-14T01:16:33.22121972Z、Ports={"5432/tcp":null}；工具完整 ID cf04ad81f7804423e297816d7312ab22ac1723bedf3d57a6ec00c24b8dcd7ceb，exited、PID 0、ExitCode=1、StartedAt=2026-12-14T01:16:56.112132359Z、FinishedAt=2026-12-14T01:16:58.712467319Z，实际 2600ms。两座均 OOMKilled=false、Error 为空、RestartCount=0、无宿主端口绑定、无自动发布。数据库容器 Image 为固定 INDEX_DIGEST sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e，工具 Image 为 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e；不把容器 Image 字符串等同于独立平台身份重验。实际 internal 网络 ID aad85fe56e1d55096e19ee31f7d05ae03f775167f39662f06b0017c6cfcde43d，卷 adui-scada-gateway-trust-data、CreatedAt=2026-12-14T01:15:55Z，四者创建标签 9f3d86cade2754b9f4718a2f03d0fcc6 一致；工具 NetworkMode 指向新数据库完整 ID。五项共享网络字段均匹配，其中 Domainname 均为空，另四项非空。报告 diagnosticOnly=true，resourcesModified、databaseAccessed、databaseWritten、productionAdmitted 均 false。此次仅为现场观察，并非原始握手或全量独占性取证。

Moby master 实际文件 Blob d1b378e41081b84b61985113607e386b63a025a7（daemon/container_operations.go）与 cad3088db2cfa4d837472ff1afaed6da208dcdfa（daemon/container_operations_unix.go）确认共享网络启动继承 Hostname、Domainname 及 HostnamePath、HostsPath、ResolvConfPath。已在协作 Node 上逆向恢复旧生命周期源码并重算原 Blob 9bf0cd01becca659fc54a08a4c4999a0ce2c2378，合成夹具复现旧比较拒绝五项合法继承，新候选接受严格匹配。结合现场 2.6 秒非零退出，支持启动后过渡拒绝导致本地附着关闭、输入不完整的优先假设，不支持容器自身 15 秒超时为直接原因；未保存原失败子阶段与 READY/FINISH/DONE，不能认定唯一实机根因。上游 master 不是本机确切发布版本源码。

修正：生命周期比较仅规范化五个明确字段，绑定已审核数据库完整 ID、启动时刻、工具固定 container: 网络模式；创建态只允许空值、自身默认主机名或已经继承的精确值，运行/退出态必须全部匹配数据库，路径必须非空绝对路径。数据库及其余工具配置、原权限、端口、名册、镜像、持久挂载、退出码与同一启动时刻仍严格核验。宿主在工具启动前、双运行态及退出态分别两次读取固定数据库有限投影，要求同 ID、同启动代次、running 及同派生字段，不读取文件内容或回显路径。运行期间沿用原 15 秒预算，不修改工具镜像、入口或时限。探针内部与宿主各自以私有 WeakMap 签发固定失败分类，保留原管道失败及独立本地回收未确认，外层只接受固定阶段/布尔值，一次读取各字段，拒绝外部伪造错误及未知阶段；不改原审批、错误关闭、回收或远端保留规则。

协作 Linux Node 22.16.0 从候选 Blob 实际恢复六份 MJS 及原 native-entry，逐份计算 Git Blob 与候选一致。实际生命周期 8/8（111.426873ms）、固定探针 10/10（1457.22668ms，含真实 Node 子进程）、双容器编排 12/12（136.446487ms），合计 30/30、零失败/取消/跳过；七份 MJS node --check 与六份候选 TypeScript 5.8.3 strict checkJs 通过。候选完整宿主 ESM 声明剥离并以异步函数包装的 V8 语法解析通过；实际候选宿主函数及生命周期代码的合成端口 V8 适配 5/5（成功、启动前漂移不启动、运行态来源漂移、错误继承及退出态漂移，含固定子阶段和伪造异常拒绝）。该适配不是完整 Node ESM、正式宿主套件或 Docker；新增正式测试 5 项，集中预计 219 项（原 214+5，1 个既有平台跳过）。协作 Git 直连 DNS 失败、缺 Docker/pnpm/Vite+，AI_MISTAKES 已重新取得全文并核对相关 E-294～296 等，未声称逐段人工复读；正式 Windows、Vite+、共享配置、中文及文档检查待验收。

新现场工具已启动且非零退出，旧 §11.8.102 固定身份及从未启动工具的退役入口不适用，禁止替换旧 ID 或降低原门禁后直接执行。原失败进程私有审批及租约不可恢复，继续开发不等于同意永久丢弃本次新卷。先完成候选质量验收并由维护者明确批准新一代专用实验卷可丢弃，再设计并验证固定新身份、工具实际非零退出代次及数据库正常停止的独立处置；实际停止及永久退役分别生成新摘要并单独确认。当前保留全部新现场及原镜像/构建证据，不重复诊断、启动、停止、删除或重建。未执行原生 SCRAM、业务初始化、SQL、任何本机 Docker 或其他项目操作；不改依赖、锁、Schema、路线、生产及各级准入。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.110 E-297 质量警告修正及本代失败探针独立停止与退役候选（2026-12-14）

维护者 Windows 快进至 12ec5292 并执行格式化、完整宿主测试、共享配置、中文、Vite+、文档和 Git 差异检查：宿主 219 项，218 通过、1 既有 Bash 平台跳过、0 失败/取消（15976.4135ms）；新五项均通过，共享配置 11，中文 787，格式 940，Markdown 114，最终退出 0。两次 Vite+ 均有 751 个受检文件零错误但一条 typescript(no-misused-spread) 警告，gateway-trust-db-native-probe.cases.mjs:233:61 对 Error 类实例展开。远端格式提交 1b3250c16cc8d65d8a5057b7d0fd31718d0baadd 两份 MJS 的实际 diff 仅排版，非零警告门禁尚未通过。登记 E-297，与 E-003、E-051、E-140 同类；最小替换为普通对象 { message: error.message }，保留新 Error 同消息及伪造对象拒绝，不修改原分类逻辑。

维护者在明确询问本代专用卷是否可永久丢弃后答复同意继续，登记 §11.8.109 本代专用实验卷可丢弃及独立处置研发范围；实际停止及永久删除仍需分别取得新鲜独立用途摘要并明确确认。本代数据库完整 ID c28f760b98b2270fd4ae7bdd24a3c3e0784841838d39135599a34dcf9b1e63a1、工具完整 ID cf04ad81f7804423e297816d7312ab22ac1723bedf3d57a6ec00c24b8dcd7ceb、网络完整 ID aad85fe56e1d55096e19ee31f7d05ae03f775167f39662f06b0017c6cfcde43d、创建标签 9f3d86cade2754b9f4718a2f03d0fcc6、卷 adui-scada-gateway-trust-data 创建时刻 2026-12-14T01:15:55Z、数据库 PID 84752 及启动时刻 2026-12-14T01:16:33.22121972Z、工具非零退出 1 及起止时刻 2026-12-14T01:16:56.112132359Z/2026-12-14T01:16:58.712467319Z 全部固定于新 CLI 分支，原报告字节摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f 在读取原报告后、装配 Docker 端口之前核对。镜像/回执导出、完整宿主名册、独占卷、外部容器引用与固定数据库主进程核验沿用原规则；额外复核失败工具准确起止时间、零 PID、无重启、无 OOM/State.Error、固定退出 1、固定命令与原隔离配置，及五项共享网络派生字段与同代数据库来源一致。数据库运行或零退出时均复核，不读取路径内容、环境或业务数据，不输出原始路径。失败工具专属生命周期审核仅用于处置，不产生正常工具零退出、握手、运行或生产准入；默认旧入口仍严格要求原从未启动工具。新增纯处置范围 failed-probe，专属 SHA-256 用途 GATEWAY_TRUST_FAILED_PROBE_RETIREMENT_V1，旧用途及原确认参数、原固定 ID 不变。

新增四个 package.json 固定入口 db:prisma8:gateway:lab:dual:failed:stop:plan、db:prisma8:gateway:lab:dual:failed:stop、db:prisma8:gateway:lab:dual:failed:retire:plan、db:prisma8:gateway:lab:dual:failed:retire。均绑定 --failed-probe 固定分支，不接受任意 ID、创建标签、报告路径、额外参数、旧确认或跨用途摘要。正式集中质量通过后，下一步仅以原 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:failed:stop:plan`，预期 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、固定工具起止时刻及新 stopFingerprint。待审核摘要后独立明确确认 --confirm-stop-retained-failed-probe-lab，仅一次 SIGINT 及等待数据库零退出，工具、网络和卷保留；随后重新生成独立永久退役摘要并明确确认 --confirm-delete-disposable-retained-failed-probe-lab，四步非强制删除工具、零退出数据库、专用卷、专用网络，每步前后双读、任一失败立即保留剩余现场，不重试、不强制、不自动补偿、不删除镜像。独占 Docker 环境为必要条件，按名称删卷无法消除外部并发替换风险，未验证或备份卷内容。全部访问/写入/创建、认证、原登记恢复及准入标志保持 false；不执行旧入口、接管、重跑、重新构建或 SQL。

协作实际恢复四份生命周期/探针候选并逐份核对 Git Blob、五份 Node 语法、四份 TypeScript 5.8.3 strict checkJs 通过，Node 22.16.0 两组 19/19（1420.001911ms，0 失败/跳过/取消）。实际纯退役和编排候选源码以 V8 适配执行 14/14 与 13/13（共 27，纯 JS SHA-256 自检、深比较/克隆/断言替身），宿主新读取函数及实际生命周期的合成端口适配 10/10（正向运行和退出计划、原回执、创建代次、卷时间、退出码、工具时间、共享网络、外部引用及旧入口拒绝）；十一份 MJS 经 ESM 声明剥离及异步包装语法解析通过，package.json JSON 解析通过。适配不等于 Node 原生完整宿主 ESM、正式 Vite+、真实 Docker 或安全准入。新增正式八项（纯证据 2、编排 2、生命周期 1、宿主/CLI 3），正式宿主预计 227 项（含 1 既有平台跳过）。Git 直连 DNS 失败，协作无 Docker/pnpm/vp，未执行完整 Windows 质量或实际处置；AI_MISTAKES 已重新取得全文并按相关风险全文检索，未逐段人工通读。正式集中格式、宿主、配置、中文、Vite+ 零警告、文档及 Git 差异检查待执行，通过后才进入只读停止计划。E-296 真实回归、原生 SCRAM、业务初始化及生产准入未验收；未修改依赖版本、锁、Schema、路线、原工具镜像或真实资源，原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.111 E-297 正式验收关闭及本代失败探针只读停止计划（2026-12-14）

维护者 Windows 从 1b3250c1 快进至 5fcf2ea5 后执行集中质量验收：宿主 227 项，226 通过、1 个既有 Bash 平台跳过、0 失败/取消（16009.5079ms），本代新增八项均通过；共享配置 11 个 TSConfig 消费端、中文文案 787 个文件、Vite+ 940 个格式文件和 751 个受检文件零警告/Lint/类型错误、114 份 Markdown 及 Git 差异检查通过，集中退出码 0。维护者随后推送格式提交 cc257da4c9f4e99c938b269825178e0a5f1123b7，实际父提交为 5fcf2ea574d69dd9ee9a61226060ef9a792f8d63，七份 MJS 差异经审阅仅排版，未发现逻辑、参数或断言变化。E-297 按本次 Windows 零警告及宿主回归关闭；E-296 的实际修正后双容器探针尚未复验。

维护者在 cc257da4 推送后使用原构建报告标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:failed:stop:plan`，实际返回 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、退出码 0。报告数据库、工具、网络完整 ID、创建标签 9f3d86cade2754b9f4718a2f03d0fcc6、卷名、数据库启动时刻及工具起止时刻均与 §11.8.110 本代固定身份一致；toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false。原报告摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f 一致；实际 stopFingerprint 为 13705df5c2209d400560a2ec5b3056dc52f991f493df1daf5bf15e764ea32bfb。数据库访问、写入、资源创建、集群身份、认证、原登记恢复、可复用会话及全部准入标志均 false。此摘要仅绑定本次停止用途及已观察现场，不是永久删除审批或可恢复的会话。

下一步沿用现有固定入口 `pnpm run db:prisma8:gateway:lab:dual:failed:stop --confirm-stop-retained-failed-probe-lab`，其后须附上上述实际停止摘要，并通过原构建报告标准输入；维护者独占本机 Docker 且显式执行确认。入口重新读取并比对当前完整身份和摘要，仅在一致时向固定数据库发送一次 SIGINT、等待零退出并复核同代次及全部保留资源；预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolExitCode=1、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false、退出码 0。PostgreSQL 正常停止可能刷盘，不应将 databaseWritten=false 解释为物理零写入。停止成功并取得实际结果后，才生成独立只读永久退役计划；实际删除必须另行审核新摘要及独立确认。任一失败或漂移保留现场，不重试、不追加信号、不强制删除、不重建或接管。

本轮仅按维护者提交的日志和远端实际差异补录文档，未访问本机 Docker、执行停止/删除、SQL、认证或重新实验；未修改代码、依赖、锁、Schema、镜像、审批入口或路线。新文档的正式 Vite+ 与 docs:check 待维护者复验，不重复已通过的 227 项宿主回归。PR #308 保持 Draft、Assignee adui-dev，不合并；原生 SCRAM、业务十二表、完整目录 ACL 与生产准入仍未验收。

#### 11.8.112 本代失败探针真实正常停止及永久退役计划（2026-12-14）

维护者 Windows 快进至 03998db22935faf859145e8898e13e17db3588a5，实际 Vite+ 940 个格式文件、751 个受检文件零警告/Lint/类型错误、114 份 Markdown 和 Git 差异检查通过。上一批六份文档的增量质量验收完成，沿用 cc257da4 的宿主 226/227（1 既有平台跳过），不重复已通过的宿主回归。

使用原构建报告标准输入及 §11.8.111 独立停止确认摘要 13705df5c2209d400560a2ec5b3056dc52f991f493df1daf5bf15e764ea32bfb，维护者实际执行本代失败探针停止入口，返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false，退出码 0。数据库完整 ID c28f760b98b2270fd4ae7bdd24a3c3e0784841838d39135599a34dcf9b1e63a1、工具完整 ID cf04ad81f7804423e297816d7312ab22ac1723bedf3d57a6ec00c24b8dcd7ceb、网络完整 ID aad85fe56e1d55096e19ee31f7d05ae03f775167f39662f06b0017c6cfcde43d、卷 adui-scada-gateway-trust-data、创建标签 9f3d86cade2754b9f4718a2f03d0fcc6、数据库原启动及工具原起止时刻、两镜像和两构建摘要与先前计划一致。本代正常停止专项按真实报告关闭，正常关闭允许必要刷盘，不证明底层物理零写入。

停止后，维护者实际执行 `pnpm run db:prisma8:gateway:lab:dual:failed:retire:plan`，返回 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false、toolExitCode=1、退出码 0。新 retirementFingerprint 为 6af9903cb10bfcd14001265b84394a23b63920b6742186c85aeefe02e27780ef，与停止用途摘要不同。两次报告完整身份、原启动代次、工具起止时间及四项镜像/构建摘要逐项一致，原报告字节摘要仍为 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f。数据库访问/写入、资源创建、集群身份、认证、原登记恢复、可复用会话及全部准入标志保持 false；实际永久删除尚未执行。摘要为现场绑定值，不是秘密或可复用会话，不从公开报告自行重算未输出的完整宿主投影。

维护者提供本次计划并同意继续，结合已明确批准本代专用实验卷可丢弃的记录，下一步仅允许维护者在独占本机 Docker 时以原 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入，显式执行 `pnpm run db:prisma8:gateway:lab:dual:failed:retire --confirm-delete-disposable-retained-failed-probe-lab 6af9903cb10bfcd14001265b84394a23b63920b6742186c85aeefe02e27780ef`。现有固定入口先重新验证完整现场与用途摘要，再按工具容器、零退出数据库容器、专用实验卷、专用内部网络四步非强制删除，每步前后双读，任一失败即保留剩余现场，不重试、不强制、不自动补偿。预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、resourcesRemoved、resourcesAbsent、toolRemoved、databaseRemoved、volumeRemoved、networkRemoved、imagesRetained、originalBuildEvidenceRetained=true，dataVolumeContentVerified=false、toolExitCode=1、全部准入=false，退出码 0。专用卷将不可逆丢弃，未核验或备份其内容；不允许外部并发替换、重新启动或其他项目操作，不删除镜像或原构建材料。实际退役通过后，再独立评审 E-296 修正后全新双容器有限探针，不恢复旧记录、不重建已审核镜像、不在同一命令链自动重跑。

本轮仅同步维护者实际停止及计划结果至文档，不修改退役代码、依赖、锁、Schema、镜像或研发路线，不执行本机 Docker 删除、重新实验、认证或 SQL。新增文档正式 Vite+、docs:check 待本机验证；E-296 修正后实机、原生 SCRAM、空库预览、业务十二表、完整目录与 ACL、事务和生产准入仍未验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.113 本代失败探针永久退役完成及 E-296 实机复验（2026-12-14）

维护者 Windows 快进至 d057eb3adaeabea763dfaa92d86b89f30620a5b0，实际 Vite+ 940 个格式文件、751 个受检文件零警告/Lint/类型错误、114 份 Markdown 与 Git 差异检查通过，工作区干净、无需额外格式提交。沿用 cc257da4 的宿主 226/227（1 既有平台跳过、0 失败）正式回归结果；本次未重复运行宿主测试。

维护者使用原构建报告标准输入、本代专属永久删除确认及 §11.8.112 实际退役摘要 6af9903cb10bfcd14001265b84394a23b63920b6742186c85aeefe02e27780ef，返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED，退出码 0。resourcesRemoved、resourcesAbsent、toolRemoved、databaseRemoved、volumeRemoved、networkRemoved、imagesRetained、originalBuildEvidenceRetained 均 true；dataVolumeContentVerified=false。数据库完整 ID c28f760b98b2270fd4ae7bdd24a3c3e0784841838d39135599a34dcf9b1e63a1、工具完整 ID cf04ad81f7804423e297816d7312ab22ac1723bedf3d57a6ec00c24b8dcd7ceb、网络完整 ID aad85fe56e1d55096e19ee31f7d05ae03f775167f39662f06b0017c6cfcde43d、卷 adui-scada-gateway-trust-data、创建标签 9f3d86cade2754b9f4718a2f03d0fcc6、数据库原启动时刻、工具实际起止及非零退出 1、四项镜像/构建摘要与原计划及停止报告逐项一致。原报告字节摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f 保留，数据库访问/写入、资源创建、认证、集群身份、原登记恢复、可复用会话及全部准入标志均 false。按实际报告关闭本代真实四阶段退役及无残留专项，不重复清理；卷内容未验证或备份，不推定已安全擦除。

维护者提交实际成功报告并同意继续，依据 §11.8.107、§11.8.109 及已通过的 E-296/E-297 宿主回归，下一步仅使用同一原 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入，执行现有固定入口 `pnpm run db:prisma8:gateway:lab:dual:probe --confirm-create-gateway-trust-dual-resources --confirm-bootstrap-gateway-trust-dual-database --confirm-start-gateway-trust-dual-probe`。独占本机 Docker，重新核验保留回执和本机两镜像、空名册、三项独立操作及新创建代次；仅创建新独占资源、引导 PG19 专用实验空库并运行固定 Node 探针。不复用已删除容器、卷身份或原进程审批，不重建已审核镜像，不修改正式库、根 .env 或其他项目资源。实验引导确有数据库访问及必要持久写入，但不是业务 Schema 初始化。

已核对 package.json、gateway-trust-db-dual-run.mjs、gateway-trust-db-dual-approval.mjs、gateway-trust-db-dual-lab.mjs 及 gateway-trust-db-host.mjs 现有入口与结果契约。成功预期 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE、databaseBootstrapHandoff、toolCreationVerified、toolProbeCompleted、toolExitSnapshotMatched、databaseLocalAttachmentClosed、hostSecretLeaseReleased、resourcesCreated、experimentDatabaseInitialized、databaseAccessed、databaseWritten=true、退出码 0；resourcesRemoved、businessSchemaWritten、databaseAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession、runtimeIsolationVerified、baselineCatalogVerified、baselineAclVerified、imageContentVerified、imageSecurityVerified、toolImageApproved 及全部准入仍 false。失败保留新现场，返回固定脱敏主阶段及适用工具宿主/管道子阶段和独立本地回收结果；不自动重试、停止、删除或复用旧退役入口。成功亦保留新资源，不声称远端 PostgreSQL 在本地附着关闭后仍运行或已经回收；后续须取得实际状态并另行评审原生同连接 SCRAM 与受控连接装配。

本轮仅同步维护者实际退役报告、锁定现有 E-296 实机复验入口及结果契约，未修改任何代码、依赖、锁、Schema、镜像、生产门禁或路线，未执行真实 Docker、数据库、SQL、凭据操作或探针。新增文档本机正式 Vite+、docs:check 尚待验证；E-296 实机修正、原生 SCRAM、空库预览、业务十二表、完整目录 ACL 与事务仍待完成。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.114 E-296 实机复验二次阻塞及精确差异取证（2026-12-14）

维护者 Windows 快进至 48a2d34b42c4472a9d344ef4b7c72b68d8bddd17，实际 Vite+ 940 个格式文件、751 个受检文件零警告/Lint/类型错误、114 份 Markdown 与 Git 差异检查通过。使用 §11.8.113 原构建报告及三个固定确认重新执行真实双容器探针，返回“可信采集双容器实验失败：可信采集双容器候选失败：固定工具探针及退出核验；工具子阶段：工具运行态共享网络过渡比较；工具管道阶段：双容器运行态复验；保留远端现场，禁止重试或自动删除”，退出码 1。E-296 修正后的实机回归仍未通过；新增脱敏分类已成功保留宿主和管道子阶段。E-297 已关闭的质量门禁不回退。

核对当前 gateway-trust-db-dual-lab.mjs、gateway-trust-db-host.mjs、gateway-trust-db-native-probe.mjs 接线及 gateway-trust-db-native-lifecycle.mjs（Blob 18be8bd9a616fbcd3845f2955c89e6e7c7fc66f1）：按固定串行阶段，数据库引导/交接、工具启动前复核、实际工具进入运行态目录核验并取得单次已审核运行态快照均已越过；失败位于发送完成帧之前，不能认定工具退出状态或实际生命周期。该宿主阶段先执行 assertNetworkCurrent(bounded.run)，再执行 reviewGatewayTrustNativeProbeTransition(before, current, "running", databaseNetwork)，后者包含创建态与运行态的生命周期、固定挂载、同一数据库五项网络来源值域及其规范化后全量深比较。当前单一阶段文本不能区分来源复读失败、单快照约束失败或深比较差异，不能据此认定某一字段、工具超时或 Docker 引擎缺陷。原始运行前后快照未保存为可复用现场证据；当前失败后快照只能辅助归因，不得反推原私有登记或已丢失的完整历史差异。

复核 Moby master 的 daemon/inspect.go（Blob 37f442915a524bf833a0f4bc3597513f62b1417a）、daemon/container_operations.go（Blob d1b378e41081b84b61985113607e386b63a025a7）及 daemon/container_operations_unix.go（Blob cad3088db2cfa4d837472ff1afaed6da208dcdfa），共享网络启动确实继承原数据库主机名、域名和三个文件路径；完整 inspect 还包括 State、NetworkSettings、Config、HostConfig、存储及安全元数据等，不能将所有动态展示变化等同于五项继承字段。此前实机 Engine 29.10.1，公开 GitHub 对 v29.10.1 源码 ref 查询返回 404，未取得本次准确引擎提交；master 仅作机制参考，不作为本机根因证明。不放宽任何已有断言或无条件忽略整个字段组。

先保留全新失败现场，使用既有 createLocalDockerRunner 固定本机只读端口一次集中取证：当前实际 Engine 版本、API 版本及 GitCommit；固定项目双容器完整 ID、同次创建标签、镜像、起止时间、状态、退出码、PID、重启/OOM/Error 是否为空；网络和卷完整身份、创建时间、名册及卷引用；仅在本地比较五项共享网络继承值、网络端口/端点空值形态、Sandbox 与安全元数据的存在形态，不输出原路径、主机名、环境、凭据、命令、日志或卷内容。取证前后复读，不创建、启动、停止、删除、执行 SQL 或恢复旧登记。旧代次退役已关闭，新代次不能复用旧审批、ID、摘要或数据卷丢弃授权。

后续修正优先将当前宽泛过渡比较拆分为固定来源复读、创建态约束、运行态约束、规范化证据比较四类可区分的脱敏拒绝证据；深比较仅报告固定字段组/经审核白名单的字段路径和差异种类，不输出值、任意异常文本、动态未知键或秘密，不用打印完整 inspect 替代安全诊断。覆盖五项来源漂移、非法前置状态、合法及非法空值展示、其他安全属性漂移等负向回归，依据实际取证与可复现样本决定最小兼容修正，不能只添加通过用例或移除安全门禁。仅在新一代实际资源身份取证、独立处置评审及明确授权后继续；不盲目重试，不自动清理。

本轮仅登记实际失败、审查源码和明确下一步只读取证范围，未修改代码/依赖/锁/Schema/镜像/研发路线，未访问维护者 Docker、执行数据库、修改现场或运行正式测试。AI_MISTAKES 全文已重新取得并核对本次相关条目，未逐段重新通读，故不开始代码修改。新增文档正式检查待本机执行；E-296 实机、原生 SCRAM、空库预览、业务十二表、完整目录 ACL 与事务仍未验收，所有生产准入保持拒绝。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.115 E-296 二次实机取证及精确差异诊断候选（2026-12-14）

维护者 Windows 快进至 37391b01907d782298e90c448866aa6e67fcba06，实际一次集中只读取证 GATEWAY_TRUST_DUAL_E296_OBSERVATION、退出码 0。Engine 29.10.1、API 1.57、GitCommit 54cd494；新数据库完整 ID d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79、running、PID 32857、StartedAt=2026-12-14T02:17:35.135001375Z，工具完整 ID 4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee、exited、PID 0、ExitCode=1、StartedAt=2026-12-14T02:17:59.042151947Z、FinishedAt=2026-12-14T02:18:01.606758376Z、生命周期 2564ms。两者无 OOM、重启、State.Error 或自动发布，工具共享网络模式精确指向本次数据库。五项继承字段均匹配，Domainname 均为空，其他四项非空；工具 Ports/Networks/Bindings 均空对象、SandboxID/Key、AppArmorProfile、MountLabel/ProcessLabel 均空字符串、Mounts 为空数组；数据库 Ports/Networks 各一项、Bindings 空对象、SandboxID/Key 非空、Mounts 一项。专用 internal 网络 ID cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937，仅数据库为成员；专用卷 adui-scada-gateway-trust-data、CreatedAt=2026-12-14T02:16:55Z，仅数据库引用；两容器、网络和卷创建标签 760f6b1a45312ec4ba831ea2ac9e2441 一致，项目名册恰为两容器。数据库容器 Image 为原固定索引 sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e，工具为原固定镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e。观察未修改资源、未访问或写入数据库，未扩大准入；Image 字符串不等同于独立镜像身份复验。

依据本机 GitCommit，已取得 Moby 完整提交 54cd494d0b39abfc7a958fcc876f706271f8b909（2026-11-24），其 daemon/inspect.go、daemon/container_operations.go、daemon/container_operations_unix.go 的 Blob 与先前审核机制一致，确认共享网络启动继承五项字段。退出后五项均匹配及 2.564 秒生命周期，不支持单纯 15 秒工具超时为直接解释，亦不能证明原运行态五项、其他字段或复读一定一致。原运行前后私有快照不可恢复，E-296 实际具体失败条件仍未知；不根据退出后的现状推断合法变化或放宽比较。

诊断候选保持原判断与规范化集合不变。生命周期模块新增私有 WeakMap 签发固定诊断，区分创建/运行/退出态结构、数据库及准入、工具生命周期/时间/内存挂载、共享网络身份与五项具体字段约束、非法过渡及启动代次变化；原完整 isDeepStrictEqual 失败后，仅输出固定白名单路径的差异类型（存在性、类型、值或空值形态及固定方向），同一次收集全部已列出差异，已由子路径覆盖的父级不重复，未知子键折叠为固定父级，未知根字段使用固定兜底。组合诊断限固定标签、去重、数量和 4096 字符，不输出原字段值、任意外部键、异常文本、秘密、路径或原始快照。宿主将运行/退出时的数据库共享网络来源复读单独标记，回调内保存私有过渡分类以跨越原工具附着错误包装；外层仅在相应过渡比较阶段验证并展示固定标签，未知或其他阶段标签不覆盖原阶段与独立回收结果。原工具零退出、五项字段来源、独占资源、运行预算、回收及全部准入不变；不把诊断本身视为根因修复。

协作 Linux Node 22.16.0 实际恢复最终生命周期源码与用例，Git Blob 分别为 43787f779f6133bb7b128a83aedef6ddf826eb26 和 403e2693fda00329399bdf9456fe910506985a03，均逐份一致；两份 node --check、TypeScript 5.8.3 strict checkJs（既有 Node 类型声明）通过，正式该组 Node 13/13、0 失败/取消/跳过（80.383361ms）。最终编排源码及完整测试的 V8 适配 14/14，提取实际宿主函数及合成端口接线 7/7（成功、来源漂移、前后约束、多字段差异、退出态差异及未知错误），五份候选 MJS 适配语法通过；适配使用断言、深比较、克隆或管道替身，不等于完整 Node 宿主、实际 Docker 或正式 Vite+。新增 6 项正式测试（生命周期 4、编排 2），预计宿主专项 233 项，232 通过及 1 既有 Bash 平台跳过，须本机实际复验。已重新取得 AI_MISTAKES 全文 2583 行并检索适用复盘，未逐段人工通读。Git 直连 DNS 失败，协作环境无 Docker、pnpm、Vite+，完整 Windows 质量链及实机仍待验收。

本次新代次现场仍保留，先集中验证新诊断代码及文档，不重跑、接管、启动、停止或删除。上一代专用卷丢弃授权、旧固定退役入口、ID 与摘要不适用；维护者须另行明确批准创建代次 760f6b1a45312ec4ba831ea2ac9e2441 的专用卷可永久丢弃，才推进本代精确退役候选，并分别取得新停止和永久退役计划及确认。未访问真实 Docker、执行 SQL、认证或业务初始化，不修改依赖、锁、Schema、镜像、研发路线或安全门禁。E-296 实际根因及回归、原生 SCRAM、业务十二表、目录 ACL 与事务待完成。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.116 精确诊断正式验收及复验失败现场独立退役候选（2026-12-14）

维护者 Windows 快进至 ae1c1d9646de762a49293dee29db480f5b4192bb 并实际完成精确诊断集中质量链：宿主 233 项，232 通过、1 既有 Bash 平台跳过、0 失败/取消（15899.045ms）；生命周期新增四项及编排新增两项均通过。共享配置 11 个 TSConfig 消费端、中文文案 787 文件、Vite+ 940 个格式文件/751 个受检文件零警告/Lint/类型错误、114 份 Markdown、Git 差异检查及集中退出码 0。维护者随后推送 130479fa3e802e196e6cb7e46ef59dc8b9743224，已复核为两份生命周期 MJS（源码和测试）格式调整，30 新增/23 删除，无实质逻辑、参数或断言变化。精确诊断质量门禁按实际证据关闭，E-296 实际故障根因及实机回归仍待验收。

维护者提交完整验收日志并回复同意继续；按上一轮明确提出的处置范围，允许为 §11.8.115 的本代可丢弃专用实验卷准备独立退役候选，不代表已执行停止或永久删除，也不批准其他项目资源、镜像或数据库操作。固定新代次 760f6b1a45312ec4ba831ea2ac9e2441，数据库 d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79、PID 32857、StartedAt=2026-12-14T02:17:35.135001375Z，工具 4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee、ExitCode=1、StartedAt=2026-12-14T02:17:59.042151947Z、FinishedAt=2026-12-14T02:18:01.606758376Z，网络 cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937、专用卷 adui-scada-gateway-trust-data、CreatedAt=2026-12-14T02:16:55Z、原构建报告预期字节摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f。原报告仍必须实机独立复验，不以此前相同路径自报值替代。上述现场为上一轮观察，不宣称本轮已重新访问真实 Docker。

最小候选将原两组固定身份原样移入纯选择器 gateway-trust-db-dual-retirement-target.mjs，并新增唯一固定 `--failed-probe-recheck` 选择器绑定本代；CLI 在加载任何真实端口前执行现有参数解析，拒绝未知选择器、任意身份替换、混合选择器或额外参数，并按选定目标核验原报告摘要。原 `--failed-probe` 仍只绑定已删除的上一代，原未启动工具入口不变。四个新独立脚本 `db:prisma8:gateway:lab:dual:failed:recheck:stop:plan`、`db:prisma8:gateway:lab:dual:failed:recheck:stop`、`db:prisma8:gateway:lab:dual:failed:recheck:retire:plan`、`db:prisma8:gateway:lab:dual:failed:recheck:retire` 均在默认 ready 之外，config:check 固定映射并核验排除。复用失败探针类型的既有确认词，不复用旧摘要：当前完整现场（包括代次、资源身份、原证据）及 stop/retire 用途分别参与 SHA-256，旧代次或其他用途摘要不匹配时在命令前拒绝。原宿主只读核验、单次 SIGINT、零退出、四步非强制删除、逐步双读、独立镜像和构建证据、外部引用拒绝、异常终止和全部准入门禁保持不变；未改 E-296 比较或诊断逻辑。

新增四项正式测试（退役编排与选择器三项、实际 CLI 空报告/拒绝一项），预期宿主 237 项、236 通过、1 个既有平台跳过。协作 Linux Node 22.16.0 实际恢复新选择器源码，Git Blob f85005e67f3dac573325d7247ead44b8084e3c92 一致，node --check、基于原参数解析和确认函数提取的 strict checkJs 通过；独立原生选择器测试 3/3、0 失败取消跳过（114.252197ms），覆盖固定三代、四种操作及非法选择/确认/额外标识。完整候选退役编排 16/16 V8 适配（使用断言、深比较、克隆、摘要替身；初次适配遗漏 structuredClone 注入导致 5 项适配失败，修正适配后全部通过，未改生产候选），五份 MJS 适配语法与四个脚本映射/ready 排除通过。该证据不是完整 Node 宿主、真实 SHA-256 或真实 Docker 验收。Git 直连 DNS 失败且协作环境无 Docker、pnpm/vp，未运行正式 Windows 237 项、完整质量链及实际 CLI 空报告分支。重新取得 AI_MISTAKES 全文 2585 行并核对相关条目，未逐段人工通读。

维护者先集中执行 git pull --ff-only、vp check --fix、test:gateway:trust:host、config:check、messages:check、vp check、docs:check、git diff --check，并确认零警告错误。全部通过后，仅在独占本机 Docker 的条件下以原 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:stop:plan`。预期 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、resourcesRetained=true、resourcesRemoved=false、diagnosticOnly=true、全部准入 false 及退出 0。须取得实际新 stopFingerprint 后独立执行停止确认，零退出后再生成新 retirementFingerprint 并独立确认永久删除；任何漂移或失败保留现场，不重试、不强制、不恢复旧登记。成功退役后方可另行评审一次全新真实诊断回归；原镜像和报告保留，不重建、不自动重跑。

本轮未实际读取或修改维护者 Docker、未执行停止/删除、认证、SQL、业务初始化或实验重跑。未更改依赖、锁、Schema、镜像或既定路线。新候选正式质量及真实新代次停止计划尚未验收；E-296 实机根因、SCRAM、空库预览、十二表、完整目录 ACL 及事务待完成，生产准入固定拒绝。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.117 本代独立退役正式质量及真实只读停止计划验收（2026-12-14）

维护者 Windows 快进至 `94c20218c56e77c9d0b548c625ed8aa63f5a2a61` 后实际完成集中验收：宿主专项 237 项，236 通过、1 既有 Windows Bash 平台跳过、0 失败/取消/待办（15893.9446ms），新增四项本代独立退役回归全部通过。共享配置 11 个 TSConfig 消费端、中文文案 788 个自有代码或配置文件、Vite+ 941 个格式文件/752 个受检文件零警告、Lint 或类型错误、114 份 Markdown、Git 差异检查及集中退出码 0。日志未包含最终工作区状态，故不宣称无本地未提交格式变化。远端 HEAD 已核对为该提交。按维护者实际日志关闭 §11.8.116 本代独立退役代码质量门禁，不重复已验收实现或完整宿主回归。

维护者使用原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入，执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:stop:plan`，返回 `GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN`、退出码 0、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false。完整数据库、工具和网络 ID、卷名、创建标签 760f6b1a45312ec4ba831ea2ac9e2441、数据库原启动时刻及工具起止时刻与固定本代身份一致；toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1。原构建报告字节摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f，与固定目标一致。实际独立停止摘要为 `686e5c65e64e5cc3188a75cb15c644edeb4cb818a3d68fc4f140131b41cacc69`。该摘要仅绑定本代当前运行态和 stop 用途，不代表停止已执行，不适用于永久退役。报告中数据库访问/写入、资源创建/删除、集群核验、数据库认证、登记恢复、可复用会话及全部操作与生产准入均 false。按实际报告关闭本代真实只读停止计划专项。

维护者同意继续原 Draft。已核对 package.json、固定代次选择器、退役 CLI、确认解析及编排器，下一步由维护者在独占本机 Docker 环境下，以同一原构建报告标准输入，单独执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:stop --confirm-stop-retained-failed-probe-lab 686e5c65e64e5cc3188a75cb15c644edeb4cb818a3d68fc4f140131b41cacc69`。实际入口在操作前重审原回执、两镜像、完整身份及稳定现场，重算并匹配本代用途摘要，再只向固定数据库容器发送一次 SIGINT（PostgreSQL 快速正常关闭，可能刷写本代实验卷），等待同一容器零退出并复核原代次及全部资源。成功预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolExitCode=1、toolNeverStarted=false、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false、退出码 0。报告中的 databaseWritten=false 指该处置入口未执行数据库写入命令，不表示 PostgreSQL 关闭过程不刷盘。任何失败或身份漂移保留现场，不重试、不升级信号、不删除。旧代次入口和审批摘要不得复用。

真实停止成功并取得报告后，才可生成本代独立只读永久退役计划；永久删除必须使用新的 retirementFingerprint 和单独确认，按工具容器、数据库容器、专用卷、专用网络顺序执行。保留两镜像、原构建证据、根 .env、其他项目及资源。未经新现场结果核对和独立授权，不进行后续真实诊断重跑、认证或业务 Schema 初始化。

本轮仅同步维护者真实验收与现有单次停止边界，不修改代码、依赖、锁、Schema、镜像、路线或安全门禁，不访问维护者 Docker，不执行真实停止、删除、SQL、认证或实验重跑。新增文档正式 Vite+、docs:check 待本机验证。E-296 实际根因及实机回归、原生同连接 SCRAM、45 项空库新增对象预览、十二张业务表及中文注释、完整目录 ACL 与事务尚待验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.118 复验失败现场真实独立停止验收及永久退役计划边界（2026-12-14）

维护者 Windows 快进至 `e5f27386b0592c2c51699f6d975e7a3bae6b48a6`，实际 Vite+ 941 个格式文件、752 个受检文件零警告、Lint 或类型错误，114 份 Markdown、Git 差异检查及增量验收退出码 0。沿用 §11.8.117 已验收的 237 项宿主专项（236 通过、1 既有平台跳过、0 失败），本轮仅文档变更，不重复宿主专项；未取得最终工作区状态，不宣称本地工作区干净。

维护者以原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入及 §11.8.117 本代停止摘要 `686e5c65e64e5cc3188a75cb15c644edeb4cb818a3d68fc4f140131b41cacc69`，执行独立停止入口，实际返回 `GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED`，退出码 0。containerStopped=true、containerExitCode=0、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false；原生工具仍为 FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1。完整数据库 ID d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79、工具 ID 4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee、网络 ID cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937、卷 adui-scada-gateway-trust-data、创建代次 760f6b1a45312ec4ba831ea2ac9e2441、数据库原启动时刻、工具实际起止时刻及四项镜像/构建摘要均与 §11.8.117 的计划报告及固定代次一致。数据库访问/写入、资源创建、集群核验、数据库认证、登记恢复、可复用会话及全部准入标志仍 false；databaseWritten=false 不排除 PostgreSQL 正常关闭刷盘。按实际报告关闭本代真实独立停止专项，不重复停止；未取得数据库实际 FinishedAt 的独立原始记录，不自行补造。

维护者同意继续原 Draft。已核对现有 package.json、退役编排及固定代次选择器，下一步仅在独占本机 Docker 环境下，以同一原构建报告标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:retire:plan`。现有入口复核原报告与镜像身份、固定资源、数据库零退出和原启动代次、非零退出工具及稳定现场，计算独立 retire 用途摘要；预期 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false、toolExitCode=1、全部准入 false、退出码 0。此次维护者提交的日志未包含永久退役计划，因此尚无实际 retirementFingerprint；不得以旧停止摘要、上一代退役摘要或外部构造投影替代。计划不执行删除，也不签发可复用登记。

取得并核对新退役计划及独立永久删除确认后，才按固定四阶段非强制删除本代工具、数据库、专用卷及专用网络，并逐步复核剩余资源及最终无残留；保留两镜像、原构建证据、其他项目及根 .env。任一步失败或漂移保留剩余现场，不重试、不升级、不扩大范围；未验证卷内容或备份，不推定安全擦除。成功退役后再另行评审全新精确诊断实机复验，不复用旧代次。

本轮仅同步实际停止证据与只读计划执行边界，未修改代码、依赖、锁、Schema、镜像、路线或安全门禁，未连接维护者 Docker、执行真实停止、删除、SQL、认证或实验重跑。新增文档正式 Vite+ 与 docs:check 待本机验证。E-296 实际根因及实机回归、原生同连接 SCRAM、45 项空库新增对象预览、十二张业务表及中文注释、完整目录 ACL 与事务仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.119 复验失败现场真实永久退役计划验收及四阶段精确退役边界（2026-12-14）

维护者 Windows 快进至 `4b6f017814b2126726d94ff28a0853117ede7ae3`，实际 Vite+ 941 个格式文件、752 个受检文件零警告、Lint 或类型错误，114 份 Markdown、Git 差异检查及增量验收退出码 0。沿用 §11.8.117 已验收的 237 项宿主专项（236 通过、1 既有平台跳过、0 失败），本轮仅文档变更，不重复宿主专项；未取得最终工作区状态，不宣称本地工作区干净。

维护者以原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:retire:plan`，实际返回 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、退出码 0、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false。完整数据库 ID d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79、工具 ID 4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee、网络 ID cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937、卷 adui-scada-gateway-trust-data、创建代次 760f6b1a45312ec4ba831ea2ac9e2441、数据库原启动时刻、工具实际起止时刻及四项镜像/构建摘要与 §11.8.117–118 实际计划、停止报告及固定代次一致。工具仍为 FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1；数据库零退出由现有退役计划入口重新核验，不补造未返回的独立生命周期字段。数据库访问/写入、资源创建、集群核验、数据库认证、登记恢复、可复用会话及全部准入标志仍 false。实际独立退役摘要为 `a7e285f2601a6d848d3af96b5f3331260aa311b4b44decc9d13dfa2cd8366753`，与本代停止摘要不同，不复用上一代摘要。按实际报告关闭本代真实只读永久退役计划专项；尚未执行任何删除。

维护者提交实际计划并同意继续。已核对固定 package.json 入口、代次选择器、退役编排与确认规则。本轮仅推进本代此前明确可丢弃的专用实验数据卷及关联两容器、专用内部网络的独立永久退役，其他资源、镜像、根 .env 与原构建证据保留。维护者在独占本机 Docker 环境下，以同一原构建报告标准输入，单独执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:retire --confirm-delete-disposable-retained-failed-probe-lab a7e285f2601a6d848d3af96b5f3331260aa311b4b44decc9d13dfa2cd8366753`。该显式确认仅对应本代、上述四项资源及 retire 用途；实际入口重新审核原回执、镜像、完整现场及摘要，在任何变更或漂移时拒绝，不接受旧停止摘要、其他代次或外部构造投影。

固定顺序仅为非强制删除原生工具容器、零退出 PostgreSQL 容器、专用已初始化数据卷、专用内部网络。每步执行前后双读稳定证据并复核完整剩余名册、引用与身份，最后复核无残留。成功预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED，resourcesRemoved=true、resourcesAbsent=true、toolRemoved=true、databaseRemoved=true、volumeRemoved=true、networkRemoved=true、imagesRetained=true、originalBuildEvidenceRetained=true、dataVolumeContentVerified=false，退出码 0，全部准入 false。任何一步失败或结果不明即保留剩余现场，不重试、不强制删除、不追加自动补偿或扩大范围；删除不可逆，不视为已备份、已核验卷内容或安全擦除。取得实际成功报告后才关闭本代真实永久退役，并另行评审 E-296 新一代真实精确诊断复验；不自动重新创建资源或运行探针。

本轮仅同步实际计划与独立永久退役执行边界，不修改代码、依赖、锁、Schema、镜像、路线或安全门禁，未连接维护者 Docker、执行真实停止、删除、SQL、认证或实验重跑。新增文档正式 Vite+ 与 docs:check 待本机验证。E-296 实际根因及实机回归、原生同连接 SCRAM、45 项空库新增对象预览、十二张业务表及中文注释、完整目录 ACL 与事务仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.120 复验失败现场永久退役完成及 E-296 精确诊断实机复验（2026-12-14）

维护者 Windows 快进至 `4f0155088374ab9e66e1597620c2ac278bb52bda`，实际 Vite+ 941 个格式文件、752 个受检文件零警告、Lint 或类型错误，114 份 Markdown、Git 差异检查及增量验收退出码 0。沿用 §11.8.117 已验收的宿主专项 237 项（236 通过、1 既有平台跳过、0 失败），本轮仅文档变更，不重复宿主专项；未取得最终工作区状态，不宣称本地工作区干净。

维护者以原构建报告标准输入及 §11.8.119 实际本代独立退役摘要 `a7e285f2601a6d848d3af96b5f3331260aa311b4b44decc9d13dfa2cd8366753` 执行四阶段精确永久退役，实际返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、退出码 0。resourcesRemoved、resourcesAbsent、toolRemoved、databaseRemoved、volumeRemoved、networkRemoved、imagesRetained、originalBuildEvidenceRetained 均 true；dataVolumeContentVerified=false。完整数据库 ID d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79、工具 ID 4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee、网络 ID cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937、卷 adui-scada-gateway-trust-data、创建代次 760f6b1a45312ec4ba831ea2ac9e2441、数据库原启动时刻、工具起止时刻与退出 1、四项镜像/构建摘要均与 §11.8.117–119 实际报告及固定代次一致。数据库访问/写入、资源创建、集群核验、数据库认证、登记恢复、可复用会话及全部准入标志仍 false。按实际报告关闭本代真实永久退役及无残留专项；不重复清理、不复用本代审批或资源身份。卷内容未验证或备份，不推定安全擦除。

维护者提交实际成功报告并同意继续。依据 §11.8.113–117 的 E-296 历史实机阻塞、精确诊断实现及正式宿主回归，下一步仅在独占 Windows 本机 Docker 环境，以同一原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入，执行现有固定入口 `pnpm run db:prisma8:gateway:lab:dual:probe --confirm-create-gateway-trust-dual-resources --confirm-bootstrap-gateway-trust-dual-database --confirm-start-gateway-trust-dual-probe` 一次。已核对 package.json、gateway-trust-db-dual-run.mjs、gateway-trust-db-dual-approval.mjs、gateway-trust-db-host.mjs、gateway-trust-db-dual-lab.mjs 及原生生命周期诊断实现。三项独立确认只允许新一代专用实验资源创建、专用 PG19 空库引导及固定原生 Node 探针；实际引导涉及实验数据库访问及持久写入，不是业务 Schema 初始化，不涉及正式数据库。重新核验原回执、两固定镜像与空资源名册，审批及凭据准备后再次复核；不重建镜像、不复用已退役身份、不修改根 .env、其他项目或生产门禁。

成功预期 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE、databaseBootstrapHandoff、toolCreationVerified、toolProbeCompleted、toolExitSnapshotMatched、databaseLocalAttachmentClosed、hostSecretLeaseReleased、resourcesCreated、experimentDatabaseInitialized、databaseAccessed、databaseWritten=true、退出码 0；resourcesRemoved、businessSchemaWritten、databaseAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession、runtimeIsolationVerified、baselineCatalogVerified、baselineAclVerified、layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved 及全部准入仍 false。成功亦保留新资源，不声称远端 PostgreSQL 在本地附着关闭后仍运行或已回收；取得实际结果后另行核验，不直接进入原生认证或业务初始化。

若失败，完整保留固定脱敏主阶段、适用数据库/工具子阶段、工具管道阶段及独立本地回收结果；对于工具运行态或退出态共享网络过渡比较，若签发了合法过渡诊断则额外记录“工具过渡拒绝”固定标签。共享网络来源复验与过渡比较已分离，任何阶段未取得证据不得推测根因。不得打印原始 inspect、凭据、完整环境或路径内容，不自动重试、停止、删除或复用旧退役入口；保留本代新现场，另行只读取证。即使探针成功，也仅关闭实际验证覆盖的运行/退出路径，不推定原历史失败的精确根因或全部安全属性。

本轮仅同步实际退役报告与新一代 E-296 精确诊断实机复验边界，不修改代码、依赖、锁、Schema、镜像、路线或安全门禁，未连接维护者 Docker、执行真实资源创建、引导、探针、删除、SQL 或认证。新增文档正式 Vite+ 与 docs:check 待本机验证。E-296 实际根因及精确诊断实机回归、原生同连接 SCRAM、45 项空库新增对象预览、十二张业务表及中文注释、完整目录 ACL 与事务仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.121 E-296 精确诊断实机定位 HostConfig 深比较及定向只读取证（2026-12-14）

维护者 Windows 快进至 `6164d60f3fcc7f4e657d345a10196b8b8f29fb9c`，实际 Vite+ 941 个格式文件、752 个受检文件零警告、Lint 或类型错误，114 份 Markdown、Git 差异及增量退出码 0。以原构建报告及三个固定确认执行新一代真实双容器探针，实际返回“可信采集双容器候选失败：固定工具探针及退出核验；工具子阶段：工具运行态共享网络过渡比较；工具管道阶段：双容器运行态复验；工具过渡拒绝：深比较：tool.HostConfig，值不同；保留远端现场，禁止重试或自动删除”，退出码 1。E-296 精确差异诊断已在真实失败路径成功签发及传播，探针实机仍失败；沿用既有 237 项正式宿主质量结果，不认定业务或生产准入通过。

核对当前 gateway-trust-db-host.mjs、gateway-trust-db-native-lifecycle.mjs（Blob c20230542642b1c0bafd8a95c667eef5ab55dfec）、gateway-trust-db-native-tool.mjs 和 gateway-trust-db-dual-lab.mjs。严格串行接线已越过数据库引导、工具运行态宿主审核及数据库网络来源复验，前后固定生命周期及共享网络五项约束已通过，拒绝发生在发送完成帧前的规范化全量深比较。现有 HostConfig 子路径白名单仅 NetworkMode、PortBindings、ReadonlyRootfs、SecurityOpt、CapDrop；父级单独变化意味着至少一个未列子字段存在性、类型或值不一致，而非已知五字段差异。单侧 HostConfig 审核不等于全量过渡一致。原运行前后私有投影未保留，当前新一代实际容器 ID、卷创建时间、退出状态及准确引擎版本尚未取得，不使用上一代取证代替。

重新取得上一代实际引擎 GitCommit 对应 Moby [54cd494d0b39abfc7a958fcc876f706271f8b909](https://github.com/moby/moby/commit/54cd494d0b39abfc7a958fcc876f706271f8b909) 的 [daemon/inspect.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/inspect.go#L79-L92)（Blob 37f442915a524bf833a0f4bc3597513f62b1417a）、[daemon/oci_linux.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/oci_linux.go#L1093-L1107)（Blob e8147a2389f13fcc313227a30cf802dfa83dbd11）及 api/types/container/hostconfig.go（Blob 297ebc35e58867ea3c6a9453b0a813aeb9eeb7da）。inspect 在副本 HostConfig 合并默认 Ulimits，mergeUlimits 按 Go map 遍历附加缺失项，多个默认项可能产生同内容不同数组顺序；这是可检验的候选机制，不证明本机有多个默认项、实际发生顺序变化或就是原失败根因。启动期资源、运行时、网络、日志、挂载、配置持久化等源文件已局部审查，尚不能确定唯一子字段。新一代实际 GitCommit 须重新取证，禁止仅因上游机制或父级标签直接删除 HostConfig、跳过资源限制或放宽任何准入。

优先保留现有新代次，仅复用原 createLocalDockerRunner Windows 本机只读端口：核对当前 Engine/API/GitCommit、固定两容器及网络卷身份、项目/创建名册及唯一卷引用，确认并保持本次代次与生命周期；对同一实际工具固定 ID 采样 24 次 HostConfig。仅输出固定 Moby 字段名、存在/类型/空值及集合大小形态、不同读数、未知字段变化布尔值，不输出动态未知键或 HostConfig 原值。对 Ulimits 仅在 Name 唯一且 Soft/Hard 为安全整数的严格三字段记录集合中比较完整内容与原数组顺序，区分仅顺序变化与其他变化；不得以排序直接替代正式比较。前后复核身份、名册、网络卷与引擎。若同一稳定现场仅 Ulimits 顺序变化，可作为下一步定向兼容修正的重要证据，但仍不重构历史运行前后快照；若无法复现，不猜测变化，优先评审独立无业务数据库的最小受控复现方案，而不是反复退役及创建整套实验。

协作一次性只读取证脚本作为单独交付，未写入仓库或接入默认质量链；Node 22.16.0 实际 node --check 通过，五组合成端口用例（稳定、Ulimits 仅顺序、数值变化、未知键脱敏、生命周期漂移拒绝）全部通过；使用本地 runner 替身，不是真实 Docker 或完整宿主测试。重新取得 AI_MISTAKES 全文 2587 行并核对 E-294、E-296、E-297 相关条目，未逐段重新通读，故本轮不开始仓库代码修改。未访问维护者 Docker 或执行资源创建、启动、停止、删除、SQL、认证及实验重跑；新增文档正式 Vite+ 与 docs:check 待本机验证。E-296 实际根因、原生 SCRAM、空库预览、业务十二表、目录 ACL 和事务仍未验收，PR #308 保持 Draft、Assignee adui-dev，不合并。

**2026-12-14 · 仓库交付补录（E-298）**：维护者要求取消附件下载，上轮 Blob 未绑定分支导致实际 ERR_PNPM_NO_SCRIPT。本次保留 §11.8.121 的只读范围，恢复原候选，增加独立 `db:prisma8:gateway:lab:dual:observe` 及 `test:gateway:trust:host:observe` 入口、共享配置断言，不加入默认 ready。候选六项 V8 替身回归通过，非原生 Node 或实际 Docker；本机正式验证及 24 次取证待执行，不改比较器、不扩大授权、不重跑或清理。

#### 11.8.122 E-296 退出态取证及 OomKillDisable 启动期转换源码审查（2026-12-14）

维护者 Windows 实际快进至 d34870ac40b6f5b745b8becf785bf372cd9ec759，原生 Node 独立观察测试 6/6、零失败/取消/跳过（76.8123ms），固定实机入口返回 GATEWAY_TRUST_E296_HOSTCONFIG_OBSERVED，退出码 0。原远端交付缺失 E-298 在实际入口范围关闭。原生探针历史退出 1 不因只读观察成功改为通过；先前 237 项正式宿主结果与本批独立六项分别保留，不混计默认质量链。

本代创建标签 0b5c1577b9e24bbf852462c166380c09，实际 Engine 29.10.1、API 1.57、GitCommit 54cd494。数据库完整 ID ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9，PID 77550，启动 UTC 2026-12-14T03:15:00.441736873Z；工具完整 ID d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544，启动 UTC 2026-12-14T03:15:22.425370535Z，结束 UTC 2026-12-14T03:15:24.728086839Z，退出 1；网络 ID 15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c，专用卷创建 UTC 2026-12-14T03:14:24Z。24 次同一退出态 HostConfig 完全一致，hostConfigDifferentReads=0、changedFields=[]、unknownChanged=false、onlyUlimitOrderDifference=false、Ulimits 全部 null、OomKillDisable 全部 null、MemorySwappiness 全部 null、PidsLimit 为 number；只读、所有资源操作/数据库访问写入及六项准入均保持原报告布尔值（操作与准入均 false）。本次不支持 Ulimits 排序假设，不恢复旧创建态或运行态快照，不证明历史差异已消失。

复核同一 Moby 提交 54cd494d0b39abfc7a958fcc876f706271f8b909：[创建顺序](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/create.go#L91-L126) 先 verifyContainerSettings，再 adaptContainerSettings；[创建默认值](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/daemon_unix.go#L364-L369) 将 nil OomKillDisable 设为 false 指针；[启动前复验](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/start.go#L69-L75) 对原 ctr.HostConfig 再调用 verifyContainerSettings，[平台资源检查接线](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/daemon_unix.go#L633-L650) 传入实际 Resources 指针；[不支持时清除](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/daemon_unix.go#L446-L453) 将非 nil OomKillDisable 置 nil，原值为 false 不产生该警告。[cgroup v2 内存能力](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/pkg/sysinfo/cgroup2_linux.go#L77-L88) 明确 OomKillDisable=false；[Info 字段来源](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/info_unix.go#L25-L39) 提供 CgroupVersion 与 OomKillDisable 能力；[inspect](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/inspect.go#L140-L146) 返回 HostConfig 副本。当前工具创建未传 --oom-kill-disable；gateway-trust-db-native-tool.mjs 单侧资源审核本来允许 OomKillDisable 为 false 或 null，gateway-trust-db-native-lifecycle.mjs 规范化全量深比较不允许该变化，且固定诊断词表未列此子路径。若实际同引擎 cgroup 不支持该能力，false→null 是可由源码直接解释的高优先级候选，而非本次历史创建到运行差异的直接观测；不能据此忽略整个 HostConfig 或将其他字段归因于此。

下一步优先同一个已核验 Windows 本机 Runner 只读查询 CgroupVersion 和 OomKillDisable 支持能力及实际 Engine GitCommit。若与条件相符，再独立评审一个不连接原网络、不使用原数据库或数据卷、无凭据、无端口发布、仅本地已固定 AMD64 工具镜像的单容器有限进程复现。使用独立名称和创建标记、固定非 root 身份、只读根文件系统、cap-drop ALL、no-new-privileges、固定资源限制及 --network none、--pull never；先核对同名资源为空、固定镜像身份与本机引擎，创建后同一完整 ID 比较启动前及启动后 HostConfig（重点 false→null，其他差异仍完整脱敏报告），记录真实零退出及保留资源。此机制在共享网络初始化前触发，不必重建 PostgreSQL 实验来证实。新容器创建及启动需另行明确授权，停止/删除如有需要亦独立批准；本批不创建复现入口、不执行或提供未授权变更命令、不碰原四项资源。即使最小复现成功，也只证明本机对应转换；正式候选修复须严格限定创建到运行、同一引擎能力证据及 false→null，拒绝 true、缺失、逆向及其他差异，增加精确子字段诊断和负向回归，保留原全量比较与准入。

本批仅更新证据及源码设计文档。已重新获取错误复盘全文 2595 行并核对相关 E-296/E-298，未逐段重新通读，依 AGENTS.md 不开始代码修改。未执行协作 Node/Vite+、全仓中文/配置/文档门禁、真实 Docker 或数据库操作；维护者本批实际六项原生回归及只读观察为独立通过。E-296 实际根因、修复、完整质量及原生 SCRAM 等后续验收仍未关闭，PR #308 保持 Draft、Assignee adui-dev，不合并、不修改路线。

#### 11.8.123 E-296 实机引擎能力与独立单容器复现（2026-12-14）

维护者 Windows 实际快进至 `890ce184`，固定本机引擎能力只读查询退出码 0：Engine 29.10.1、GitCommit 54cd494、cgroupVersion=2、oomKillDisableSupported=false。与 ADR-0080 §11.8.122 源码机制一致，尚未观测创建态 false 到退出态 null 的真实转换，不将历史 E-296 根因标为关闭。维护者明确同意继续独立无数据库的单容器最小复现。仅允许本机固定镜像原回执及实际镜像检查精确复验、独立名称 adui-scada-e296-oom-repro、固定新创建标签、空名册、linux/amd64、pull never、network none、非 root、只读根、无外部挂载及端口、固定资源限制，未传 oom-kill-disable，使用 Node -e 固定立即零退出程序创建并启动一次。按返回完整 ID 复核创建及零退出态、引擎、原镜像和独立名册，比较完整 HostConfig，仅输出固定已知变化字段、未知变化布尔值及 OomKillDisable 的 false/null，保留新容器。实际创建或启动失败禁止重试、停止、删除或自动补偿；不得操作原数据库双容器、网络或数据卷，不拉取或重建镜像，不访问数据库。独立复现即使成功也不是历史原运行态快照，其他差异必须保留，正式比较修复仍另行评审。

一次性人工取证命令保存在 HARNESS 文档固定围栏内，不新增仓库源码、npm 入口、依赖或默认 ready 项。实际协作 Node 22.16.0 对命令原始字节执行 node --check 通过，使用替身 Runner、镜像回执和文件读口执行九组模拟通过（仅 OOM 转换、无变化、其他已知字段变化、未知字段脱敏、引擎不符、同名残留、不安全 OOM 值、特权、启动失败）；不是 Windows Docker 实机或正式仓库源码质量验收。命令 SHA-256 为 9dfcf422b19e6ccdd39e44f15f8377f0a1ed0f269795b4aa7e027c88263f37af，Git Blob 为 3fd57afd8df4dc1aa1d13553ea9dee9285fa21a5，核对文档内实际命令字节后方可执行。已重新取得 AI_MISTAKES 全文 2597 行并核对相关条目，未逐段重读，故本批不修改仓库源码或生产比较器；仅设计记录及一次性人工命令。正式 Vite+、文档和真实复现尚待维护者验收。保持 PR #308 Draft、Assignee adui-dev、不合并，全部生产及数据库准入 false。

#### 11.8.124 E-296 单容器实证及 OOM 启动转换精确修复候选（2026-12-14）

维护者 Windows 快进至 5335f7bb1d48875d09b0e2a44904249bb328f52c，固定一次性程序 SHA-256 核验和语法检查通过，实机返回 GATEWAY_TRUST_E296_OOM_REPRODUCTION_OBSERVED、退出码 0。Engine 29.10.1、API 1.57、GitCommit 54cd494、cgroupVersion=2、oomKillDisableSupported=false。独立容器完整 ID 59741c48b9958eaf0490d153e9ebae06d677eeb4cca58ce9812fd4aac72a1955，创建标签 b6fe77f8219d285cce72cb2fc931139b，原工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e；创建态 OomKillDisable=false，启动 UTC 2026-12-14T03:50:54.719204898Z，退出 UTC 2026-12-14T03:50:55.135716356Z，ExitCode=0，退出态 OomKillDisable=null。conversionReproduced=true、onlyOomKillDisableChanged=true、hostConfigEqual=false、changedFields=["OomKillDisable"]、unknownChanged=false。独立资源创建并启动，容器保留，未移除、未访问或写入数据库，所有报告准入均 false。由实机单字段差异和 §11.8.122 上游源码共同支持定向修正；不追认历史双容器未留档前后快照或唯一根因已经取得，不关闭修正后真实双容器验收。

本批最小候选修改三个现有 MJS 文件。生命周期模块要求每一过渡的 OomKillDisable 均为明确存在的 false 或 null，新增固定诊断路径 tool.HostConfig.OomKillDisable。仅在 created→running、同一工具完整 ID、原本机同一 run 端口两次独立只读能力证据、固定实机 Engine 29.10.1/API 1.57/GitCommit 54cd494/linux/amd64/cgroup v2/OomKillDisable 支持=false 时，对比较副本中的前值 false 规范为 null；原始快照、指纹、其他 HostConfig、数据库、镜像、名册、网络、生命周期和准入保持原严格比较。以私有 WeakMap 绑定证据与原端口，拒绝复制、同一证据重用为两次、异端口、错工具、无证据、非法值、缺失、逆向及 running→exited 漂移。相等安全值仍按严格比较，不要求兼容证据。宿主启动前先拒绝缺失或非法值；仅创建态为 false 时执行固定 version/info，运行态实际为 null 且有前置证据时才从同一原端口复读，两次运行态查询均受原 15 秒绝对单调期限约束，不增加预算；查询失败或能力不符不给兼容证据，保留固定精确拒绝分类。未改变启动命令、审批、资源限制、网络、单库门禁、退役、业务 SQL 或依赖。

最终实际协作 Linux Node 22.16.0 对两份完整候选原始文件执行 node --check 与 node --test，20/20、零失败/取消/跳过，99.053863ms；新增七项。局部 TypeScript 5.8.3 strict checkJs（本机 Node 类型声明）两文件退出 0，不代表仓库固定 TypeScript/Vite+。实际文件 Git Blob 分别 2064b588ef5c5bfb5b56a575f97023921ecb6e33、5f766b943421fdbe2db192db061e92c3ccbf0890，与待提交候选一致。实际候选宿主启动函数及生命周期源码 V8 适配八组 8/8，覆盖合法转换、前后能力漂移、不支持引擎、相等值、退出变化、其他字段漂移、缺失及非法值启动前拒绝；Docker、登记、快照、管道、时钟、比较为替身，非完整宿主原生测试或真实 Docker。宿主候选 Blob 02ad09d2249c78da991457880036b8a590b260a6。错误复盘全量 2599 行重新获取并程序化逐节检索 292 个段落、审查相关条目，未逐段人工通读；协作容器 GitHub 直连 DNS 失败，未完整恢复工作区，正式 Windows 宿主回归、Vite+、共享配置、中文、文档与 Git 差异检查待执行。不新增依赖、锁文件或脚本入口。

本次只推进比较修复和回归。维护者需集中完成正式质量；原失败双容器及网络、卷和独立复现容器均保留，禁止自动启动、停止、删除、接管或重复运行任何实验。质量通过后，依据本代实际资源身份重新独立评审只读停止计划及后续明确处置，禁止复用上一代目标或摘要；完成相应独立授权和处置后方可评审全新双容器真实回归。独立复现容器本身也未获得删除批准。E-296 原双容器修正后实机、SCRAM、空库预览、业务十二表、目录 ACL、事务、生产准入均未关闭。保持 PR #308 Draft、Assignee adui-dev，不合并。

#### 11.8.125 E-299 正式 Windows 质量关闭及本代失败现场独立处置评审（2026-12-14）

维护者 Windows 在 `b151e55d` 对应格式化工作区实际完成独立观察专项 6/6（72.6786ms，零失败、取消、跳过），中文文案 790 个自有文件、Vite+ 943 个格式文件及 754 个受检文件零警告、Lint 或类型错误、114 份 Markdown 和 Git 差异检查通过。随后四文件格式提交 `30019c0c894ef61cb8c32568c309a42458048a88` 已推送；远端与父提交的四份差异均逐份审查，未发现业务逻辑、固定命令参数、安全约束或测试断言变化。先前 `e9a4f891` 格式化工作区宿主联合专项 244 项（243 通过、1 项既有 Windows Bash 平台跳过、零失败）、七项新增 OOM 回归及 11 个共享配置消费端通过的证据分别保留，不混计独立专项、不声称格式提交重跑完整宿主。E-299 正式质量阻塞关闭，E-296 OOM 定向修复的集中代码质量门禁通过；修正后双容器真实实验仍未执行。

历史独立单容器复现的固定程序 SHA-256 `9dfcf422b19e6ccdd39e44f15f8377f0a1ed0f269795b4aa7e027c88263f37af` 和 Git Blob `3fd57afd8df4dc1aa1d13553ea9dee9285fa21a5` 仍绑定 §11.8.123 原始字节及 `5335f7bb1d48875d09b0e2a44904249bb328f52c` 实测，不绑定 30019c0c 格式化后的 HARNESS 围栏；该历史程序已实际执行一次，不重新核发摘要、不重新启动复现容器。

维护者同意继续原路线，本轮仅授权证据补录与只读处置评审，不推定本代专用卷可永久丢弃或已授权停止。核对 §11.8.122 实际取证，本代创建标签 `0b5c1577b9e24bbf852462c166380c09`；数据库完整 ID `ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9`、PID 77550、启动 UTC 2026-12-14T03:15:00.441736873Z；工具完整 ID `d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544`、启动 UTC 2026-12-14T03:15:22.425370535Z、结束 UTC 2026-12-14T03:15:24.728086839Z、退出 1；网络 ID `15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c`；专用卷 `adui-scada-gateway-trust-data`、创建 UTC 2026-12-14T03:14:24Z。以上均为已留档的历史实机身份，未执行本轮现场复核。已检查 package.json、固定目标选择器、退役 CLI 与编排器：原 `--failed-probe` 和 `--failed-probe-recheck` 绑定已处置的旧代次，不能接管本代，不执行旧入口、不复用旧用途摘要。

本代后续须先取得维护者明确确认该专用实验数据卷可永久丢弃，再依已验收的失败探针处置契约新增独立固定代次选择器、四个专用入口及旧代次/错误确认/额外参数拒绝回归，复用原只读宿主审核、固定原构建报告、镜像身份及分用途 SHA-256 门禁，不允许调用者输入资源身份。原构建报告仍为 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json`，原报告实际字节及摘要须由新入口重新核验，不把历史记录当作本次认证。先完成新增代码的质量验收，独立只读停止计划取得本代新 stopFingerprint 后才独立确认单次 SIGINT 正常关闭；实际零退出后另行生成独立 retirementFingerprint 并确认四阶段非强制退役。失败保留现场，不重试、不强制删除、不接管、不自动重跑。独立 OOM 复现容器 `59741c48b9958eaf0490d153e9ebae06d677eeb4cca58ce9812fd4aac72a1955` 不属于本代双容器处置范围，继续保留。

本轮仅文档补录及源代码/历史证据审查，错误复盘全文已重新取得并筛查相关条目，未逐段重读，按 AGENTS 不开始代码修改。协作环境未运行正式 Vite+ 或文档检查，未访问本机 Docker、数据库、停止或删除资源，未签发实际停止计划或操作摘要；当前无本代新入口。PR #308 保持 Draft、Assignee adui-dev，全部数据库/业务写入/生产准入维持拒绝，不合并、不改变路线。

#### 11.8.126 E-296 本代 HostConfig 失败现场独立固定处置入口候选（2026-12-14）

维护者在明确确认本代专用实验卷 `adui-scada-gateway-trust-data` 可永久丢弃、无需备份的请求后回复同意继续。授权仅对应 §11.8.122 实际取证的创建代次 `0b5c1577b9e24bbf852462c166380c09` 及其两容器、专用卷和专用网络，允许准备本代独立处置入口及只读停止计划，不等于已经停止或永久删除；实际停止与永久退役仍分别核验新用途摘要并独立确认。不包括独立 OOM 复现容器、镜像、其他资源、正式数据库或根 .env。

新增固定选择器 `--failed-probe-hostconfig`，绑定 §11.8.122 已留档的完整数据库、工具、网络 ID、数据库启动代次与 PID、创建标签、卷创建时间、工具起止时间以及原构建报告预期 SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`。原报告路径及历史摘要仅是固定预期，实际入口重新读取标准输入字节、审核回执与镜像、双次复核完整当前现场。原 never-started、failed-probe、failed-probe-recheck 三组固定身份不变，不开放调用方输入资源 ID、创建标签或任意命令。复用原 CLI、宿主 Reader、停止与四阶段退役编排，停止及永久退役用途 SHA-256 不互通，旧代次、错误确认及额外参数拒绝；不改变 OOM 转换、生命周期比较、数据库引导、认证、写入或生产门禁。

四个新增独立入口为 `db:prisma8:gateway:lab:dual:failed:hostconfig:stop:plan`、`db:prisma8:gateway:lab:dual:failed:hostconfig:stop`、`db:prisma8:gateway:lab:dual:failed:hostconfig:retire:plan`、`db:prisma8:gateway:lab:dual:failed:hostconfig:retire`，统一调用现有固定 CLI；共享配置检查逐项断言两组 recheck/hostconfig 的精确映射及排除默认 ready。无新增依赖或锁文件变化。

新增四项正式回归（退役编排文件三项、资源文件一项）：本代完整冻结身份及与旧代次/独立复现容器隔离，固定操作及拒绝混合选择、错误确认和额外参数，使用本代完整身份的合成投影拒绝前两代摘要与跨用途摘要且不调用命令，真实子进程空标准输入及非法参数拒绝。协作环境以实际候选源码 V8 适配执行退役编排 19/19（含新增三项），Node assert、深比较、structuredClone 和 SHA-256 使用替身（SHA-256 实现通过空串及 abc 标准向量）；六个新 CLI 参数场景使用替身 spawn，未启动真实 Node CLI。实际共享配置相关八项入口映射与 ready 排除断言通过，四份 MJS 的 ESM 适配语法解析通过；以原中文检查器逐行判定段执行四份候选文件，零失败。上述局部结果不等于原生 Node/Vite+、全仓中文和文档验收。正式宿主联合预计 248 项（原 244 + 新增 4，既有 Bash 平台跳过 1），以维护者实际日志为准。

维护者先同步提交，执行 vp check --fix、test:gateway:trust:host、config:check、messages:check、vp check、docs:check、git diff --check，确认正式零警告、零错误和新增四项通过后，再以已保留的原构建报告标准输入独立执行本代 stop:plan。原报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 必须保持原始字节，先确认 SHA-256，再用 Windows CMD 标准输入重定向传递，避免文本管道改写编码或换行。预期 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false、数据库访问/写入及全部准入 false，取得本代独立 stopFingerprint、退出 0。该摘要不是停止已执行或永久删除审批；须比对本代完整实际身份，另行确认单次 SIGINT 正常关闭，零退出后再取得新退役摘要。失败保留现场，禁止重试、强制、接管或自动清理，不复用旧入口或摘要，不重跑探针。

协作容器 Node 22.16.0 可用，但 GitHub 直连 DNS 失败，未恢复完整仓库，pnpm/Vite+ 不可用；错误复盘全文重新取得并逐节筛查相关条目，未逐段人工通读。未执行真实 Docker/数据库操作、未停止或删除资源、未签发实际停止或退役摘要。独立 OOM 复现容器继续保留；E-296 修正后实机、原生 SCRAM、后续空库及全部生产准入仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 11.8.127 E-300 原构建报告标准输入摘要与磁盘摘要区分（2026-12-14）

维护者 Windows 实际快进至 `f2b98f73`，完成宿主联合专项 248 项（247 通过、1 项既有 Windows Bash 平台跳过、零失败、取消，15942.3343ms），新增四项及原 OOM 七项全部通过；11 个共享配置消费端、790 个中文文案文件、943 个格式文件及 754 个 Vite+ 受检文件零警告错误、114 份 Markdown 和 Git 差异检查通过。随后实际远端 `1726da34967903400f77f6e48f83545a381863ef` 的两文件差异经核对仅为参数及字符串拼接换行，未发现行为或断言变化。关闭本代固定入口代码质量专项，不重复宿主联合检查。

真实停止计划未启动：维护者执行 §11.8.126 的人工磁盘 Get-FileHash 前置门禁，原报告存在但磁盘 SHA-256 不等于预期，脚本在进入 CMD、正式 CLI 和 Docker 前抛错。实际磁盘摘要未输出，尚不确定具体字节差异。复核 §11.8.104 等历史报告、HARNESS 的 Get-Content -Raw 管道及正式 CLI 的 readOriginalReport：固定 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f` 来自实际标准输入 Buffer 的 SHA-256，而非已核验的磁盘文件摘要。上一批将两者视为相同并改用 CMD 文件重定向是验收方法错误。文本管道编码、结尾换行是候选解释，尚未实机证实，不推定原文件未变或报告损坏。

撤回新增的磁盘摘要必须等于固定输入摘要的人工条件。不修改正式 CLI、固定目标、SHA-256 或原报告，不增加白名单、不重写或重建报告。恢复原 Get-Content -Raw 标准输入路径，Node 用原 2 MiB 边界读取实际字节，输出独立磁盘摘要、输入长度、输入摘要及匹配结果。仅非空、未超限且固定 SHA-256 精确匹配时，将同一 Buffer 直接传入现有固定 CLI 的 `--failed-probe-hostconfig --plan-stop`，不经第二次文本编码；CLI 仍独立核验摘要、原回执、镜像与当前现场。不匹配即退出，不猜测变换、不回显报告正文、不访问 Docker。

本轮协作 Linux Node 22.16.0 实际运行六项独立子进程夹具，均通过：真实固定预期与合成输入不匹配、空输入、匹配字节原样转交、额外换行拒绝、子进程非零退出传播、超过 2 MiB 拒绝。成功夹具核对中文与 CRLF 输入的长度、SHA-256 和完整十六进制字节，四项拒绝均无子进程；子进程为固定测试替身，未调用真实 CLI 或 Docker。测试程序 LF 文件 SHA-256 为 `c1f09e344a7448d74348ad94ed555a120533c8776f086efc9bdb1fa783de2485`，仅绑定本轮局部测试程序，不作为正式原报告摘要。协作环境无 pwsh、pnpm、Vite+，未验证 Windows 管道或全仓质量。

本轮仅更新验收文档，未修改正式代码、依赖、锁文件或审批规则；错误复盘全文重新取得并筛查相关条目，未逐段通读。原 Draft #308、Assignee adui-dev 保持。E-300 实际输入及本代只读停止计划待验收；独立停止、永久退役仍需各自确认。未执行真实 Docker、数据库访问、写入或资源处置；独立 OOM 复现容器继续保留，不合并，不重复已通过的宿主专项。

#### 11.8.128 E-300 Windows 标准输入及本代只读停止计划验收通过（2026-12-14）

维护者 Windows 实际快进 `1726da34` 至 `8ceea4c5b9ca412040afc97dffb18c95e8fc66c2`，`docs:check` 114 份 Markdown 通过。原报告磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`，PowerShell 输出编码 utf-8；实际 Node 标准输入 1361 字节、SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true。经原 Buffer 转交，正式固定 CLI 返回 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN，最终退出 0。证实两种摘要不同，关闭 E-300 验收方法问题；未比较具体差异字节，不推定磁盘报告曾被修改或确定换行差异原因。不再重复已经通过的宿主 247/248（1 既有平台跳过）专项。

计划对应创建代次 `0b5c1577b9e24bbf852462c166380c09`、数据库 ID `ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9`、工具 ID `d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544`、网络 ID `15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c`、卷 adui-scada-gateway-trust-data、数据库启动 UTC 2026-12-14T03:15:00.441736873Z、工具起止 UTC 2026-12-14T03:15:22.425370535Z / 2026-12-14T03:15:24.728086839Z；与 §11.8.126 固定选择器一致。报告数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e、构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60、原报告输入摘要均留档。toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false，数据库访问、写入、认证、集群登记与全部准入仍为 false。实际 stopFingerprint 为 `27f9647c3688246b660b8cbac6b98b4d7d0c2b917bf07138e510453204e9817f`，仅用于本代停止，不能用于退役。

维护者同意继续直接修改仓库。下一步仅准备本代独立实际停止：在原 Windows 仓库根目录独占本机 Docker，以 §11.8.127 已实测的输入包装器再次校验同一 Buffer，仅调用固定 CLI 的 `--failed-probe-hostconfig --stop --confirm-stop-retained-failed-probe-lab 27f9647c3688246b660b8cbac6b98b4d7d0c2b917bf07138e510453204e9817f`。正式入口再次审核原回执、镜像、完整现场，重算并核对本代停止摘要，匹配后仅对固定数据库发送一次 SIGINT，等待零退出并复核全部保留资源；预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolExitCode=1、toolNeverStarted=false、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false、最终退出 0。PostgreSQL 快速正常关闭可能刷写本代专用卷，databaseWritten=false 仅表示处置入口未执行 SQL 写入。任一拒绝、超时或身份漂移保留现场，禁止重试、升级信号、强制删除、重建或接管。实际停止成功并取得完整结果后，才可生成独立只读永久退役计划；须以新 retirementFingerprint 另行确认，按工具容器、数据库容器、专用卷、专用内部网络四阶段精确退役。保留镜像、原构建证据、独立 OOM 复现容器、其他资源及根 .env。

本轮只补录维护者实际日志和审查现有 package.json、固定选择器、确认解析、CLI 与编排器，不修改正式代码、依赖、锁、Schema、镜像、摘要或审批门禁。错误复盘全文已取得并筛查相关条目，未逐段通读；本轮不编写正式代码，不执行新的宿主回归、Vite+ 或全仓文档检查，不访问维护者本机 Docker，不执行停止、删除、数据库访问、认证或写入。E-296 修正后双容器实机、原生 SCRAM、空库预览、业务十二表与生产准入仍未验收。保持 PR #308 Draft、Assignee adui-dev，不合并、不改变路线。

#### 11.8.129 本代 HostConfig 失败现场真实独立停止通过（2026-12-14）

维护者同意继续并在 Windows 实际执行 §11.8.128 固定独立停止命令，快进 `8ceea4c5` 至 `299d43924e707459783529abf60aa1ebfdcc7197`，`docs:check` 114 份 Markdown 通过。原报告磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、PowerShell 输出编码 utf-8；实际标准输入仍为 1361 字节、SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true。同一 Buffer 转交固定选择器与停止确认，使用本代 stopFingerprint `27f9647c3688246b660b8cbac6b98b4d7d0c2b917bf07138e510453204e9817f`。正式 CLI 返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false。维护者粘贴的末行仅显示“本代独立停止退出码：”，数字未完整留档；原命令仅在 Node 退出码为 0 时进入该成功输出分支。依据完整成功 JSON、数据库零退出、已进入成功分支及固定编排器的停止后复核契约，关闭本代独立停止，不重复发送信号；不冒称末行数字已独立取得。

实际报告创建代次 `0b5c1577b9e24bbf852462c166380c09`、数据库 ID `ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9`、工具 ID `d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544`、网络 ID `15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c`、卷 adui-scada-gateway-trust-data、数据库启动 UTC 2026-12-14T03:15:00.441736873Z、工具起止 UTC 2026-12-14T03:15:22.425370535Z / 2026-12-14T03:15:24.728086839Z，及数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e、构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60、原构建报告输入摘要，均与 §11.8.128 已审查计划一致。实际 databaseAccessed、databaseWritten、resourcesCreated、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。databaseWritten=false 仅表示固定处置入口未执行 SQL 写入，正常关闭可能刷写实验卷，不证明物理零写入。

下一步仅执行同一固定选择器的独立只读永久退役计划 `--failed-probe-hostconfig --plan-retirement`（对应 package.json 入口 `db:prisma8:gateway:lab:dual:failed:hostconfig:retire:plan`），沿用原 Windows 仓库根目录、独占本机 Docker 和 §11.8.127 已实机验证的有界标准输入 Buffer 校验。正式 CLI 重新审核原回执、镜像及同代次完整退出态；编排器以两次一致的真实宿主投影、数据库零退出、工具固定非零退出和独立 retire 用途计算新摘要，仅返回 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、diagnosticOnly=true、toolDisposition=FAILED_PROBE_EXITED、toolExitCode=1、resourcesRetained=true、resourcesRemoved=false、新 retirementFingerprint 和退出 0；现有计划报告不单列 containerExitCode，退出态由内部 requireFull 审核。只读计划可能涉及原有镜像临时归档的创建和回收，不执行容器停止、删除、SQL、认证或数据库写入。不得以旧 stopFingerprint 替代新退役摘要，不复用其他代次；本轮尚未取得新摘要，永久删除须在维护者收到实际计划并独立确认后才可推进。四阶段退役仅限本代工具容器、数据库容器、专用卷、专用内部网络；保留两镜像、构建证据、独立 OOM 复现容器、根 .env 及其他资源。失败保留现场，不重试、升级信号、强制清理、重建或接管。

本轮只补录维护者实际停止证据并复核现有固定选择器、CLI、宿主 Reader、退出态比较、分用途指纹、编排器与 package.json，不修改正式代码、依赖、锁、Schema、镜像、固定摘要或审批门禁。错误复盘全文已重新取得并筛查相关条目，未逐段通读；不开始代码修改。未执行新的宿主专项、正式 Vite+ 或全仓文档检查，不访问维护者本机 Docker，不实际停止、删除或访问数据库。不重复已通过的 248 项宿主专项（247 通过、1 既有平台跳过），E-300 继续关闭。E-296 修正后真实双容器复验、原生 SCRAM、空库预览、业务十二表、完整 ACL 与生产准入仍未验收。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 11.8.130 本代 HostConfig 失败现场真实永久退役计划通过（2026-12-14）

维护者 Windows 实际执行 §11.8.129 独立只读永久退役计划，快进 `299d4392` 至 `f19b6c896f4150d18b301351763736878812b6d7`，`docs:check` 114 份 Markdown 通过。原报告磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、PowerShell 输出编码 utf-8；Node 实际标准输入 1361 字节、SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true。正式 CLI 返回 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、diagnosticOnly=true、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、resourcesRetained=true、resourcesRemoved=false，最终退出码 0。本代新 retirementFingerprint 为 `a91aefb8bc6846e8d2bad3cda5cbcc0d200f9776b50ba2969f75434b826dd3ca`，与已使用的 stopFingerprint `27f9647c3688246b660b8cbac6b98b4d7d0c2b917bf07138e510453204e9817f` 分属不同用途；本轮仅关闭真实只读退役计划，不将摘要生成视为永久删除完成。

实际报告创建代次 `0b5c1577b9e24bbf852462c166380c09`、数据库 ID `ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9`、工具 ID `d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544`、网络 ID `15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c`、卷 adui-scada-gateway-trust-data、数据库启动 UTC 2026-12-14T03:15:00.441736873Z、工具起止 UTC 2026-12-14T03:15:22.425370535Z / 2026-12-14T03:15:24.728086839Z，及数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e、构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60、原构建报告输入摘要，均与 §11.8.128～129 已审查报告及固定选择器的相应字段一致。实际 databaseAccessed、databaseWritten、resourcesCreated、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。计划成功由正式 requireFull 门禁核验数据库零退出、PID 为 0、工具固定退出 1、无 OOM/错误及精确名册；计划 JSON 不单列数据库退出码，不将未输出字段伪作本次日志。

维护者在收到本代实际只读永久退役计划后同意继续。§11.8.126 已记录本代专用实验数据卷可永久丢弃且无需备份的范围；本轮仅准备由维护者本人在原 Windows 仓库根目录、独占本机 Docker 时显式执行的独立确认命令 `--failed-probe-hostconfig --retire --confirm-delete-disposable-retained-failed-probe-lab a91aefb8bc6846e8d2bad3cda5cbcc0d200f9776b50ba2969f75434b826dd3ca`，不代为执行，不扩大授权。沿用 §11.8.127 已实机验证的同一有界标准输入 Buffer 门禁及原 CLI，不修改原报告或其固定摘要。正式入口在任何删除前重新审核原回执、镜像、完整退出态和实际名册，双次稳定读取并重算独立 retire 用途摘要；仅完全匹配时按固定工具容器、零退出数据库容器、专用数据卷、专用内部网络顺序执行四次非强制删除，每步前后双次复核且严格核验剩余资源。第三步将永久丢弃该专用实验卷数据，不涉及任何其他卷、正式数据库、两镜像、原构建证据、独立 OOM 复现容器或根 .env；若当前不再同意丢弃该卷，不得执行。任何拒绝、超时、漂移或部分删除保留剩余现场，不重试、不跳步、不强制、不另行手工清理、不重建或接管。成功预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true、toolRemoved=true、databaseRemoved=true、volumeRemoved=true、networkRemoved=true、imagesRetained=true、originalBuildEvidenceRetained=true、dataVolumeContentVerified=false、最终退出 0。该结果仅证明本代固定退役完成，不构成业务数据验证、数据库认证或生产准入。只有取得并审核实际成功报告后，方可独立评审下一代 OOM 修正后真实双容器复验，不自动重跑。

本轮只补录维护者实际只读计划证据并核对现有固定选择器、CLI、宿主 Reader、退出态审核、分用途指纹、四阶段编排与 package.json，不修改正式代码、依赖、锁、Schema、镜像、固定摘要或审批门禁。错误复盘全文已重新取得并筛查相关条目，未逐段通读；不开始正式代码修改。未执行新的宿主专项、正式 Vite+ 或全仓文档检查，不访问维护者本机 Docker，不实际删除、停止或访问数据库。不重复已通过的 248 项宿主专项（247 通过、1 既有平台跳过），E-300 继续关闭。E-296 修正后真实双容器复验、原生 SCRAM、空库预览、业务十二表、完整 ACL 与生产准入仍未验收。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 11.8.131 本代 HostConfig 失败现场真实永久退役完成及 E-296 修正后双容器复验（2026-12-14）

维护者明确同意继续并在 Windows 实际执行 §11.8.130 本代固定永久退役命令，快进 `f19b6c89` 至 `2de435299eb31b8b9020e77e2a912f0ba7288138`，`docs:check` 114 份 Markdown 通过。原报告磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、PowerShell 输出编码 utf-8；实际标准输入 1361 字节、SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true，以同一 Buffer 传递正式入口及独立退役摘要 `a91aefb8bc6846e8d2bad3cda5cbcc0d200f9776b50ba2969f75434b826dd3ca`。实际返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true、toolRemoved=true、databaseRemoved=true、volumeRemoved=true、networkRemoved=true、imagesRetained=true、originalBuildEvidenceRetained=true、dataVolumeContentVerified=false、最终退出 0。关闭本代真实四阶段永久退役及固定资源无残留专项，不重复清理、不复用本代操作摘要；卷内容未验证或备份，不推定物理安全擦除。

实际报告创建代次 `0b5c1577b9e24bbf852462c166380c09`、数据库 ID `ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9`、工具 ID `d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544`、网络 ID `15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c`、卷 adui-scada-gateway-trust-data、数据库启动 UTC 2026-12-14T03:15:00.441736873Z、工具起止 UTC 2026-12-14T03:15:22.425370535Z / 2026-12-14T03:15:24.728086839Z，及数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e、构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60、原构建报告输入摘要均与 §11.8.128～130 报告及固定选择器一致。toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1，databaseAccessed、databaseWritten、resourcesCreated、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。本代处置不包括独立 OOM 复现容器 59741c48b9958eaf0490d153e9ebae06d677eeb4cca58ce9812fd4aac72a1955；不宣称本轮独立复查该容器或其他 Docker 项目。

维护者提交实际成功报告并同意继续。依据 §11.8.124～130 已完成的单容器真实转换取证、定向修正、正式 Windows 质量及本代退役，下一步仅准备由维护者本人在原 Windows 仓库根目录、独占本机 Docker 时显式执行一次的固定双容器入口 `scripts/gateway-trust-db-dual-run.mjs --confirm-create-gateway-trust-dual-resources --confirm-bootstrap-gateway-trust-dual-database --confirm-start-gateway-trust-dual-probe`（package.json 对应 `db:prisma8:gateway:lab:dual:probe`）。沿用 §11.8.127 已实机验证的标准输入 Buffer 及原固定 SHA-256；直接以 Node 启动实际 MJS 并传入三项完整确认，避免再次经过文本管道。该入口确实创建全新独占网络、卷和两个容器、引导 PostgreSQL 19 专用实验空库并运行固定原生 Node 探针；引导涉及实验数据库访问与必要持久写入，不是业务 Schema 初始化。正式入口独立审核原回执、已评审工具镜像及数据库镜像、空资源名册，在批准及凭据准备后再次复核，新的创建代次不得复用已退役资源身份或旧处置摘要。不重建镜像、不更改正式数据库、根 .env 或其他项目；不执行业务十二表 DDL/DML、检查角色授权、真实设备或生产操作。

已核对当前 gateway-trust-db-host.mjs（Blob 02ad09d2249c78da991457880036b8a590b260a6）与 gateway-trust-db-native-lifecycle.mjs（Blob 2064b588ef5c5bfb5b56a575f97023921ecb6e33），仍为 §11.8.124 定向候选；仅在 created→running 同一工具及同一端口的两次固定能力证据均成立（Engine 29.10.1/API 1.57/GitCommit 54cd494/linux/amd64/cgroup v2/OomKillDisable 支持=false）时，比较副本允许 OomKillDisable=false→null，不改变原始快照或指纹，不放宽其他 HostConfig 字段、运行→退出过渡或任何安全门禁。若实际环境漂移导致证据不足，保持原拒绝，不扩大兼容范围。此前 248 项宿主专项 247 通过、1 既有平台跳过及 OOM 七项回归已经取得，不重复。

成功预期 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE、limitedNonProductionOperationsConfirmed=true、databaseBootstrapHandoff=true、toolCreationVerified=true、toolProbeCompleted=true、toolExitSnapshotMatched=true、databaseLocalAttachmentClosed=true、hostSecretLeaseReleased=true、resourcesCreated=true、experimentDatabaseInitialized=true、databaseAccessed=true、databaseWritten=true、最终退出 0；resourcesRemoved、businessSchemaWritten、databaseAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession、runtimeIsolationVerified、baselineCatalogVerified、baselineAclVerified、layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved 及全部准入仍 false。实际入口成功报告不输出单独的 OOM 转换命中标志或新资源完整 ID，不把探针通过等同于证明本次必经兼容分支或历史失败唯一根因。成功仍保留新现场，不声称关闭本地附着后远端数据库仍运行或已经回收；须独立核查真实状态与身份后再评审原生同连接 SCRAM。若失败，仅保留完整固定脱敏主阶段、数据库/工具子阶段、管道阶段、回收证据及适用工具过渡拒绝标签；不打印原始 inspect、口令或环境，不重试、停止、自动删除、重建或接管，不复用旧代次。

本轮只补录维护者实际退役证据，复核现有 package.json、双容器固定入口、三项确认解析、有限镜像评审、宿主 OOM 定向比较、原报告读取和编排结果契约；不修改正式代码、依赖、锁、Schema、镜像、固定摘要或审批门禁。错误复盘全文已重新取得并筛查相关条目，未逐段通读；不开始正式代码修改。未执行新的宿主专项、正式 Vite+ 或全仓文档检查，不访问维护者本机 Docker，不实际创建、引导、停止、删除、访问或写入数据库。E-300 继续关闭；E-296 修正后真实双容器、原生 SCRAM、45 项空库新增对象预览、业务十二表、完整 ACL、事务及生产准入仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 11.8.132 E-296 修正后真实双容器复验通过及成功现场只读取证（2026-12-14）

维护者 Windows 实际执行 §11.8.131 原构建报告标准输入及三项独立确认，快进 `2de43529` 至 `756a49b41ea991a1eca89ae7a4553cd829c7d59b`，`docs:check` 114 份 Markdown 通过；磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、PowerShell 输出编码 utf-8、实际标准输入 1361 字节及固定 SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true。正式入口返回 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE、databaseBootstrapHandoff=true、toolCreationVerified=true、toolProbeCompleted=true、toolExitSnapshotMatched=true、databaseLocalAttachmentClosed=true、hostSecretLeaseReleased=true、limitedNonProductionOperationsConfirmed=true、resourcesCreated=true、resourcesRemoved=false、experimentDatabaseInitialized=true、databaseAccessed=true、databaseWritten=true、最终退出码 0。按实际成功契约关闭 E-296 修正后真实双容器运行及退出路径阻塞，保留 §11.8.124 独立单容器真实 OOM 证据和正式宿主 247/248（1 既有平台跳过）质量；不重复启动或重建镜像。成功报告不单列本次 OOM 兼容分支命中标志及新资源 ID，不追认历史原始前后快照或唯一根因。

实际原生工具 nativeImageId 和 nativeTargetDigest 均为 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e，nativeManifestDigest=sha256:e9947f0a7b20efad7b43c0f4434aa8b067f393f26685247b84eadc811182139e，nativeConfigDigest=sha256:d68d5886e2ad2cd9ed76fd3441b4748c987a0c5d4de168388473ed55d1398498，buildMetadataDigest=sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60；buildMetadataBound、retainedEvidenceRechecked、localImageIdentityBound、archiveReclaimed 均 true，与固定评审身份一致。layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、remoteRuntimeAfterDetachVerified、reusableSession、databaseAuthenticated、databaseBackendsReclaimed、businessSchemaWritten、runtimeIsolationVerified、baselineCatalogVerified、baselineAclVerified、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。实际引导写入仅为专用实验库，不属于业务十二表初始化。

维护者同意继续。依 §11.8.131 成功后独立观察边界，本轮仅准备一次新代次有限 Docker 目录观察。现有 `db:prisma8:gateway:lab:dual:observe` 的 reviewIdentity 明确要求数据库 running 且工具退出 1，不适用于本次成功工具退出 0；单容器 diagnose-retained、空资源预检和旧固定退役入口均不适用于当前成功双容器。不修改这些门禁。复用仓库现有 createLocalDockerRunner 的 Windows 本机命名管道校验，查询固定两容器、网络、卷及引擎的有限字段；同一进程两次稳定读取，核对新创建标签、原容器镜像引用、项目和创建标签名册、唯一卷引用、网络成员及未发布端口；数据库正常运行与正常退出均可如实观察，工具应为零退出。仅回显固定安全字段、完整资源 ID、时间和检查布尔值，不输出原始 inspect、环境、凭据、路径或日志，不调用 exec、top、SQL、start、stop、rm、pull 或 build。本次目录观察不需要原构建报告再次输入，也不签发任何操作授权或恢复原 WeakMap、附着及已回收的凭据租约。新代次及其卷未获得永久丢弃授权；保留独立 OOM 复现容器、两镜像、构建证据、根 .env 及其他资源。

预期 GATEWAY_TRUST_DUAL_POST_PROBE_OBSERVATION、stable=true、matched=true、rosterMatched=true、databaseLifecycleMatched=true、toolLifecycleMatched=true、networkMatched=true、portsMatched=true、readOnly=true、diagnosticOnly=true，数据库当前状态可为 running 或正常 exited，工具 exited/exitCode=0，输出新创建代次、完整 ID、实际起止时间、卷创建时间与退出码 0。matched 仅指本命令列明的有限目录条件，不等同于完整宿主安全门禁、镜像内容验证、远端 PostgreSQL 主进程就绪、集群认证、后端回收或准入；container Image 引用不是独立平台镜像复验。不匹配、异常状态、漂移或查询失败保留现场及脱敏结果，不重复执行、不接管、不重新引导、不重跑固定探针。取得新身份与实际状态后，另行评审原生同连接 SCRAM 的同进程新租约、真实身份与回收闭环；原租约不可复用。

本轮仅文档更新并复核当前正式源码，错误复盘全文重新取得、程序化分节筛查并核对相关 E-294～300 条目，未逐段通读，不修改仓库正式代码、依赖、锁、Schema、镜像或审批门禁。HARNESS 的一次性只读命令以同一程序正文在协作 V8 中去除两个 import 后使用固定端口与深比较替身验证七种场景（正常运行、正常退出、两读漂移、已退役代次拒绝、工具非零退出、额外项目容器、查询失败脱敏），7/7；不代表原生 Node ESM、真实 Docker 模板解析、Windows 或完整宿主验证。未访问维护者本机 Docker，未运行新正式宿主回归、Vite+ 或全仓 docs:check，未创建、启动、停止、删除资源或访问数据库。E-296 实机路径已通过，实际新代次远端状态、原生 SCRAM、45 项空库新增对象预览、业务十二表、完整目录 ACL、事务与生产准入仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 11.8.133 E-301 成功现场引擎只读取证修正（2026-12-14，待实机复验）

维护者 Windows 快进 `756a49b4` 至 `3fd48cd7138c5dee3b6e6398a11a0bdfb4b34d43`，实际 `docs:check` 114 份 Markdown 通过；执行 §11.8.132 一次性成功现场只读观察，报告“引擎只读查询”失败，退出 1，未取得新代次 JSON。该失败发生在资源目录检查之前，不推翻已通过的 E-296 双容器运行及退出路径，也不证明数据库已停止、启动或可连接。

核对仓库 `scripts/gateway-trust-db-native-lifecycle.mjs` 及此前实机 §11.8.123：`version --format '{{json .Server}}'` 解析后使用 `server.ApiVersion`；Docker CLI 上游 Go `serverVersion` 字段是 `APIVersion`，JSON 标签才是 `ApiVersion`（[上游源码变更 bff56f04](https://github.com/docker/cli/commit/bff56f04935b5b4ec08511d15aba732204ff1278)）。原 `.Server.ApiVersion` 模板访问错误可在 Go text/template 独立结构体夹具确定复现；实际 Windows 脱敏日志未保留 Docker stderr，不将该证据冒称 Windows 唯一失败原因。恢复已实机通过的整段 Server JSON 读取，并仅投影原五个版本字段，要求三项版本字符串类型，分开版本与能力查询阶段，不回显原始 JSON 或异常。另将 `len .HostConfig.PortBindings` 改为原宿主惯用 JSON 投影及 JS 显式 null/空对象校验；端口字段也必须为 null 或对象且无发布，拒绝缺失、数组及非空绑定。此为预防性修正，非本次 Windows 已观察到的第二个故障。其他身份、生命周期、两次稳定性、名册、网络及准入门禁不变。

协作 Linux Node 22.16.0 由维护者实际粘贴的原围栏提取同一正文，原生 `node --check` 通过；新围栏 LF 正文 FNV-1a（UTF-16 码元）`5320c386` 与本地执行候选一致。独立 Go text/template 夹具实际拒绝旧字段、正确输出新 Server JSON，并正确投影 null、空和非空绑定；不是完整 Docker CLI/Windows 实测。原生 Node ESM 子进程使用固定 Docker runner 替身执行 13/13：正常运行、正常退出、双读漂移、已退役代次、工具非零、额外容器、版本查询失败、版本 JSON 失败、能力查询失败、API 缺失、非空绑定、非法绑定、端口发布，均符合退出/脱敏及适用的只读状态契约。未执行真实 Docker 或全仓正式质量链。

本轮只修订 HARNESS 原一次性观察围栏及关联证据文档；错误复盘全文已重新取得并核对相关尾部记录，未逐段通读，不修改正式 MJS、package.json、依赖、镜像、Schema、固定摘要、生产门禁或路线。允许维护者仅执行本修正版独立只读观察一次；无需原报告、构建、248 项宿主回归或双容器探针。仍须返回完整 JSON、退出 0；失败保留现场、不再次重试、不启动、停止、删除、引导、接管、访问数据库或复用凭据。新代次身份、远端实际状态、原生同连接 SCRAM、空库预览、业务十二表、完整 ACL、事务与准入仍未验收；原 PR #308 保持 Draft、Assignee adui-dev、不合并。

#### 11.8.134 E-301 实机关闭及保留成功代次原生认证设计（2026-12-14）

维护者 Windows 已在 `1c191834a156240618f67e70de35691e028a9c9e` 快进并完成 114 份 Markdown 检查。随后直接复制的围栏仍为旧版本，未执行修正版；PowerShell 文本提取校验又在“观察程序不是 E-301 修正版”处拒绝，未进入 Docker 查询，具体失败条件未输出，不认定中文编码是唯一原因。维护者改用 Node 直接读取固定 Git Blob 原始 Buffer，核对 Git SHA-1、HEAD、文档 Blob `43370a3386afcc3deadb2b9d5c3a18c81bdbbd5b`、LF 正文 FNV-1a `5320c386`，以同一 UTF-8 正文 Buffer 传入原生 ESM 子进程，实际输出 VERIFIED、GATEWAY_TRUST_DUAL_POST_PROBE_OBSERVATION 及退出 0。stable、matched、rosterMatched、databaseLifecycleMatched、toolLifecycleMatched、networkMatched、portsMatched、readOnly、diagnosticOnly 均 true；resourcesCreated、resourcesRemoved、resourcesStarted、resourcesStopped、databaseAccessed、databaseWritten、reusableSession、databaseAuthenticated、productionAdmitted 均 false。关闭 E-301 修正版实机及 E-302 验收提取路径阻塞，不重复观察、原探针或引导。

实际报告原字段记录如下（根据维护者粘贴的 JSON 重排，非新增查询或签名凭据）：

```json
{
  "status": "GATEWAY_TRUST_DUAL_POST_PROBE_OBSERVATION",
  "stable": true,
  "matched": true,
  "engine": {
    "version": "29.10.1",
    "apiVersion": "1.57",
    "gitCommit": "54cd494",
    "os": "linux",
    "arch": "amd64"
  },
  "capability": {
    "cgroupVersion": "2",
    "oomKillDisableSupported": false
  },
  "creationId": "69f7cf837d51a25cf627bbfa91a452eb",
  "database": {
    "id": "8ba2601f11b7e770aae7df1cb1c5f0905851bb2a3199db1edc95ad81f02ce45b",
    "image": "sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e",
    "status": "running",
    "running": true,
    "pid": 84108,
    "createdAt": "2026-12-14T07:38:01.207294797Z",
    "startedAt": "2026-12-14T07:38:32.555813376Z",
    "finishedAt": "0001-01-01T00:00:00Z",
    "exitCode": 0,
    "oomKilled": false,
    "errorFree": true,
    "restartCount": 0
  },
  "tool": {
    "id": "97774ad0433ec17e59de7f723e385a3132d152998eb55ccc9546806f7364c528",
    "image": "sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e",
    "status": "exited",
    "running": false,
    "pid": 0,
    "createdAt": "2026-12-14T07:38:11.749778357Z",
    "startedAt": "2026-12-14T07:38:55.221218889Z",
    "finishedAt": "2026-12-14T07:38:59.908933127Z",
    "exitCode": 0,
    "oomKilled": false,
    "errorFree": true,
    "restartCount": 0
  },
  "network": {
    "id": "832a139eee3db21528fde8bedb818bf9e2f0dfd797c998de5e78312da272c158",
    "internal": true,
    "memberIds": ["8ba2601f11b7e770aae7df1cb1c5f0905851bb2a3199db1edc95ad81f02ce45b"]
  },
  "volume": {
    "name": "adui-scada-gateway-trust-data",
    "createdAt": "2026-12-14T07:37:56Z"
  },
  "rosterMatched": true,
  "databaseLifecycleMatched": true,
  "toolLifecycleMatched": true,
  "networkMatched": true,
  "portsMatched": true,
  "readOnly": true,
  "diagnosticOnly": true,
  "resourcesCreated": false,
  "resourcesRemoved": false,
  "resourcesStarted": false,
  "resourcesStopped": false,
  "databaseAccessed": false,
  "databaseWritten": false,
  "reusableSession": false,
  "databaseAuthenticated": false,
  "productionAdmitted": false
}
```

实际创建代次 `69f7cf837d51a25cf627bbfa91a452eb`，数据库 ID `8ba2601f11b7e770aae7df1cb1c5f0905851bb2a3199db1edc95ad81f02ce45b`（镜像 `sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e`），工具 ID `97774ad0433ec17e59de7f723e385a3132d152998eb55ccc9546806f7364c528`（镜像 `sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e`），网络 ID `832a139eee3db21528fde8bedb818bf9e2f0dfd797c998de5e78312da272c158`，卷 `adui-scada-gateway-trust-data` 创建 UTC 2026-12-14T07:37:56Z。数据库创建/启动 UTC 2026-12-14T07:38:01.207294797Z / 2026-12-14T07:38:32.555813376Z，running、PID 84108、finishedAt 为零时间、exitCode 0；工具创建/启动/结束 UTC 2026-12-14T07:38:11.749778357Z / 2026-12-14T07:38:55.221218889Z / 2026-12-14T07:38:59.908933127Z，exited、PID 0、exitCode 0。两者 OOM=false、errorFree=true、restartCount=0；internal 网络成员仅上述数据库完整 ID。Engine 29.10.1/API 1.57/GitCommit 54cd494/linux/amd64/cgroup v2/OomKillDisable 支持=false。该报告仅证明观察时刻的有限 Docker 目录及远端容器生命周期，不是当前持续运行保证、数据库主进程就绪、集群身份、认证、空库、后端回收或完整隔离证据，也不签发或恢复运行记录。

源码审查：`gateway-trust-db-bootstrap.mjs`（Blob c3f9c2c945796e7f96f2ed5a8a815e08cbcd4baa）在数据库容器自身 64 KiB tmpfs 保留 owner/inspector 两份 0600、999:999 的 pgpass 文件，临时 init/maintenance 文件在交接前移除；当前存在性与权限尚未实测，检查角色尚未创建。`gateway-trust-db-host.mjs`（02ad09d2249c78da991457880036b8a590b260a6）原 verifyGatewayTrustDbDualDatabaseRunning 依赖同一 WeakMap、原附着和有效租约；本代成功后均不可重建。`gateway-trust-db-initial-session.mjs`（30161373755a2c1d5d47abe0e314687a1352d49d）原独立集群登记也依赖原运行态对象，不能接受自报 systemIdentifier。`gateway-trust-db-psql.mjs`（6c35d0d6cf7fa2da7c83937581bebe12de4837ef）已有固定容器内 postgres 用户、PGPASSFILE、PGREQUIREAUTH=scram-sha-256、回环及只读设置候选，仅可在新独立宿主门禁和操作授权后复用其固定参数/查询，不可把 psql 认证替代原生认证。

原 `gateway-trust-db-native-entry.mjs`（17d20ee4dfc3aedd84342740a84390dbfed1c7db）只接受 READY/FINISH/DONE 探针，不读口令或连接数据库；Dockerfile（1f7555204417fe5106e6dbeac287926241125057）仅复制该入口，默认 /bin/false。`gateway-trust-db-native-auth-transport.mjs`（4e6b89d328c675377db9b72f56b023bb846821d6）启动帧为合成 adui_scram_probe，`gateway-trust-db-native-control-handoff.mjs`（1b21bdd00b29f7bf7e578102fce4d11ba24ea466）仅合成 SELECT 1；不得直接绑定真实 socket 或改报告布尔值充当真实认证。`gateway-trust-db-native-session.mjs`（6dfa76d00e8bcaa3626728a595665a1c5e3b6027）已固定两次事务身份、PID/后端启动时间/事务时间、SYSTEM_USER、回环、服务设置及 ROLLBACK/驱动关闭候选，返回 clientScramRequired、nativeConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed 等仍 false。

仅提出待实现、待独立评审的保留现场认证方案，不变更现有阶段顺序。新入口先在同一本机固定端口两次完整复核本代身份、精确镜像与构建回执、数据库实际生命周期/启动时间、隔离配置、唯一卷引用、内部网络及固定名册；旧有限观察 JSON 只用于选择本代，绝不作为可消费授权。发现漂移即拒绝，不启动已退出工具、不恢复旧记录、不重试。保持原数据库、原工具、网络、卷和独立 OOM 复现现场；无需重新引导。

独立集群登记候选：先实现只针对本成功代次的宿主只读登记，复用现有固定 psql 参数与安装身份初始事务查询，登记实际 systemIdentifier、原宿主指纹及一次性同进程身份；限制固定 owner、专用实验库、IPv4 回环、SCRAM 与只读事务，确认实际空库、HBA、角色与设置，记录该独立连接回收。不得把旧 WeakMap 重新填充、操作方传入标识、容器 PID 或 PostgreSQL 容器镜像当作实际集群身份。此项涉及真实数据库访问，须另行批准；原生同连接认证仍需独立取证。

凭据交接候选：仅在明确批准后，由固定数据库容器内受限程序验证实际 tmpfs 和 owner pgpass 的文件类型、UID/GID、0600、非符号链接、单硬链接、精确内容结构及长度；不读取检查身份口令。原宿主 NTFS 租约保持废止，不生成新的随机口令假装能认证已有 owner，不轮换密码、不写库。若允许使用数据库容器内尚存的原引导 owner 口令，须创建全新一次性有界内存交接，固定私有管道、独立工具标准输入及完整清零/关闭证据；不输出原始凭据、摘要、文件内容、连接串，不传 argv/env，不写宿主文件、日志、持久卷或共享目录，不以通用 docker exec/cat 暴露读取接口。实际凭据文件缺失、权限不符或该使用未获批准则停止；其他恢复或轮换须另行评审。这里是新租约生命周期，不是新的数据库密码，也不是恢复旧宿主租约。

原生工具候选：保留原零退出工具及镜像和原构建报告。新建独立认证专用固定入口、镜像及独立构建材料/回执审查，复用已锁定原生 SDK/pg 依赖，不修改原探针镜像身份。待评审的拓扑允许本代在原两容器之外临时增加唯一认证工具；独立命令和新的精确三容器名册及阶段门禁须单独实现和批准，不能放宽旧双容器门禁。认证工具只共享固定数据库完整 ID 网络命名空间，无发布端口、数据库卷/宿主挂载、额外能力、特权、外部网络或任意命令；延续非 root、只读根文件系统、固定预算及默认不可执行。创建、启动与处置各自明确授权，保留原工具作为证据，不在本轮创建或启动。

同一实际连接候选：固定 pg Client 独占一个受控 TCP 传输，禁止池、重连、DNS/目标覆盖和认证回退；实际启动帧固定 owner/专用库、只接受 SCRAM-SHA-256，门禁审核完整协议顺序，要求真实客户端验证服务器签名且 AuthenticationOk/ReadyForQuery 成立。将已认证同一 Client 交给固定 RC25 公开 Control Driver，不开放任意 SQL、第二连接或替代驱动；以独立登记的实际集群 ID 对照两次身份、PID+backend_start、事务时间、SYSTEM_USER、回环、只读设置及固定原生查询，实际核对命令标签和回滚，再单次关闭物理连接。逻辑 Driver.close、客户端退出、Docker 附着关闭或 pid 消失均不能单独证明后端回收；由独立受控观察连接查询固定 PID+backend_start 的消失并核对观察连接自身回收，证据不足保留 false。先完成身份专项，不并入 45 项预览、业务十二表、检查角色、ACL 写入或生产准入。

开发验收顺序：先读完当前错误复盘及适用规范，完成真实固定身份/传输候选及负向回归（旧记录、漂移、缺失凭据、非 SCRAM、服务器签名失败、额外连接、同连接身份变化、回滚/物理回收失败、输出泄露），再独立审查构建材料及本机质量。仅在代码、实际镜像与操作范围获批准后提供短固定 CLI 给维护者，按新实机证据推进；不再把需执行的正式程序仅放在长 Markdown 围栏。当前没有真实认证入口或执行许可，不要求维护者再执行历史程序。

本轮仅补录真实观察和源码设计评审。错误复盘全文已重新取得并核对尾部相关记录，未逐段通读；按 AGENTS.md 不修改正式 MJS、依赖、镜像、配置、Schema、现有门禁或路线。重新读取远端源码并核对原文 Blob、观察围栏 FNV 与实测身份格式；未运行新的正式 Node 专项、Vite+、全仓文档检查、真实 Docker、数据库访问或资源操作。独立原生 SCRAM、45 项空库新增对象预览、业务十二表、完整目录 ACL、事务与生产准入继续未验收；本轮不是启动、密码读取、数据库访问、资源处置或合并授权。PR #308 保持 Draft、Assignee adui-dev。

#### 11.8.135 保留成功代次独立宿主登记候选（2026-12-14）

本批按 ADR-0080 §11.8.134 固定已取证成功代次 `69f7cf837d51a25cf627bbfa91a452eb`，新增 `scripts/gateway-trust-db-retained-auth-state.mjs` 及五项 Node 回归，并在 `gateway-trust-db-host.mjs` 接入独立 registerGatewayTrustRetainedAuthHost / consumeGatewayTrustRetainedAuthHost。旧运行记录、租约、探针、退役门禁和现有镜像、依赖不变。固定完整数据库、工具、网络 ID、卷创建时间、原标准输入报告 SHA-256 和两容器实际生命周期；复用已评审工具镜像原对象、原回执复验端口、选定平台镜像、引擎能力、registeredSnapshot、工具零退出审核、共享网络来源、PostgreSQL 主进程名和外部引用核验。只计算用途隔离 SHA-256，不输出完整目录、环境、路径、凭据或原始异常。此候选尚未装配真实 CLI 及原回执读取，未签发真实数据库访问、凭据使用或新资源操作许可。

登记与消费分别双次独立读取，指纹必须一致；同一运行端口仅允许尝试登记一次，WeakMap 仅绑定本实例原始冻结对象、原端口和读取器。复制、序列化、跨登记器、跨端口、已消费、漂移及异常拒绝；消费开始即废止原记录，失败不恢复。报告的 clusterIdentityVerified、databaseAuthenticated、databaseAccessed、databaseWritten、databaseBackendsReclaimed、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。进程内记录不提供跨进程、外部并发或实际 PostgreSQL 身份认证保证；无真实连接、新凭据交接或第三个容器。下一步完成新宿主完整仓库回归与独立实际集群登记候选，不把宿主证据当作 SCRAM 认证。

协作 Linux Node 22.16.0 两个完整新文件 node --check、原生 node:test 5/5（零失败、取消、跳过）、TypeScript 5.8.3 strict checkJs 通过；模块 Blob d0b887ad48e02864559b2bf7edf2ceea4b9e5681、测试 Blob 3ab68e3ed8c496fb9a3fde3b803444ba3c69dcc9 与本地实测文件一致。宿主新增接线片段 4625 个 UTF-16 码元、FNV-1a 55227227，与实际 Node 片段夹具一致；使用现有宿主依赖替身验证正常登记/消费四读、引擎/生命周期/共享网络/主进程/外部引用拒绝、回执失败、消费漂移，4/4。片段测试不是完整宿主文件或真实 Docker 实测。宿主联合脚本及共享配置精确断言同步加入新专项；未执行 Windows 全仓宿主、Vite+、中文、文档或真实 Docker/数据库操作。错误复盘全文已取得并逐节程序化扫描，结合相关防复发规则和当前源码核查；未声称逐段人工通读或正式质量链通过。PR #308 保持 Draft，不合并。

#### 11.8.136 保留成功代次独立集群离线候选接线（2026-12-14）

维护者 Windows 在 `7a00c92c1c5b34446f5eb32d70ff365da4c037eb` 实际独立宿主登记 5/5、Vite+ 945 个格式文件及 756 个受检文件零警告/Lint/TypeScript 错误、共享配置 11 个消费端、中文文案 792 个文件、Markdown 114 份、Git 差异检查退出 0。维护者推送 `b0605acebd3cfda8083805978c6584459bca131b`，远端差异仅 ADR-0080 JSON 数组排版，未发现业务或门禁变化。此前完整宿主联合回归及真实宿主登记仍未执行。

本批完成独立集群离线候选接线：`gateway-trust-db-retained-auth-state.mjs` 在原一次性消费基础上增加 beginCluster 范围，原 WeakMap 记录在查询前永久消费，首尾分别双次读取原指纹（含初次登记共六读），查询失败也执行末次复核，范围结束后禁止恢复。新增 `gateway-trust-db-retained-cluster-state.mjs`，绑定原端口、成功代次、宿主指纹及固定初始查询审核报告，仅接受无符号 64 位十进制集群标识和精确报告结构；并发、重复登记、复制、序列化、跨登记器、换端口及漂移拒绝。消费只返回历史冻结候选，不恢复宿主范围或签发连接许可。

新增 `gateway-trust-db-retained-cluster-session.mjs`，复用 gatewayTrustBootstrap、原成功代次完整数据库 ID、buildGatewayTrustPsqlArgs、listGatewayTrustInitialStatements 与 verifyGatewayTrustInitialConnection。仅向离线连接替身传递冻结的固定参数及语句列表，不装配 startPiped、真实 psql 执行端口或 CLI；不接受操作者指定数据库、角色、SQL 或集群 ID。实际审核器在替身连接上核对同一事务两次安装身份、集群及后端、SCRAM、回环、初始角色/四库/Schema/locale/public ACL/HBA 文件和 23 类空库目录，并确认回滚和传输关闭。宿主 createGatewayTrustRetainedClusterHostCandidate 绑定原私有登记器；候选报告 diagnosticOnly=true，clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。替身事务证据不证明真实数据库状态、认证或远端后端回收。

协作 Linux Node 22.16.0 重新执行上一轮三个候选完整文件语法、TypeScript 5.8.3 strict checkJs 及原生 Node 7/7（零失败/取消/跳过），三份文件 Git Blob 与本地原件一致。固定初始审核器、空库目录、psql 参数生成器、新装配及宿主新增接线片段的 V8 适配测试 12/12，其中原初始审核 8 项、新接线 4 项（含实际宿主函数片段伪造登记拒绝）；使用离线查询、Node 断言和深比较替身，不是完整 Node 宿主文件、真实 Docker、psql 或 PostgreSQL 实测。新增核心测试接入 test:gateway:trust:host，并同步共享配置精确断言；三项初始接线测试进入原 test:gateway:trust:boundary，一项宿主接线测试进入原宿主用例。正式 Windows/Vite+、全仓中文、配置、文档及完整联合测试待验收。编码前重新取得 2636 行错误复盘全文并程序化逐节筛查相关条目，未完成逐段人工通读。无依赖、锁文件、镜像、数据库 Schema 或既有执行门禁变化。

本批未访问真实数据库、未读取口令、未恢复原凭据租约或运行记录、未创建第三个容器或操作现场。下一步在正式代码质量验收后，独立评审真实集群登记的专项访问授权、固定容器内凭据文件约束、真实 psql 传输与后端回收；未取得实际集群证据前不得进入真实原生认证或写入。原 PR #308 保持 Draft、Assignee adui-dev，不合并，不修改路线。

#### 11.8.137 独立集群登记实际访问前置审查与 E-303 修复（2026-12-14）

维护者 Windows 在 2ad05fa9 格式化工作区实际通过 39/39（宿主 16、初始审核 11、宿主登记 5、集群候选 7；零失败、取消或跳过，1054.903ms），Vite+ 948 个格式文件、759 个受检文件零错误但一条 afterFailure 未使用警告，共享配置 11、中文 795、Markdown 114 及 Git 差异检查通过。远端 6822e966f67372b2f3d8d7ee0346f538934d0f5e 四份文件仅排版差异。新增 E-303，最小删除未使用测试变量，不改断言；协作原生 Node 7/7、语法及使用本地 Node 类型的 TypeScript 5.8.3 strict checkJs/noUnusedLocals 通过，修复 Blob 4ecb4f6afbc2930bb04ea076d4a8fbef9ea15a2f 已核对。正式 Windows 零警告尚待复验。

**复用依据。** 本次按 6822e966 读取固定引导模块（Blob c3f9c2c945796e7f96f2ed5a8a815e08cbcd4baa）、psql 传输（6c35d0d6cf7fa2da7c83937581bebe12de4837ef）、初始查询审核器（40c0a4b7851029c885b331bc28473bef6aa4c2b2）、原生会话（6dfa76d00e8bcaa3626728a595665a1c5e3b6027）、双容器审批和退役入口。已有离线候选仅绑定替身报告；不直接替换 openFixture 为真实 startPiped，也不把原宿主元数据证据或历史 JSON 当作实际授权。

**建议的实际登记边界，待单独实现和审核。**

1. 独立预检仅限本机 Windows Docker Desktop、固定成功代次 69f7cf837d51a25cf627bbfa91a452eb。先复用原回执读取、标准输入原字节摘要及原已审核镜像对象，再用新私有宿主登记器进行完整双读；原数据库持续运行、原工具零退出、网络及卷和外部引用无漂移。独立预检与实际连接需要不同的明确确认；预检报告不是可消费记录，实际执行进程须重新复核完整原件、当前身份和操作范围。未来确认参数、计划摘要和一次性消费须绑定本代、原回执、固定查询/连接契约及实现版本；历史三项双容器启动确认、退役确认、一般继续研发或自行构造的布尔值一律不构成数据库访问授权。预检本身尚无真实入口。

2. 凭据预检仅检查原数据库容器内固定 owner pgpass 的元数据。引导源码使用 UID/GID 999:999、0700 的 64 KiB 私有 tmpfs 目录，实际 mount namespace 中须独立确认 tmpfs、挂载属性和固定目录非符号链接；文件须为同一预期文件系统下普通文件、无符号链接、单硬链接、999:999、0600。按现有引导格式，固定 ASCII 前缀加 43 个 Base64url 字符及 LF，理论长度 117 字节（计算自源码，不是实机文件取证）。不回显内容、文件摘要、口令验证器或外部路径；不读取 inspector 口令、不复制、修改、重新生成或轮换凭据。元数据和长度不能证明内容、当前可认证性或抵抗并发替换；实际文件打开前必须复核身份，固定路径各级解析和文件打开竞态须专项解决，不能把两次 stat 当作原子安全保证。仅后续独立批准的固定 libpq 连接可在原容器内部按 PGPASSFILE 使用原 owner 文件，不把凭据送出容器；若固定文件缺失或不合格则保留现场停止，不恢复旧 NTFS 租约。

3. 初始实际登记仅允许固定 PostgreSQL 19 实验库、安装身份 owner、127.0.0.1:5432、固定 psql 程序、清空继承环境、PGREQUIREAUTH=scram-sha-256 和既有只读查询白名单。复用 openGatewayTrustPsql 的帧、命令类别、每次查询及关闭预算，保留无 TTY、无 Shell 拼接、无任意参数、无重连、无外部网络、无用户 SQL；只读事务与 SQL 白名单是有限安装身份的操作边界，不把超级用户、default_transaction_read_only 或 HBA 文件视图本身当作独立安全沙箱。现有传输对打开/查询各 8 秒、关闭 3 秒有局部预算，尚缺整次操作总预算及远端回收保证，真实装配前须实现并测试统一截止与异常关闭路径，不能用本机 Docker 客户端 close 代替远端进程回收。现有初始审核器仅比较 systemIdentifier 和 backendPid，不返回 backend_start；下一实现应复用已评审原生会话的身份投影方式，补齐同一事务两次 backend_start、事务开始时间与集群身份核验，不从操作者读取实际 systemIdentifier。

4. 后端回收：初始连接确认 ROLLBACK 与本地传输零退出后，拟用至多一次独立受控观察连接，在新事务中核对同一实际集群、原 PID 与 backend_start 组合已不存在，并确认自身连接回收。观察连接本身不能证明自身关闭后的状态；拟复核受控容器 PID 命名空间中已绑定的进程身份、启动标识及实际消失，须核对 PG PID 与容器 PID 映射，不把不同时间基准的 PG backend_start 和内核启动标识直接比较，不读取进程环境、命令行或凭据。此为待评审方案，现有 docker top 只审核主进程，不足以证明两条连接回收。任何缺少身份、查询失败、回滚/关闭异常或回收证据缺失均保持 databaseBackendsReclaimed=false、拒绝有效实际集群登记；不自动重试、终止未知后端或清理容器。该观察连接是否获准以及最终回收实现与总预算，须在实机入口前独立审查。

5. 实际登记成功也不代表原生 Prisma/pg 同连接 SCRAM、45 项空库实时预览、业务十二表、完整 ACL、检查角色或生产准入。原两容器、网络、数据卷、镜像和原回执保持不动，不引入第三个容器。本次仅修复 E-303 和记录上述设计，未新建任何执行 CLI、命令入口或实际操作审批，也未修改原始 SQL 或依赖。

本轮重新取得 2636 行错误复盘全文并逐节程序化筛查、重点审阅 E-028/E-050/E-076、E-298～302，未完成逐段人工通读；仅对维护者已指出的测试警告进行单行修复，其余为设计文档。协作无 pnpm、Vite+，GitHub 直连 DNS 失败；未执行正式全仓检查、真实 Docker 或 PostgreSQL，也未读取凭据或操作资源。PR #308 保持 Draft、Assignee adui-dev，不合并、不变更路线。

#### 11.8.138 保留成功代次凭据元数据离线候选（2026-12-14）

维护者 Windows 已快进至 `3ee1bfa6f0f80b4fd423e393e5bb6abc16440535`，集群登记核心定向复验 7/7（76.8939ms，零失败、取消、跳过），Vite+ 948 个文件格式正确、759 个受检文件零警告/Lint/类型错误、Markdown 114 份通过；命令链未显示 Git 差异错误，未单独打印其退出码。关闭 E-303 正式零警告阻塞，既有独立集群离线登记 39 项专项记录继续有效，不与本次 7 项重复统计；不把离线质量验收扩大为实际宿主、数据库认证或准入证据。

本批按 ADR-0080 §11.8.137 实施固定凭据元数据离线候选，新增 `scripts/gateway-trust-db-retained-credential-metadata.mjs` 和配套测试。buildGatewayTrustRetainedCredentialMetadataArgs 只构造绑定原成功代次完整数据库 ID、数值 UID:GID 999:999、清空环境、固定 Bash 程序的参数；无 TTY、交互标准输入、调用方路径或 SQL，不提供真实执行入口。固定脚本仅读取 /proc/self/mountinfo 及 stat 元数据，拒绝缺失、重复、嵌套挂载、非根 tmpfs、只读超级块及路径层级符号链接；解析端再核对精确六行结构、rw/nosuid/nodev/noexec、64 KiB 容量、独立设备及同挂载文件身份。父 /run 须由 root 所有、不可由组或其他用户写入；目录 999:999/0700，owner 文件普通类型、999:999/0600、单硬链接、理论 117 字节（固定引导源码前缀加 43 字符和 LF）。不检查 inspector 文件内容，不读取 owner 内容或摘要，不向报告公开 inode、路径、设备号及原始时间元数据；不创建、修改或删除原文件。实际固定镜像内工具版本、挂载投影及现存文件尚未实机取证，任何不符合的真实结果必须拒绝，不预先放宽约束。

verifyGatewayTrustRetainedCredentialMetadataCandidate 先消费原宿主一次性登记并完成双读，再向离线替身传两次相同冻结参数（每次 5000ms 预算参数，输出上限 2048 字符；此处不提供真实子进程超时保证），逐项验证元数据及精确前后投影一致，包括挂载 ID、设备、inode、纳秒修改/状态变更时间。失败仍执行原宿主末次双读，成功时含初始登记共六次宿主读取；任何漂移、伪造、重复消费、异常输出或非零退出拒绝并脱敏，不恢复原记录。宿主新增 verifyGatewayTrustRetainedCredentialHostCandidate 绑定原私有登记器，唯一观察端口仍为离线替身。报告 diagnosticOnly、credentialMetadataMatched、registrationConsumed 为 true，actualCredentialMetadataVerified、credentialContentsRead、credentialContentVerified、credentialAccessAdmitted、atomicOpenVerified、clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。双次 stat 不是原子打开或 TOCTOU 防护，不可作为跨进程实际授权凭据；后续真实连接仍须独立审批、文件身份复核和原生同连接认证证据。

协作 Linux Node 22.16.0 实际执行完整新增核心及回归 8/8（97.08319ms，零失败/取消/跳过）；两份父依赖从 GitHub 原件还原并核对 Blob，两个新增文件本地实测 Git Blob 分别为 28f1ebb8058c706f756956ef57708841c87f4575 与 ed43d28d3b67d35eeffeecd6fc219806a7b3a2b8，远端候选一致。原生 node --check、TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters（本地 Node 类型声明）通过。实际提取固定 Bash 程序 bash -n 通过；临时目录、合成 mountinfo 和 id/stat 替身的适配脚本 11/11（正常及可选字段、缺失/重复/嵌套、非根挂载、错误文件系统、只读超级块、缺失文件、文件/目录符号链接），不等于固定镜像内实际运行。实际宿主新增接线片段和伪造登记回归采用原登记器及真实新增模块的独立 Node 文件 1/1（96.897513ms），strict checkJs 同样通过；片段 Blob 2ce0fc0a5ddf87304a79a541ce6cad6d9fed569c、411a4c8f9f5ebe071de19cdb8c01dd119304f2b9 与候选片段完全一致。新增 8 项核心、1 项宿主接线回归；test:gateway:trust:host 与共享配置精确字符串同步，静态匹配检查通过。未执行完整宿主联合、正式 Windows Vite+、共享配置/中文/文档检查或实际 Docker/PostgreSQL。

本轮重新取得 2643 行错误复盘全文及仓库规则、路线、相关上下文、ADR、现有实现，程序化筛查并核对相关条目，未完成逐段人工通读，不能声称完整前置阅读门禁已满足。协作无 pnpm、Vite+ 且 GitHub 直连 DNS 不可用；通过 GitHub 接口更新原分支。无依赖、锁文件、镜像、Schema 或真实执行门禁变化；不连接数据库、不读取凭据、不创建第三个容器、不修改或处置任何现场资源。PR #308 保持 Draft、Assignee adui-dev，不合并。下一步正式代码质量验收后，再实现独立实际元数据观察的固定宿主入口及专项操作授权；实际只读连接、原子文件使用边界和真实后端回收继续按 §11.8.137 评审。

#### 11.8.139 保留成功代次实际凭据元数据观察入口候选（2026-12-14）

维护者 Windows 已快进至 `7c73dc411d4a19e9b2423a120f0618a49ac3b62f`，实际元数据离线与宿主定向专项 25/25（8 项元数据、17 项宿主，1011.6927ms，零失败、取消、跳过），Vite+ 950 个文件格式正确、761 个受检文件零警告/Lint/类型错误、共享配置 11 个消费端、中文 797 个文件及 Markdown 114 份通过。命令链未显示 Git 差异或工作区状态异常，未单独打印 Git 退出码；远端仍为该提交。关闭凭据元数据离线候选正式质量验收，不将离线证据视为真实容器、口令内容或数据库认证。

本批新增 `scripts/gateway-trust-db-retained-credential-observation.mjs` 与 `scripts/gateway-trust-db-retained-credential-observation-cli.mjs`，复用原成功代次固定宿主登记、原工具镜像身份导出及元数据审核；不改变已经通过的候选探针、宿主规则、依赖、锁文件、镜像、Schema 或 SQL。实际入口必须由维护者另行明确授权：仅 Windows 本机 Docker Desktop Linux 命名管道、精确顺序的 `--observe-retained-credential-metadata` 与 `--confirm-metadata-only-no-database-access` 两项确认，无额外参数。确认参数是本次操作请求而非跨进程授权凭据；普通研发同意、历史双容器确认和离线报告不得代替实际操作确认。CLI 在原报告读取和 Docker 装配前拒绝无效请求，再读取独立保留原构建报告标准输入 Buffer，限制 2 MiB、要求原固定 SHA-256 精确匹配；不使用磁盘摘要替代、不重新生成报告。原回执、材料、选定平台镜像与独立有界镜像归档身份审核及本地临时归档回收仍按现有入口执行，归档元数据身份不等于镜像内容或安全审核。仅装配一个固定本机 runner，原私有登记的实际宿主六次读取及观察首尾复核保持不变。

新增读取端口逐项比较已冻结原固定观察参数，最多两次、每次 5000ms，非交互、不继承输出、不接受任意命令或替换容器；退出非零、子进程错误、非空 stderr、stdout 非字符串或超过 2048 UTF-8 字节均固定脱敏拒绝并封闭该读取端口，不重试。复用既有元数据双读校验及原宿主末次复核，只有实际 CLI 全部通过才返回 GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_OBSERVED，actualCredentialMetadataVerified 与 metadataObservationAuthorized 为 true；仅替身候选仍保持 actualCredentialMetadataVerified=false。报告仍为 diagnosticOnly=true，credentialContentsRead、credentialContentVerified、credentialAccessAdmitted、atomicOpenVerified、clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false；不公开路径、inode、设备号、时间元数据或外部异常。5000ms 为本机同步 Docker CLI 的单次传输预算，不是全流程截止，也不证明超时后的远端 exec 已退出；失败须保留现场、禁止自动重试或清理。双读不是原子文件打开防护，独立观察成功也不授权后续数据库访问。

协作 Linux Node 22.16.0 以三份已核对原 Git Blob 的父依赖执行新增原生 Node 回归 7/7（257.156087ms，零失败、取消、跳过）；覆盖精确确认/平台、原报告负向字节边界、固定读取次数/参数/预算、非零/超时替身/诊断/超限、宿主六读及末次漂移、实际 CLI 子进程缺少确认或额外参数及非 Windows 拒绝。实际三份新文件 node --check 通过；核心及测试使用本地 TypeScript 5.8.3 与本地 Node 类型声明执行 strict checkJs/noUnusedLocals/noUnusedParameters 通过。三份实测文件 Git Blob 分别为 d6158df1db67e18d4ea360f93de37bc59ceed80e（核心）、9ecf6d987684be9112bb3e558e3a702ef181dc3f（CLI）、7b80c0e2f428465a3e666ddc1175a12815dd58e4（测试），远端候选一致。未取得维护者原构建报告字节，正向原报告与真实 CLI 的镜像导出、宿主登记及容器观察未执行；未运行整仓 CLI 类型检查或正式 Vite+。新增用例进入 test:gateway:trust:host，独立真实脚本 db:prisma8:gateway:lab:retained:credential:observe 与共享配置精确断言同步，真实 CLI 不进入 ready 或默认宿主测试的直接执行入口；默认测试仅启动拒绝请求子进程。

本轮重新取得 2645 行错误复盘全文、仓库规则、路线、相关上下文与 ADR，程序化逐节筛查相关条目，未完成逐段通读，不能声称完整前置阅读门禁通过。协作环境缺少 pnpm/Vite+；未执行真实 Docker、PostgreSQL、凭据内容读取、容器启停或清理，未创建第三个容器。PR #308 保持 Draft、Assignee adui-dev，不合并。正式增量质量验收通过并经维护者另行明确同意后，才允许对固定成功代次执行一次实际元数据观察；不允许依据本次代码研发授权执行真实入口。实际集群身份、原子文件使用边界、统一连接预算和后端回收仍待按 §11.8.137 开发。

#### 11.8.140 保留成功代次实际凭据元数据观察入口正式验收（2026-12-14）

维护者 Windows 已快进 `3fd31733c9feb70e1758c6db367c08f056a39cf4`，完成实际凭据元数据观察入口新增专项 7/7（176.9416ms，零失败、取消、跳过），Vite+ 953 个文件格式正确、764 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、中文文案 800 个自有文件及 Markdown 114 份通过。命令链已到达 git status --short，git diff --check 未报告错误，未单独打印退出码。维护者随后提交并推送 `675517c0dea41864ca2eecda2f0d098d7fc330e6`；已通过 GitHub 核对其父提交及两份 MJS 完整差异，均为换行排版调整，未发现执行逻辑、固定确认或断言变化。PR #308 远端为该提交、Draft、Assignee adui-dev。关闭实际观察入口正式代码质量验收，不重复原 25 项及本次 7 项已验收专项。

下一步仅限维护者本人独立确认后，在原 Windows 仓库根目录、独占本机 Docker Desktop Linux 环境，对成功代次 69f7cf837d51a25cf627bbfa91a452eb 执行一次 `db:prisma8:gateway:lab:retained:credential:observe` 对应固定实际 CLI，两个确认参数必须按原顺序完整传入。普通研发同意不是实际操作授权。保持原数据库容器运行及原工具容器零退出状态，不启动、停止、删除、重建、接管或自动清理现场；仅允许固定镜像身份复验、本地临时归档回收、宿主只读取证及两次固定文件元数据读取，不访问 PostgreSQL、不读取、导出、改写或重新生成凭据，不创建第三个容器。

沿用 ADR-0080 §11.8.127、§11.8.131 已实机验证的 E-300 标准输入字节边界：原报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json`，历史磁盘 SHA-256 为 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`；实际 Node 标准输入 1361 字节、SHA-256 为 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`。二者已知不同，不以磁盘摘要代替标准输入摘要，不修复、重建或直接重定向原文件；由既有 PowerShell Get-Content -Raw 管道送入有界 Node Buffer，核对实际输入，再以同一 Buffer 直接传入固定子进程。仅打印输入长度、摘要及匹配状态，不打印报告原文。实际命令见 HARNESS 对应节。

成功须实际返回 GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_OBSERVED，diagnosticOnly、credentialMetadataMatched、registrationConsumed、actualCredentialMetadataVerified、metadataObservationAuthorized 为 true，进程退出 0；credentialContentsRead、credentialContentVerified、credentialAccessAdmitted、atomicOpenVerified、clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 仍为 false。失败仅提交固定脱敏阶段及退出码，保留现场、禁止自动重试或清理。实际元数据双读不证明凭据内容、原子打开、认证或远端 exec 超时回收。

本轮仅据维护者已提供的 Windows 记录补录文档并复核当前入口、固定代次、回执字节边界及格式提交；不修改实现、依赖、锁、Schema、SQL、镜像、操作门禁或既定路线，不连接维护者 Docker/PostgreSQL，未取得真实观察报告，未执行新的正式 Vite+ 或 docs:check。当前真实观察仍待独立操作及现场证据，后续实际集群登记、同连接认证、原生预览和生产准入不提前通过。PR #308 保持 Draft，不合并。

#### 11.8.141 实际凭据元数据观察验收关闭及集群连接安全边界审查（2026-12-14）

维护者 Windows 实际执行 §11.8.140 独立元数据观察命令，磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、PowerShell 输出编码 utf-8；实际 Node 标准输入 1361 字节、SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true，最终退出码 0。正式入口返回 GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_OBSERVED，creationId=`69f7cf837d51a25cf627bbfa91a452eb`、databaseId=`8ba2601f11b7e770aae7df1cb1c5f0905851bb2a3199db1edc95ad81f02ce45b`、hostFingerprint=`dab372fcd041596d3398cd2e9627568cd6045916579118fa924f381b09e473a6`、metadataReadCount=2。registrationConsumed、credentialMetadataMatched、diagnosticOnly、actualCredentialMetadataVerified、metadataObservationAuthorized 均 true；credentialContentsRead、credentialContentVerified、credentialAccessAdmitted、atomicOpenVerified、clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。已逐项对照当前正式 CLI、固定目标及元数据审核器的输出契约；不把维护者粘贴的 JSON 当作签名或下一进程授权。维护者未粘贴本轮本地 HEAD 或 docs:check，不能宣称本地文档提交已同步或实测通过。正式关闭本代实际凭据元数据观察专项及本次 E-300 输入路径复验，不要求重复执行已经通过的观察或离线专项。

下一步继续 ADR-0080 §11.8.137 的实际集群身份登记，不重排路线。源码核对：当前 psql 只有 openMs=8000、queryMs=8000、closeMs=3000 的独立等待预算，close 最多两次等待；初始只读事务实际 16 次 SQL（BEGIN、六次 SET、两组身份/集群/HBA/23 类空库读取及 ROLLBACK），加握手、最坏关闭等待的局部预算相加为 142 秒，未含宿主查询、事件循环阻塞及远端回收。该算式不是实测耗时或总截止保证。现有身份双读仅比较 systemIdentifier 与 backendPid；原生控制会话已提供 backendStartMicros、transactionStartMicros 和单调时钟截止设计。现有宿主 checked 单次 Docker 同步读取上限 30000ms，不允许将连接阶段截止冒充包含镜像导出及宿主核验的全流程截止。候选集群登记和真实元数据 CLI 均不具备实际集群授权。

本轮实际证据只关闭元数据专项；下一实现须先补齐离线截止、同事务四元身份、文件打开边界及独立后端回收契约，详见 ADR-0080 §11.8.141。真实连接、额外观察连接及凭据使用均尚未获独立操作授权；不向维护者提供新的实际连接命令，不启动、停止、删除、修改或重建原容器/网络/卷/镜像，不复制、读取或重新生成凭据，不创建第三个容器，不执行 DDL/DML、授权或生产操作。原保留代次和回执保持不变。

**源码审查与最小实现分界。** 本次在远端 `ae15bbca159a900e14d6e6863c0f6a89fc300987` 核对 `gateway-trust-db-psql.mjs`（Blob `6c35d0d6cf7fa2da7c83937581bebe12de4837ef`）、`gateway-trust-db-initial.mjs`（`40c0a4b7851029c885b331bc28473bef6aa4c2b2`）、`gateway-trust-db-native-session.mjs`（`6dfa76d00e8bcaa3626728a595665a1c5e3b6027`）、`gateway-trust-db-retained-cluster-session.mjs`（`1890bacdebb64d58f6e12f81fd8705ef54dcf3be`）、`gateway-trust-db-retained-cluster-state.mjs`（`31804f284b2c033631115b8243a66aced3dd8d91`）、`gateway-trust-db-host.mjs`（`09bc337b9dfd15479b37d93ba8a54c0a7ff4e5df`）及固定引导、元数据和 Docker runner。现有 createGatewayTrustRetainedClusterHostCandidate 将私有 beginCluster 绑定离线 openFixture；该替身路径不直接接线 startPiped。现有初始审核在返回公开证据前丢弃 backendPid，故不能从历史报告取得待回收后端。保持既有离线输出形状及旧操作范围，不以扩大通用 psql SQL 接口解决新问题。

1. **统一连接截止候选。** 复用原生控制会话的 performance.now 单调时钟和完成后再次检查截止的模式。建议待实现的连接阶段初始候选为 60000ms，包含固定 owner 主连接、必要的独立观察连接和本阶段回收证据；保留至少 12000ms 清理余量作为候选（两个本地连接每个最多两次 3000ms 关闭等待的保守总和），两连接不得并发。所有打开、固定查询、只读进程观察和关闭都从同一不可重置的绝对截止扣减；单次上限只能收紧原 8000/8000/3000ms，不在每个阶段重建总预算。工作预算耗尽不得再开启观察连接；待确认挂起请求不发送后续 SQL，不以 Promise.race 视作取消。正常事务明确 ROLLBACK 再关闭；失败优先安全关闭、等待真实 close，超时后仅终止本次已登记的本地子进程，远端未确认则永久拒绝登记。最后宿主复核仍应尝试且单列预算与结果；其同步 run 每次 30000ms，未来必须有独立全流程预算或明确阶段预算，不能声称连接预算覆盖原镜像归档和所有同步宿主操作。以上 60000/12000ms 是设计候选，未经实机测量或维护者确认，不改变现有参数，不宣告端到端硬截止。

2. **同一实际事务身份。** 新专用审核应复用当前原生 identity 的固定 pg_stat_activity 自身行和精确身份投影：systemIdentifier、backendPid、backendStartMicros、transactionStartMicros；PID 正整数且不超过 int32，微秒文本正整数且不超过 int64，事务时间不早于后端启动，前后四元组完全相同；保留现有版本、owner/sessionRole、SYSTEM_USER SCRAM、IPv4 回环、只读设置及两组目录/HBA/23 类空库校验，并核对 client backend、xact_start 与未分配事务 ID。实际集群标识来自查询，不来自调用方。需要将内部身份通过同进程不可序列化的私有记录保留至回收核验，公共诊断不公开后端 PID、时间或目录原文；旧初始报告 shape 不直接增字段，避免 readIdentifier 的严格深比较失效。无 ROLLBACK 或本地正常 close 均无有效登记。

3. **后端回收证据候选。** 仅在主连接存活、身份已核验且本次权限范围明确时，固定容器内只读观察其 PID 命名空间中的进程标识（包括进程启动标识与父进程关系），先证明数据库报告 PID 与容器内该进程一致；docker top 返回宿主 PID，现有主进程观察不能直接拿来比较 pg_backend_pid。主连接回滚并本地零退出后，才允许至多一次独立的同集群 SCRAM 只读观察连接，查询固定主后端 PID/启动时间组合是否消失并绑定观察者自己的后端标识；观察者关闭后还需独立进程证据证明本次两个后端均消失。PG 时间与内核启动刻度不能直接相减或视作同一时间基准；PID 重用、命名空间变化、权限不明、不可读或非预期输出一律拒绝，不以简单 test -e 或不匹配命令名推断回收，不读取进程环境、命令行或凭据，不主动终止远端未知进程。最终实现的固定读取端口、参数、错误判别及观察者回收须在实机前单独验证；观察连接权限也须明确批准。

4. **凭据原子使用阻塞。** 当前实际元数据双读成功仅证明两次观察投影一致。原 psql 参数使用 `--user postgres` 与固定路径 PGPASSFILE，而实际元数据探针使用数值 999:999；真实入口需证明两者映射一致，并在使用时核验相同受控目录和文件身份。仅依赖文件路径、Bash stat 或读取前后再 stat 不能证明安全原子打开。候选评审方向是由原容器内已审核固定程序基于受控目录描述符、禁止符号链接的打开和 fstat 绑定同一普通文件，再验证 libpq 对已固定描述符路径的实际兼容性及权限检查；该方式还不能防止同 UID 对文件原地修改，需独立威胁边界和不可变使用证据。当前未证明固定 PostgreSQL 镜像具备所需程序，也未批准在保留容器内安装、复制工具或打开凭据内容。不得把候选 FD 方案、第二次 stat 或读取后摘要当作已实现；若原位安全使用不可证明，应保留现场并另行评审，不降级为明文环境变量、命令行、宿主复制或重新生成凭据。

5. **集中离线验收矩阵。** 后续实现至少覆盖累计截止耗尽、同步阻塞后迟到成功拒绝、剩余时间收紧、不重置计时、一次清理预算耗尽、挂起请求不继续、迟到帧不恢复、异常关闭/非零及实际本地子进程未回收；四元身份正常、PID/后端时间/事务时间/集群分别漂移、超范围与额外字段、事务结束失败；主与观察者不可重用、错代次/跨命名空间/父进程异常、PID 重用、读取权限错误、观察连接失败、任一后端未消失、末次宿主漂移。应按受影响模块集中执行原生 psql、初始审核和保留集群新增回归并执行正式 Vite+、配置、中文和文档检查；不重复未修改的既有元数据观察实机。实际操作入口必须另外绑定本机原回执、当前宿主、固定查询与操作确认，并在真实连接前完整复验。所有候选都不得设置 databaseBackendsReclaimed 或实际准入为 true。

本轮重新取得当前 2645 行（304 个标题段）错误复盘全文并逐节筛查，重点重读 E-028/E-050/E-076/E-200/E-273/E-298～303；未完成逐段通读，按 AGENTS.md 不修改可执行代码。协作容器实际 Node 22.16.0；无 pnpm、Vite+，GitHub 直连 DNS 失败，通过 GitHub 接口修改原分支文档。未执行新的 Node 专项、正式 Vite+、共享配置、中文或 Markdown 检查，未访问本机现场。所述预算及回收方案仅为代码前审查，非实现或实测。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.142 保留连接阶段统一截止及事务四元身份离线候选（2026-12-14）

维护者 Windows 已从 `675517c0` 快进至 `13ddf9e83fee46fd2e7560214b0f80066adf203f`，五份文档累计 177 insertions，实际 docs:check 114 份 Markdown 通过。远端父提交已核对，关闭实际元数据观察验收文档检查；不重复原现场观察及已验收的离线专项。

依 ADR-0080 §11.8.141 先实现连接阶段截止与四元身份离线候选，不装配真实容器连接。新增 `gateway-trust-db-retained-deadline.mjs`：单调时钟、默认候选总预算 60000ms/清理预留 12000ms、48 秒工作截止；内部仅收紧预算，最多两次串行本地传输，WeakMap 绑定原截止对象，拒绝伪造、并发、重复消费、时钟倒退及失败后继续。可选接入 `openGatewayTrustPsql` 第四参数 retainedDeadline，既有未传入参数的连接保持原局部预算行为；固定 SQL 白名单和 Docker 参数不改。工作耗尽不得新建进程或发送新查询，打开阶段扣除启动耗时；结果到达再检查单次/总工作截止，超时封闭传输；关闭两次局部等待均从剩余总预算扣减，异常只终止本次本地子进程，必须取得实际 close 才可判断本地回收，绝不据此设置 databaseBackendsReclaimed=true。截止不是 JS 同步阻塞的硬实时中断，也未覆盖宿主镜像导出或全部 Docker 同步读取。

新增 `gateway-trust-db-retained-identity.mjs`，独立固定 PostgreSQL 19 owner SELECT，沿用原生控制会话的自身 pg_stat_activity、SYSTEM_USER SCRAM、回环、事务及服务端设置投影，严格比较 systemIdentifier、backendPid、backendStartMicros、transactionStartMicros；uint64 集群标识、int32 PID、int64 正整数微秒文本及时间先后受限，拒绝缺项、额外字段、错误命令/行数及任一漂移。公开候选不输出 PID 和时间，私有 WeakMap 记录只能消费一次；不签发真实认证或准入，两个传输结果的匹配本身不证明实际同连接事务，后续须与初始审核的 BEGIN/六次 SET/两组目录和 ROLLBACK、正常关闭及真实宿主记录接线。旧 initial 报告及严格集群候选登记器未改。

协作 Linux Node 22.16.0 取得原 psql 实现 Blob `6c35d0d6cf7fa2da7c83937581bebe12de4837ef` 与原测试 Blob `5c72d8fed8ca2c18512877f6b6061651704b5277`，本地原件 Git hash-object 完全一致。实际联合 `node --test scripts/gateway-trust-db-psql.cases.mjs scripts/gateway-trust-db-retained-connection-boundary.cases.mjs` 22/22（原 7、新 15，1351.313419ms，零失败、取消、跳过），含真实本地 Node 模拟 psql 子进程、两次串行、第三次及并发拒绝、启动后预算耗尽、迟到帧、挂起、清理不足及四元身份边界。新增身份查询在同一真实本地模拟管道双读，不是实际 PG19 SQL 或 SCRAM 认证；部分截止测试采用确定性时钟。四份变更 MJS 原生 node --check 与 TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters 通过（本地 Node 类型，不是仓库 Vite+）。首轮 strict 发现原 psql 7 处隐式 any/闭包类型诊断；已用原始 Blob 独立复现相同诊断，仅补三处中文 JSDoc 类型，非新引入错误。使用与远端 Blob `3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9` 一致的原中文检查器，在五份代码（含旧 psql 测试）与六个空配置占位的隔离夹具实际通过 11 文件，不是全仓中文检查。

实测四份 Blob：psql `1c637fc0d1a1c8e9a1542f766bf68af770006bdc`、deadline `47650b8eab8e519117cfd7118bd6d562505a119a`、identity `6a17af0fa7fe0628f64ebd8d81c097f17f17991e`、connection-boundary.cases `4eeca54048677d78a5f0d4b244e269890fcdf89b`，候选上传均已比较相同摘要。测试纳入 test:gateway:trust:boundary，与共享配置固定入口一致，不增加实际 CLI 或依赖。

本轮重新取得 2645 行 AI_MISTAKES.md 原文，对全体条目做逐段程序化筛查、核对全部与本次超时、身份、子进程及类型相关的重点规则；并非逐段人工通读。协作无 pnpm/Vite+，GitHub 直连 DNS 失败，正式 Windows 工具链/配置/全仓中文/114 份文档检查待验收。实际初始事务四元身份接线、凭据原子使用、主与观察后端回收及完整宿主截止仍未实现或实测；候选不授权打开凭据、连接 PostgreSQL、DDL/DML、ACL、初始化或生产操作。原两容器、网络、卷、镜像及回执保持不变；不创建第三个容器，不重试、不清理。所有实际准入保持 false。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.143 完整初始事务及独立后端回收离线契约（2026-12-14）

维护者 Windows 已从 `13ddf9e8` 快进至 `ea2b1ce46615ea75438c3e8cf242c9a669e7e3ec`，正式连接阶段联合专项 22/22（原 7、新 15，1450.8141ms，零失败、取消、跳过），Vite+ 956 个格式文件、767 个受检文件零警告/Lint/类型错误，11 个 TSConfig 消费端、803 个自有代码或配置文件、114 份 Markdown 检查通过；命令链到达 git status --short，差异检查未报告错误，未单独打印退出码。维护者随后提交并推送 `05d25b1c6afa611b091279d1faef9001fe58883a`，远端父提交及四份 MJS 完整格式差异已核对，未发现执行逻辑、参数或断言变化。关闭 §11.8.142 统一截止及四元身份候选正式质量验收，不重复未改变的原 psql 七项或实际元数据观察。

依 §11.8.141、§11.8.142 继续完整初始事务与后端回收离线契约。`gateway-trust-db-retained-identity.mjs` 仅命名并导出原严格单行审核器 `reviewGatewayTrustRetainedIdentityResult`，两次审核及一次性消费沿用原实现和输出形状，旧 initial/cluster 登记器、原 psql 传输和 deadline 模块不变。新增 `gateway-trust-db-retained-recovery.mjs`，通过原宿主一次性范围消费端口和本地 StartFixture/ReadProcessFixture 装配候选，固定目标、角色与 SQL 名册，拒绝伪造、并发和失败后重复尝试，不接入真实 Docker 执行器、不增加 CLI。

主、观察连接依次共享同一 60000ms 候选截止（工作 48000ms、清理预留 12000ms），通过已验收的 `openGatewayTrustPsql` 可选 deadline 传输。每次完整只读事务 16 次 SQL：BEGIN、六次 SET、首次四元身份及存活进程、两轮既有集群/HBA/23 类空库目录审核、末次四元身份及存活进程、ROLLBACK；两次合计 32 次固定 SQL。只替换原名册的首个身份 SELECT，不复制或放宽原目录审核 SQL。首次与末次身份严格相等；每次成功须确认回滚和本地正常关闭，错误诊断仅保留模块自身固定阶段及清理失败类别，拒绝原始异常及 SQL/进程投影输出。

采用同一原初始目录审核的 noOtherClientSessions 作为观察事务内的更严格候选条件（不引入含操作者 PID 或时间的动态 SQL）；只有主传输正常关闭且独立进程证据明确为不存在，才开启至多一次观察连接。观察连接须同 systemIdentifier、新 backendPid、backendStartMicros 不早于主 transactionStartMicros，并复核同一命名空间和主进程标识。七次独立进程替身投影：主存活两读、主关闭后不存在、观察者存活两读、观察者关闭后主及观察者分别不存在。固定投影绑定 creationId、databaseId、hostFingerprint、容器内 PID、namespaceInode、postmasterPid/startTicks/name；存活仅接受父进程匹配、postgres 名称及合法启动刻度，前后全等；不存在须严格 ENOENT 投影，权限异常、PID 重用、额外字段、命名空间或主进程漂移均拒绝。内核刻度不与 PG 微秒直接比较；进程读每次从总工作截止收紧至最多 5000ms 并复核实际完成时间，不能硬中断同步替身。任何失败仍完成宿主末次复核；公开报告不含 PID、进程刻度、SQL 行或凭据。

最终候选 V8 适配实际执行 12/12 组原候选断言（840 次适配断言，32 个模拟子进程启动及关闭、489 个模拟结果帧），使用远端实际 initial、identity、deadline、psql、host registry 及固定目录源码，模拟 Node 事件、管道、进程、时钟、Buffer/断言环境；这不是实际原生 Node 子进程或真实 PostgreSQL/SCRAM 验收。新增 cases 源码本身使用 node:test 与真实本地 Node 子进程模拟 psql，待维护者实际执行。按原中文检查器 `3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9` 提取未修改的扫描循环，对三份候选全文运行 3 文件、零缺少中文；非正式全仓文案检查。核对三份候选 LF 结尾及测试入口同步。实际候选 Blob：identity `22e6e61cf593de7104fccb3de9eb88f25ff8bc74`、recovery `62ff1e1b3f98d2a81f52364fcf1b0965292d25b9`、recovery.cases `11b7790442f189a7ad90c932baad22b88531af8e`。

本轮重新取得 2645 行错误复盘完整原件并逐节筛查相关规则，未逐段人工通读。协作 Linux Node 22.16.0，GitHub 直连 DNS 失败，无 pnpm/Vite+；一次原初始源码本地恢复字节 SHA 不匹配（E-269 同类传输问题），已拒绝且未写入错误原件。故未声称本轮原生 Node、完整 ESM 链接、TypeScript strict checkJs、正式 Vite+、共享配置、全仓中文或文档通过；须执行 Windows 集中增量验收。候选不证明真实进程映射、原子打开凭据、同 UID 原地修改防护、真实后端消失或同刻度 PID 重用防护；实际 /proc 读取器、独立实际授权、文件描述符使用及宿主全流程截止仍待完成。所有实际访问、认证、写入、回收、准入均 false，不触碰原两容器、卷、网络、镜像及回执，不创建第三个容器，不执行数据库操作或清理。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.144 完整初始事务候选正式验收关闭及原子使用、进程取证设计分界（2026-12-14）

维护者 Windows 在 `ba1a0892` 对应格式化工作区实际完成保留连接边界及完整初始事务/回收联合专项 27/27（15+12，1995.5118ms，零失败、取消、跳过），Vite+ 958 个文件格式正确、769 个受检文件零警告/Lint/TypeScript 错误，共享配置 11 个 TSConfig 消费端、中文文案 805 个自有代码或配置文件、114 份 Markdown 检查通过。命令链到达 git status --short，差异检查未报告错误，未单独打印退出码。随后推送 `cce7b7d2e4ef5adec3722f36553e751f742cae4b`，远端父提交 `ba1a0892444faef3fdec8c17a1df2beece4b1a29` 及 identity、recovery、recovery.cases 三份完整差异已核对，仅排版变化。关闭 §11.8.143 正式代码质量验收；不重复既有专项或实际凭据元数据观察，不等同真实数据库后端回收。

**当前源码事实。** 核对 `gateway-trust-db-retained-credential-metadata.mjs`（Blob `28f1ebb8058c706f756956ef57708841c87f4575`）、`gateway-trust-db-retained-credential-observation.mjs`（`00bad12149a6da5499d4c38c392f1a91a28e8c53`）、`gateway-trust-db-psql.mjs`（`52f68584a94d0f0905a23041abf829f7aca8e973`）、`gateway-trust-db-bootstrap.mjs`（`c3f9c2c945796e7f96f2ed5a8a815e08cbcd4baa`）、`gateway-trust-db-retained-recovery.mjs`（`b2c28e976d863ef717063a927b42c525724a372a`）及 `gateway-trust-db-retained-auth-state.mjs`（`6cc067977558fd33a3122ee48b312cb14657c268`）。实际元数据探针使用数值 UID/GID 999:999、固定 mountinfo、stat/stat -f、前后符号链接检查，输出仅六行元数据；观察端口固定两次、每次 5000ms、2048 字节。审核比较完整文本但不持有凭据文件描述符。旧 psql 使用 postgres 用户名及原路径 PGPASSFILE；引导写入两个独立文件，最终以 gosu exec 交接 postgres。宿主生命周期记录中的 Docker 宿主 PID 不等于容器内 PID。ReadProcessFixture 仅收到 creationId、databaseId、hostFingerprint、pid 及剩余预算，七次离散替身不持有原进程内核对象。

**凭据原子使用候选。** 先用非真实凭据夹具验证固定目录描述符相对打开、拒绝祖先和末级符号链接、额外挂载、非法路径及非普通对象。参考 [openat2(2)](https://man7.org/linux/man-pages/man2/openat2.2.html) 的 RESOLVE_NO_SYMLINKS、RESOLVE_BENEATH 及分段 RESOLVE_NO_XDEV；须明确 /run 到预期 64 KiB tmpfs 的合法跨挂载步骤，再限制 tmpfs 内查找，不能在全路径盲目禁止跨挂载。对实际打开描述符 fstat，核验文件系统及挂载身份、UID/GID 999:999、目录 0700、文件 0600、单硬链接、固定长度与代次。仅固定描述符不固定内容，无法防止同 UID 通过既有写权限修改原对象。可评审 [memfd_create(2)](https://man7.org/linux/man-pages/man2/memfd_create.2.html) 的写入/增长/缩小封印及封印自身，或者固定原生消费者；封印只保护封印后的副本，不证明源内容真实。候选需独立证明源可信边界、格式、读取一致性、不可变消费及清理。按 [PostgreSQL 19 密码文件规则](https://www.postgresql.org/docs/19/libpq-pgpass.html) 核对权限及 libpq 实际使用，描述符路径、继承及实际读取对象兼容性必须另行验证；不把文档或 Linux 局部实验当作固定镜像证据。禁止明文环境变量、命令行、日志、输出、宿主复制、重新生成或不受控路径回退。

**进程只读取证候选。** 验证真实 /proc 文件系统、读取者与主进程 PID 命名空间、主进程身份、后端父进程和启动标识；仅接受私有事务核验移交的容器内 PID。评审 [pidfd_open(2)](https://man7.org/linux/man-pages/man2/pidfd_open.2.html) 持有原内核对象及只读 poll；首次绑定须排除取得句柄前后的退出/复用竞争，不能仅比较 startTicks。poll 可读可能表示僵尸，不能单独证明回收；继续要求原进程身份、同一稳定命名空间内数字 PID 目录明确不存在且未复用、主进程稳定。禁止 pidfd 发送信号、读取环境/命令行/内存、主动杀死未知后端；权限不足、未知 errno、身份不符、同刻度复用、原句柄丢失或观察者失败均拒绝。现有同步 readProcessFixture 不持有跨调用远端描述符，不能直接换成真实 Docker run。若需持续进程观察端口，固定启动、有限指令、并发拒绝、同宿主范围、剩余截止及关闭必须独立验证。保持两次串行事务、固定 SQL、60000ms 总预算和 12000ms 清理预留，新增端口清理成本不得隐式耗尽原预算，不冒称覆盖全部宿主操作。

**离线验证矩阵。** 文件：合法目录、祖先/末级符号链接、目录替换、错误挂载、UID/GID/mode/链接数/长度、FIFO 等非普通对象、原 inode 原地修改、描述符继承失败、封印失败、泄露及清理。进程：稳定主进程、父进程异常、错命名空间、同刻度 PID 复用、首次绑定竞争、僵尸不算回收、实际不存在、权限/未知错误、预算耗尽、主/观察句柄提前关闭及宿主末次漂移。先用独立非数据库、非实际凭据夹具验证内核语义及失败封闭，再接入原离线恢复契约；固定镜像的工具来源、内核能力、libpq 和实际取证端口仍未验证，不提供真实运行命令。

本次文档仅补录已验收记录、现行源码与公开规范设计分界，不修改可执行代码，未执行新的 Node、正式 Vite+、全仓中文、配置或文档检查。上述技术均为候选，不改变既定路线、依赖、锁文件或安全门禁。原保留双容器、网络、卷、镜像、回执均不动，不安装或复制工具、不创建第三个容器、不读取实际凭据、不连接数据库、不执行 DDL/DML、ACL、停止、重启、清理或生产操作。atomicOpenVerified、credentialContentsRead、credentialContentVerified、credentialAccessAdmitted、clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均不得据此置 true。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.145 原子文件描述符及 pidfd 独立 Linux 合成探针（2026-12-14）

协作独立 Linux 6.18.64 x86_64、Python 3.13.5，核对本机 x86_64 openat2 系统调用号 437 及头文件解析标志。只使用临时合成文件及本次自建子进程，不连接真实 Docker、PostgreSQL、不读取实际凭据。基础探针实际 13/13（UID/GID 0:0；进程 fork 产生一条 Python 多线程弃用警告），独立改用受控子进程后进程专项 3/3、`-W error` 退出 0。另以 setpriv 数值 UID/GID 999:999 且无附加组执行独立合成探针 8/8、`-W error` 退出 0。三次探针存在重叠断言，不合并为不重复的正式用例数量。

实际证实：openat2 相对目录描述符正常、末级及祖先符号链接 ELOOP、向上穿越及既有 procfs 跨挂载 EXDEV，FIFO 仅 O_PATH 元数据识别，未读取内容；目录改名并新建同名目录后，原描述符仍固定旧目录。数值 999:999 下目录 0700、普通文件 0600、单硬链接匹配，但同 UID 原地写入可保持 dev/inode/size 不变而改变已打开文件内容。memfd 封印后写入/增长/缩小拒绝，非 root 同 UID 写入拒绝；指定继承描述符的普通子进程通过 /proc/self/fd 只读重新打开同一合成对象且无 stdout/stderr。pidfd 存活不就绪，退出未 wait 回收时可读且 /proc/stat 状态 Z；本次子进程 wait 后原 pidfd POLLIN|POLLHUP（17）且数字 PID 目录返回 ENOENT。支持 §11.8.144 候选分界，不以描述符固定、封印副本或 poll 可读推定真实凭据来源、认证或后端回收。

独立临时 Python 程序 SHA-256（仅绑定本次实验字节，不是仓库 Blob、固定镜像或验收命令）：基础 `0d7c114b5cc2f71a3d8c4eedd058e121c2b8c6c9bfe24e883fcac459951aead9`，进程复验 `d6d88b08db54bb5ba24f72c69dd927a77353d6cec8221095ae9091c813262625`，非 root `3cf41dfaa0b3ee75faf6c9c83561fdcce7496dfcbbbe17f8c97e46469768f225`。临时合成文件和自建子进程均已回收，未触碰外部进程。

验证限制：三份临时独立探针未纳入仓库、未执行仓库正式 Node/Vite+/类型/配置/中文/Markdown 检查；不是固定 PostgreSQL 镜像、目标 tmpfs、实际 PID 命名空间、libpq、SCRAM、权限隔离或同刻度 PID 复用实测。未完成 AI_MISTAKES.md 2645 行逐段通读，不修改仓库可执行代码或测试入口。下一步仍须按 §11.8.144 在原路线内实现受控目录/不可变使用及原进程身份持有接口；实际访问、认证、写入、回收、启动和生产等准入保持 false。原保留现场不动，PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.146 原子描述符及封印副本离线契约候选（2026-12-15）

维护者 Windows 已从 `cce7b7d2` 快进至 `20efe6459daf96bd02c179f05a2bdb98ad57bf53`（两笔文档提交、四文件 74 insertions），实际 Vite+ 958 个文件格式正确、769 个受检文件零警告/Lint/TypeScript 错误，114 份 Markdown 检查通过。命令链未报告 Git 差异错误或工作区修改，未单独打印其退出码。远端原 Draft HEAD、父提交及 Assignee 已重新核对，关闭 §11.8.144～145 文档质量验收，不重复原 27 项专项及实际元数据观察。

按 §11.8.144 新增 `gateway-trust-db-retained-credential-boundary.mjs`，使用原宿主登记 beginCluster、固定 owner/容器/代次及独立合成四阶段 open→seal→reopen→release；不接入真实 Docker、文件读取或 psql。WeakSet 拒绝同一端口重复及重入，冻结原请求按对象身份绑定阶段。严格普通数据字段、拒绝访问器/代理/额外字段；固定 999:999、无附加组、目录解析掩码 12（BENEATH|NO_SYMLINKS）与文件解析 13（另 NO_XDEV）、64 KiB tmpfs、挂载根、必需及允许标志、父目录非组/其他用户可写、受控目录 0700、普通源文件 0600/单硬链接、原引导派生长度 117 字节、uint64 inode/挂载和时间投影。

打开阶段三份合成句柄对象唯一，封印阶段要求原父/目录/源句柄与全部投影一致（含纳秒 mtime/ctime），独立 memfd 副本候选固定 0600/999:999/117 字节、与原源设备不同及精确四项 seal mask=15；重新打开只接受继承描述符来源、只读访问、新句柄及同副本元数据。成功必须按固定名册确认五个合成句柄释放、剩余为零；复制、稀疏数组、访问器、附加字段、原投影漂移、错误标志或未释放均拒绝。独立候选复用原 deadline 60000/12000ms（工作 48000ms、每次最多 5000ms），迟到拒绝、工作失败后尽力使用剩余清理预算，末次宿主复核必执行；未来真实装配必须共用原连接阶段截止，不能将独立候选的预算重置为额外许可。同步替身无法硬中断。公开报告仅固定脱敏诊断和候选匹配字段，不输出源/副本内容、摘要、inode、时间或句柄。

协作 Linux Node 22.16.0 本地实际执行 `node --test scripts/gateway-trust-db-retained-credential-boundary.cases.mjs` 18/18（89.316004ms，零失败、取消、跳过、todo），两份 MJS node --check、TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters（本地 Node 类型）通过；原 bootstrap、auth-state、deadline 本地 Git Blob 分别为 `c3f9c2c945796e7f96f2ed5a8a815e08cbcd4baa`、`6cc067977558fd33a3122ee48b312cb14657c268`、`c4b4fbc8edf2f99dbda1c083febe167018756783`，与远端完全一致。首次局部类型检查发现 E-304 的测试错误断言类型过窄及随后重入回调 never 推导，修正后完整局部类型及 18 项通过。原中文检查器 `3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9` 在五份 MJS 与六个空配置占位的隔离目录实际通过 11 文件。实测候选 Blob：实现 `94e614ceb5f99702656e9f33e726cfb830fa2a99`，cases `f9edabce0b3f8d8d78d98818f318a44c7af2e697`。新增测试接入原 test:gateway:trust:boundary 与共享配置精确入口，ready 原脚本不变，无新依赖。

本次证据为实际 Node 执行合成投影测试，不是真实文件打开、memfd 数据复制、系统调用、固定镜像、libpq 或真实凭据验收；普通对象的引用身份不是内核 FD，封印证据匹配也不证明源内容真实、复制字节一致或同 UID 原地修改已排除。实际元数据、原子打开、凭据读/验证/使用、集群、数据库访问/认证/写入/后端回收及全部实际准入保持 false。协作环境 GitHub 直连 DNS 失败、无 pnpm/Vite+，完整全仓检查未执行；已重新取得并按 Blob 校验 2645 行错误复盘原文，对全文 1079 个段落机器筛查、核对本次相关规则，并非逐段人工审阅。下一步仍需真实进程身份持有的离线契约及原生取证工具评审；不改旧传输和恢复编排，不安装工具、不创建第三个容器、不打开实际凭据、不访问数据库、不执行 DDL/DML/ACL、停止、重启、清理或生产操作。原保留现场不动，PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.147 持续进程身份持有及回收离线契约（2026-12-15）

远端已存在 §11.8.146 原子描述符及封印候选 `7852e7425b7e8f1aee5ed049341315164743c10d`，记录 Linux Node 18/18，正式 Windows 复验仍待执行。保持原模块、原固定 SQL 和旧初始事务恢复编排，不重复实现、不宣告已验收。

新增 `gateway-trust-db-retained-process-boundary.mjs`，独立合成证据审核器。原宿主范围一次性消费、端口 WeakSet 拒绝重入/重试、冻结请求按引用绑定，原四元事务严格审核器复用；在调用原审核器之前拒绝代理、访问器、隐藏或额外字段、非普通或稀疏行数组。固定七次取证（主绑定→主复核→主回收→观察绑定→观察复核→主末次消失→观察回收），主进程和两个后端各持有原 pidfd/目录句柄替身，共六个。绑定 proc 文件系统、挂载 ID、读取者与主进程 PID 命名空间、postgres 名称、父进程、启动刻度、SQL PID、数字 PID 查找前后同一目录对象及存活状态。固定引导 exec 交接 PID 1、父 PID 0 为本代候选约束，非实际容器 PID 已取证。存活时接受 R/S/D 与 poll=0，复核只允许合法状态变化，原身份、挂载和句柄必须持续一致；即使 PID 与刻度相同，替换任一原句柄仍拒绝。观察后端须新 PID、同集群、backendStartMicros 不早于主事务开始，不将内核刻度与 SQL 微秒换算。仅主后端回收证据成功才进入观察阶段。

回收候选必须原 pidfd 与目录句柄引用不变、POLLIN|POLLHUP 精确值 17（来自 §11.8.145 局部实验，固定镜像实际事件仍待核验）、数字 PID 前后查找均明确 ENOENT；僵尸/仅可读、EACCES、未知错误、PID 重新出现、同刻度替换均拒绝。主进程每阶段复核，不能以本地 CLI 退出代替回收。成功后逆序确认六个句柄全部释放、关闭且剩余零；失败后仍请求释放，密集唯一名册至少包含全部已登记句柄，释放未确认单独诊断，任何路径末次宿主复核。独立合成端口复用原 60000ms 总截止及 12000ms 清理预留，单次至多 5000ms，迟到拒绝；同步替身不具备硬中断语义，未来真实连接/凭据/进程端口必须共用同一阶段预算，不重置或扩大实际许可。

协作 Linux Node 22.16.0 实际执行新增专项 27/27（138.591437ms，零失败、取消、跳过、todo），两份 MJS 语法检查、TypeScript 5.8.3 strict checkJs/noUncheckedIndexedAccess/noUnusedLocals/noUnusedParameters（本地 Node 类型）通过。初轮 26/26 后两处 TS2532 经显式首行存在断言修正（E-305），再补充工作失败后释放名册缺失回归，最终 27 项通过。实际导入原件 Blob auth-state `6cc067977558fd33a3122ee48b312cb14657c268`、deadline `c4b4fbc8edf2f99dbda1c083febe167018756783`、identity `1ffcb5f60db0c22046807038e5855ded2445ab33`，本地字节均与远端一致。新增实现 `439c8181e8f1e0ae4b9e329f3551c9d68decada3`、cases `d89fd198dacd67e11eb127e42438fdc74825cad4` 已核对 GitHub Blob 与实际本地测试字节一致。原中文检查器 `3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9` 在五份 MJS 与六空配置占位的独立夹具中检查 11 文件通过；接入原 boundary 集中入口及共享配置精确断言（静态一致），ready 不变，无依赖变更。

本次仅合成投影与对象引用身份审核，不是实际 pidfd/procfs、内核句柄、同刻度复用防护或真实 PostgreSQL 后端回收验收。尚未完成原生工具固定来源、实际首次绑定竞态证明、真实权限/命名空间/挂载及身份、凭据不可变消费、libpq 兼容性与 SCRAM 同连接、统一连接和持续取证端口截止/回收。所有实际访问、认证、凭据打开/读取/验证、回收、写入、启动和生产准入仍 false。当前 2652 行错误复盘全文已重新取得、核对 Blob 并按 785 个空行分隔段落程序化筛查，相关规则核对，未逐段人工审阅。GitHub 直连 DNS 失败、协作环境无 pnpm/Vite+，正式全仓质量及真实运行未执行。原双容器、镜像、网络、卷和回执不动，不安装工具、不创建第三个容器、不读取实际凭据、不访问数据库、不执行 DDL/DML、ACL、停止、重启、清理或生产操作。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.148 原生取证工具与统一装配实证评审（2026-12-15）

在原 Draft `26f80a9bc881a8c55d3fac223c52cda9098e0067` 核对自 `20efe645` 后两笔提交（7852e742、26f80a9b）、13 个变更文件；§11.8.146 原子描述符 18 项及 §11.8.147 持续进程 27 项均已存在，原仓库 Linux Node 18/18、27/27 记录保留。本轮不重做实现、不冒称新增 45 项 Windows 已验收。

独立协作 Linux 6.18.64 x86_64 实际 libpq 17.11（PQlibVersion=170011）合成专项 12/12，C 原生进程专项 8/8。二者均以数值 UID/GID 999:999、无附加组、no-new-privs=1 执行；libpq 探针另核对 CapEff=0。libpq 使用临时独占目录中的不存在 Unix Socket 路径，PQconnectStartParams 仅尝试该不存在地址并始终 CONNECTION_BAD，PQpass 只在内部比较固定合成文本，未建立数据库连接。继承封印 memfd 供 libpq 重新打开和选取合成密码成功；不继承、主机/端口/数据库/角色错配、组可读权限均拒绝。四项封印（掩码 15）拒绝写、增长、缩小，但 fchmod 仍可从 0600 变为 0640；恢复合成对象 0600 后另一独立测试子进程成功。故封印只保护数据及长度，不能代替权限复核，更不能证明原文件来源。C 探针经 cc -std=c17 -Wall -Wextra -Werror -O2 -static 实际编译为静态 x86-64 ELF，在本机验证 procfs 类型、statx AT_EMPTY_PATH 的挂载/设备/inode、两次受限相对目录查找、pidfd fdinfo 的本机 PID、可读取的子进程 PID 命名空间、僵尸和实际 waitpid 回收、旧目录无法读取已回收进程 stat，以及不可转储的同 UID 子进程命名空间读取 EACCES/EPERM 拒绝。未添加权限或修改任何外部进程。

独立临时实验程序 SHA-256（仅绑定本轮本机合成探针，不是仓库可执行入口）：Python/libpq `34c0d69c54564b55fbdb14b19603653d58c7b20ffefb7af0c4df194e0c31d8c3`；C 源 `60b0d2c044b67a8cd9f761ea4d98bc76d6dd19ee397e89cc07f1983a7923a30c`，静态 ELF `52ffddf82e5b79ffa171ce080883f0fb46ee266b0772dccaf6827fb9c68f8622`。临时探针文件及自建子进程已回收，不作为固定镜像构建物。V8 实际远端 Blob：credential-boundary `94e614ceb5f99702656e9f33e726cfb830fa2a99`、cases `f9edabce0b3f8d8d78d98818f318a44c7af2e697`、bootstrap `c3f9c2c945796e7f96f2ed5a8a815e08cbcd4baa`、auth-state `6cc067977558fd33a3122ee48b312cb14657c268`、deadline `c4b4fbc8edf2f99dbda1c083febe167018756783`。该适配使用普通对象深比较、无代理的限定测试、确定性时钟和 ASCII 字节长度替身，不是原生 Node 执行。

源码审查发现 E-306：`gateway-trust-db-retained-credential-boundary.mjs` 的 handles 仅在 reopen 成功后一次性赋值；之前 open 或 seal 已核验句柄、后续阶段失败时，release 对空名册只检查 closed/remaining，不核对已登记原句柄。实际远端实现、原 cases 夹具、bootstrap、auth-state、deadline 经 V8 有限内置替身执行，正常路径 1/1，两个定向异常（seal 或 reopen 错阶段后返回空释放名册）均拒绝工作但没有附加“释放未确认”，复现诊断缺口 2/2。没有实际文件句柄或泄露，不产生成功报告。下一代码批次须先修复逐阶段登记及失败释放审核，参考现有进程候选的密集唯一名册和原句柄覆盖断言；不放宽正常释放契约或重试限制，补齐负向回归。

固定镜像与装配审查结论：原工具 Dockerfile 只装配固定 Node、Prisma 依赖、一次性探针；默认入口 /bin/false，工具 UID 10000，已退出。原 native-tool 宿主核验明确只共享网络、PidMode 为空、只读根、CapDrop ALL、no-new-privileges，既不共享 PID 命名空间，也不共享数据库凭据挂载。不得从网络共享推定可读取数据库 /proc 或凭据，不重启旧工具、不扩大权限、不复制或安装工具到当前保留数据库。当前保留数据库的固定原生 helper 是否存在、运行权限、实际内核/seccomp、真实 PG19 libpq 及镜像供应链未取证。原 credential、process 与 recovery 各自消费 beginCluster 原登记并创建独立 deadline，不能串接三份公开候选报告；统一装配须由单一内部范围消费一次原登记、在凭据打开前建立原连接阶段 60 秒截止（48 秒工作/12 秒清理），内部阶段复用私有身份与同一预算；不重复登记、签发外部凭证、重新打开不受控路径或为两个连接重置截止。新增端口和描述符关闭须计入剩余清理预算，原 psql 两次关闭最坏局部预算已经合计 12 秒，不能据此声称新增端口存在额外清理时间；需要先完成合成装配和关闭矩阵，预算不足即拒绝。

下一批装配约束：保留原固定 SQL 名册、同连接四元身份、六项设置、两组目录、回滚、两次串行连接及后端回收顺序。原生 helper 必须经过固定来源、构建材料、实际镜像和内核能力单独审查；不能把协作静态 ELF 移植到保留镜像。固定密封副本若用于 libpq，应通过同一受控父子进程的显式 FD 继承，独立 Docker exec 不能凭数字 FD 跨进程继承；不得回退原路径或将 FD 值、口令、摘要等当作可转交授权。源文件同 UID 写入、源字节真实性、读期间一致性及副本清理仍待证明。procfs 取证保留原目录与 pidfd，statx 普通 mount ID 不是不可重用的全局身份；首次绑定竞争、实际 PID 复用仍须验证。读取命名空间受进程安全属性约束，权限错误拒绝，不增加 CAP_SYS_PTRACE、不降低 dumpability、不共享宿主 PID、不开放 ptrace 或额外挂载。

本轮仅提交文档、真实本机合成实验记录、源码审查和 E-306 复现；未修改仓库可执行代码（当前 2658 行 AI_MISTAKES.md 已重新取得，未完成逐段通读）。本机 GitHub 直连 DNS 失败，无 pnpm/Vite+；未重新运行原生 Node 45 项、仓库正式工具链或全仓文档检查。实验非实际 PostgreSQL 19 镜像/libpq、容器内 seccomp、真实身份竞争、同刻度 PID 重用或 SCRAM。所有实际凭据打开/读取/验证/使用、数据库访问/认证/写入、实际后端回收、启动、计划与生产准入均保持 false。原双容器、网络、卷、镜像及回执不动，不安装或复制工具，不创建第三容器、不连接真实数据库、不停止、重启、清理或执行 DDL/DML/ACL。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.149 E-306 凭据描述符逐阶段登记及释放门禁修正（2026-12-15）

在 §11.8.148 已复现的 E-306 基础上，最小修改 `gateway-trust-db-retained-credential-boundary.mjs` 及其 cases。原 open 审核成功立即登记父目录、受控目录和源文件三个私有句柄，seal 成功追加封印副本，reopen 成功追加重新打开句柄。无论工作是否成功，release 均核对普通密集数组、最多五项、合法冻结合成句柄、无访问器/代理/附加字段及引用唯一性，必须覆盖所有此前已登记原句柄。成功仍严格要求原五项及原顺序；失败允许有限额外合法合成句柄和不同顺序，以覆盖后续阶段可能已取得但尚未审核的对象，不从失败证据签发成功报告。未通过阶段审核的实际资源是否存在不能由合成名册证明，仍不签发真实回收或准入。释放不完整单独附加“释放未确认”；保留原阶段诊断、截止、一次性尝试、末次宿主复核及脱敏。

新增六组回归：seal 失败后空/复制/重复/缺失名册、reopen 失败后遗漏封印副本、两种失败但已登记原句柄完整释放、失败路径稀疏/访问器/代理/附加字段/非法句柄/超量名册，以及成功原顺序约束。读取实际远端原实现与测试及三个导入依赖，原 18/18（1449 次适配断言）；修复前扩展测试 21/24，三组新增负向回归复现 E-306；修复后实际候选 V8 适配 24/24（1876 次适配断言，零失败）。适配采用普通对象深比较、ASCII 字节长度、确定性时钟、同步测试断言及受跟踪 Proxy 替身，并非原生 Node、完整 ESM 链接或正式类型检查。候选 Git Blob：实现 `a3c84d39e6bc9709cdbd7facddee305a649c0e84`、cases `05e8050de08020b1c062001e02406ed0bd98fe2d`。原测试入口已同时包含两个候选文件，与共享配置断言一致，无需修改 package.json、依赖、锁文件或 ready。

协作环境 Node 22.16.0、TypeScript 5.8.3，GitHub 直连 DNS 失败，未恢复完整原件至本地，因此不声明本轮原生 Node、严格类型、Vite+、全仓中文、共享配置或文档检查通过。重新取得当前 2665 行 AI_MISTAKES.md（Blob `7c9f6d870ee86b9302f470f08459f013df898404`），程序化遍历 789 个空行分隔段落并核对相关条目，未完成人工逐段通读。E-306 仅候选局部验证通过，待 Windows 正式验收；新增凭据专项 24 项加原持续进程专项 27 项，目标 51/51。原双容器、网络、卷、镜像及回执不动；不安装/复制工具、不创建第三个容器、不读取实际凭据、不访问真实数据库、不执行 DDL/DML、ACL、停止、重启、清理或生产操作。所有实际访问、认证、写入、后端回收、原子打开及生产准入继续 false，PR #308 保持 Draft、Assignee adui-dev，不合并。统一内部范围和截止装配仍待开发。

#### 11.8.150 统一内部取证范围与清理预算装配评审（2026-12-15）

本批沿用原成功代次与 PR #308，在父提交 `a2a4ed09` 审核实际 retained-auth-state、retained-deadline、retained-credential-boundary、retained-process-boundary、retained-recovery、retained-identity 和 psql 源码。三个公开候选各自消费一次原宿主登记、建立独立截止，不能直接串接；凭据候选在返回前释放全部五个描述符，持续进程候选在返回前释放六个句柄，旧 recovery 则只保存数值投影。原 psql 固定参数仍指向源 pgpass 路径，不具备封印描述符继承交接。任何公开报告、原文件路径、单独 PID/启动刻度或复制对象均不能充当下一阶段的授权。

实际 Linux Node.js 22.16.0 独立专项 8/8，原 deadline 文件经 `git hash-object` 核对为 `c4b4fbc8edf2f99dbda1c083febe167018756783`，与远端一致，node --check 通过。确定性时钟专项验证单一预算扣减、两连接串行且拒绝第三次/复制、48 秒工作边界、失败后仅余清理、共享清理耗尽、时钟倒退永久拒绝、60 秒精确截止拒绝、连接完成不代表描述符释放。仅使用现有实际截止模块与临时独立断言，未运行联合装配、原仓库 51 项或完整 Node/Vite+ 质量链；GitHub 直连 DNS 失败。当前错误复盘原文 2671 行，Blob `4584928be5e4287bdde48b58665691a492bc9dea`，已程序化筛查全文及复核相关条目，但未完成逐段通读。按 AGENTS.md 本批仅更新设计和实际局部验证记录，不修改仓库可执行源码或测试。

下一代码批次保持原固定 60 秒（48 秒工作、12 秒预留清理），只消费一次原宿主范围，在原子打开之前建立唯一内部截止；原五个凭据描述符持有至两次串行连接及后端回收结束，原主进程、主后端、观察后端各一对持久句柄分别随事务身份绑定。原固定 SQL 名册、两次目录及四元身份复核、回滚与本地关闭顺序不变；原 psql 路径参数不得直接接入封印交接。详细阶段、失败与清理矩阵见 ADR-0080 §11.8.150。不得签发可复用外部句柄或连接许可，不更改总预算或固定 SQL，不将离线通过标为实际准入。Windows 正式 51 项仍待验收。本次不连接数据库、不读取实际凭据、不安装工具、不创建、启动、停止、删除容器或更改网络、卷、镜像、DDL/DML、ACL、现场与生产；所有实际访问、认证、回收、写入与准入继续 false。PR #308 保持 Draft、Assignee adui-dev，不合并。

内部装配约束（设计候选，未实现）：

| 固定阶段     | 私有身份与预算                                                                                  | 不可越过的门禁                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 宿主范围     | beginCluster 一次，检查原目标与指纹                                                             | 原登记永久消费；任何后续失败不恢复登记                                                                               |
| 凭据准备     | 同一 deadline 建立后 open、seal、reopen，逐阶段追加原句柄                                       | 禁止报告串接、路径重开、句柄值复制；不得在此释放供连接所需句柄                                                       |
| 主事务       | 第一次连接 claim，固定 BEGIN、六项 SET、首次四元身份及主进程/主后端绑定、双目录、末次同身份复核 | 持有原凭据与原主进程/后端身份；不允许替身的另一套事务证据代替真实阶段输入                                            |
| 主事务结束   | 固定回滚、本地关闭、主后端独立消失证据                                                          | 连接失败或任一证据未确认时禁止第二次连接                                                                             |
| 观察事务     | 第二次串行 claim；复用原主进程、同集群的新后端、固定事务及双目录                                | 主后端原句柄仍持有；拒绝 PID 复用、命名空间漂移及错误连接顺序                                                        |
| 观察事务结束 | 固定回滚、本地关闭、主/观察两个原后端末次消失审核                                               | 不以 CLI 正常退出、ENOENT 或新 PID 代替原持有身份回收证据                                                            |
| 最终释放     | 同一绝对截止剩余清理预算，进程句柄逆序、凭据原名册审核、末次宿主复核                            | 所有已登记原对象均须覆盖；两个释放尝试相互独立，禁止第一项失败跳过另一项；末次宿主复核仍须尝试；无完整证据无成功报告 |

清理规则：原 openGatewayTrustPsql 的两次 waitClosed 单次各最多 3 秒，每个连接局部最坏等待 6 秒，两连接局部上限共 12 秒；这是上限而非额外时间或每次自动重置的预留。原 send 对 ROLLBACK 也使用 workRemaining，工作预算已耗尽时不能冒称已回滚，也不能静默把回滚切换到无限制清理通道。任一工作失败应停止后续工作；仍在总截止内尝试原有受控关闭和两类名册释放，独立记录固定中文脱敏诊断。超时、时钟倒退、预算不足或未取得资源证明时均拒绝；同步替身返回超时后的投影并不证明底层取消或内核回收。宿主首尾检查原定义不计入连接阶段 60 秒，不能将本连接截止宣传为整体 Docker 操作的硬终止证明。若后续需要真实回滚专用清理传输，必须单独审查固定 ROLLBACK 白名单、在途请求及失败状态，不能放宽现有普通查询门禁。

集中新增回归设计：正常序列与凭据贯穿；登记与 deadline 原对象同一性、复制/重复/重入拒绝；凭据准备超时后不进入连接；主连接失败、主后端未回收时零观察连接；观察阶段错代、错事务和主进程漂移；两类资源逐阶段登记，工作失败仍覆盖已知原句柄，释放之一失败仍尝试另一项；48 秒精确边界、两个局部关闭消耗、60 秒耗尽及时钟倒退；末次宿主复核失败与外部异常脱敏。验收时必须区分实际原件 Node 回归、局部合成测试与实际内核/数据库证据，不新增实际运行入口。

#### 11.8.151 统一离线取证装配候选（2026-12-15）

在原 Draft PR #308 的 `650ae3dc` 上落实 ADR-0080 §11.8.150 的离线装配，新增 `scripts/gateway-trust-db-retained-assembly.mjs`，仅追加原凭据、持续进程及固定事务审核器的内部复用出口，不改变已有独立候选入口、固定 SQL、依赖、锁文件、数据库 Schema、既有实机入口或生产门禁。原宿主范围仅消费一次；在原子打开前建立唯一 60 秒截止（48 秒工作、12 秒预留清理），逐阶段登记五个原凭据合成句柄。两次连接使用同一冻结封印合成绑定，不构造旧源 pgpass 路径参数；直接复用原 psql 管道审核、固定六项设置、两轮初始目录和 23 类空库、两次四元身份、回滚及关闭。每次事务的首次和末次进程投影与同一管道实际查询返回的四元身份比较；主进程、主后端和观察后端原六个合成句柄持续持有，禁止与凭据句柄交叉复用。主连接关闭及独立回收成功才进入观察连接；末次审核两后端回收。进程逆序释放与凭据释放独立尝试，失败路径仍核对已登记原句柄；原统一剩余预算不足拒绝，不恢复截止或登记。末次宿主复核仍须尝试；错误仅保留固定阶段及固定事务诊断，成功报告不返回句柄、路径或授权。真实描述符继承、凭据内容、原生工具、真实数据库和实际后端回收仍未证明，全部实际准入保持 false。

原 `gateway-trust-db-retained-recovery.cases.mjs` 新增 12 组联合回归，总计 24 项；原 boundary 集中入口已包含该文件，无需改变 package.json 或共享配置。使用远端实际候选源码、原固定事务模块及原模拟程序的 V8 适配最终 24/24（原 12、新 12），2151 次适配断言、64 个模拟进程启动及关闭事件，零失败。覆盖单一原登记、同一封印绑定、双事务顺序、复制/并发、封印失败、事务/回滚/关闭失败、进程事务错配/句柄替换/跨类型复用、主后端未回收、观察连接异常、独立双释放、统一预算耗尽、失败名册覆盖及末次宿主漂移。V8 采用 Node 子进程/事件、Buffer、断言、计时器、随机数、util 等有限替身，不是原生 Node 子进程、完整 ESM 链接、类型检查或 Windows 正式验收。本轮另在 Linux Node 22.16.0 复验原截止模块独立 8/8，原 Blob c4b4fbc8edf2f99dbda1c083febe167018756783 一致；不将八项临时断言计入仓库正式测试数。

编码前通过连接器重新读取当前 AI_MISTAKES.md 全文原件（2671 行，Blob 4584928be5e4287bdde48b58665691a492bc9dea），程序化逐行筛查并复核相关条目；未进行逐段人工通读。GitHub 直连 DNS、完整原件本地恢复、固定 pnpm/Vite+ 均未具备，故本次不能宣称原生联合 Node、严格类型、正式配置/中文/文档及全仓质量通过。候选实现及测试的 Git Blob 已固定，Windows 集中增量应为凭据 24 + 持续进程 27 + 回收/联合 24 = 75 项。原 51 项尚未取得维护者正式实测，不重复已通过的无关专项。原保留双容器、网络、卷、镜像与回执不动；无实际凭据访问、数据库连接、认证、DDL/DML、ACL、启动、停止、清理或生产操作。仍需原生专用工具的来源/构建/镜像/权限/内核能力、真正继承描述符与同连接 SCRAM、实际集群身份、45 项新增对象只读预览及后续基准和准入专项。PR #308 保持 Draft、Assignee adui-dev，不合并。

候选 Git Blob：

- `scripts/gateway-trust-db-retained-credential-boundary.mjs`：`06ce72f089616942c008ad0d7caf4745413485e9`。
- `scripts/gateway-trust-db-retained-process-boundary.mjs`：`1639f342c59ae9902e031c5fa36b6b57e6679a38`。
- `scripts/gateway-trust-db-retained-recovery.mjs`：`89588705c166ed54f929f9f56939eca07d7d23f0`。
- `scripts/gateway-trust-db-retained-assembly.mjs`：`0ac17d5ddeaf2fede1bd3593210e9b6307d5741f`。
- `scripts/gateway-trust-db-retained-recovery.cases.mjs`：`f1e7f1f153c1da09c78ed0f860e4eb75d18dbeca`。

#### 11.8.152 Windows 75 项验收关闭及原生合成能力自检候选（2026-12-15）

维护者 Windows 从 `20efe645` 快进到 `b57b8a47`，对格式化工作区执行原子描述符 24/24、持续进程身份 27/27、回收及联合装配 24/24，合计 75/75（3574.4342ms，失败、取消、跳过、todo 均为 0）；Vite+ 963 个文件格式正确、774 个受检文件零警告/Lint/类型错误、共享配置 11 个消费端、中文 810 文件、Markdown 114 份、Git 差异检查通过。维护者实际提交并推送 `05051020ebdfd58f8b4748f986ce8cb50b012e96`，远端确认其为原 `b57b8a47` 的单一后继，8 份格式化变更；对照文本及规范化差异未发现有意业务逻辑或断言变化（不是完整 AST 等价证明）。E-306 的候选释放门禁与统一离线装配正式 Windows 质量验收关闭，不重复这 75 项；不关闭真实句柄、凭据、数据库或安全准入。

新增 `scripts/gateway-trust-db-native-capabilities.c`（固定 236 行、11368 字节，Git Blob `e46f72e4e920b0ff3d44693ad3584ee47f8d1f60`，源码 SHA-256 `03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda`），将 §11.8.148 临时实验后的独立内核能力测试固化为仓库自有、单一 `--self-test` 的合成自检源码。要求真实/有效 UID 与 GID 均为 999、无附加组、no-new-privileges=1、effective/permitted/inheritable capability 均为 0。只操作本程序自建 0700 临时目录、0600 合成文件、自建匿名 memfd 及自建子进程；固定 openat2 BENEATH/NO_SYMLINKS/NO_XDEV、statx AT_EMPTY_PATH 非零挂载 ID、同新建对象的两次描述符查找及符号链接/越界拒绝；封印 15 后验证写入/缩小/扩展均 EPERM，仍允许 chmod，恢复 0600 后 fork 子进程只重新打开本程序合成对象，比较设备、inode、权限、长度、零硬链接、封印位和固定合成字节；验证 procfs、原子相对查找、同本机子进程 PID 命名空间、pidfd 存活、退出事件、waitpid 回收及原目录 stat 不可再打开。无外部 PID/文件名/口令参数、实际凭据路径、网络、libpq、SQL、Docker 接口或实际数据库操作；仅在全部局部工作及回收检查通过时输出一行固定 JSON，失败无成功报告，退出码 2 参数、3 身份、4 文件、5 封印、6 进程。独立 Linux 实验需外部总超时监督，局部 pidfd 观察 2 秒不证明整体强制取消。仅 fork 继承，不证明 exec 继承、真实 PostgreSQL 19/libpq 或真实后端身份绑定。

新增独立构建配方 `deploy/docker/Dockerfile.gateway-trust-native-capability`（Git Blob `05b1e958d0d8c62c3c24f44beb2da76acf547c71`）：复用原固定 linux/amd64 Node 24.18.0-bookworm 基础镜像摘要 `sha256:5711a0d445a1af54af9589066c646df387d1831a608226f4cd694fc59e745059` 仅作编译阶段，专用 context 仅固定 `probe.c` 与 Dockerfile，校验源码 SHA-256、RUN network=none、严格 C17 静态编译、记录 ELF SHA-256；最终 scratch 仅装配 root:root 0555 ELF 与 0444 摘要文件、数值 USER 999:999、固定 source/scope 标签、无 shell/网络客户端/库/卷；默认空 CMD 触发参数拒绝退出 2。选择 scratch 是独立合成能力候选，避免继承 PostgreSQL 镜像的 VOLUME、入口和凭据环境；不能将该镜像未来的内核能力结论直接当成保留数据库容器证据。尚无目标编译镜像实际工具链、实际 BuildKit 输出、Image ID/平台清单/config/DiffID、归档独立 ELF 字节或 Docker Desktop seccomp/隔离运行证据；配方未执行，不能宣称已构建或镜像固定身份已核验。实际构建、镜像导出与独立隔离运行应分开授权，后续独立合成容器也不得共享保留现场 PID、网络、秘密、卷或宿主资源。禁止给旧容器安装/复制本轮本机 ELF 或增加任何 capability。

协作 Linux 6.18.64 x86_64、Debian GCC 14.2.0、glibc 2.41 使用 `cc -std=c17 -Wall -Wextra -Werror -Wpedantic -O2 -static -fno-ident -Wl,--build-id=none` 编译。初版在封印阶段实际退出 5；独立合成诊断显示 memfd statx 掩码 0x173f 含挂载 ID 位，但数值为 0，不能直接复用普通挂载 inode 的非零 ID 检查。修正后普通文件和 procfs 的 statx 约束保持，匿名 memfd 使用独立 fstat 与原对象元数据和封印审核（E-307）。最终重复两次编译所得 ELF SHA-256 均为 `0e6997518b72de103484140d0921e5a0f45a85bb30ad43f3e73a82568789fc23`，cmp 相同；readelf 实际确认为 ELF64 x86-64 EXEC，无 INTERP、无动态段。这只是协作机同工具链字节一致，不是固定 Node 编译镜像的预期 ELF 摘要。独立 10 项实际进程回归全部通过：正常及重复运行各退出 0、无/额外/错误参数各退出 2、root/错 UID/错 GID/额外附加组/缺少 no-new-privileges 各退出 3；两次成功 JSON 精确匹配预期字段，八次拒绝 stdout/stderr 均为空，所有测试 stderr 为空，10 秒外部超时均未触发，随机合成临时目录零残留。GitHub 已创建源码 Blob 与本机 git hash-object 完全相同；临时本机 ELF、调试副本和构建产物不是正式制品，不提交、不移植。

编码前重新取得当前 AGENTS、ROADMAP、PROJECT_CONTEXT、VALIDATION、ADR、相关需求/设计与仓库规范，并取得 AI_MISTAKES.md 2671 行原件（Blob `4584928be5e4287bdde48b58665691a492bc9dea`）程序化筛查全文与复核相关条目，未完成逐段人工通读。协作环境 GitHub 直连 DNS 仍失败，无 Docker、pnpm 或 Vite+；本轮不声明新增配方实机构建、镜像身份、Windows 或全仓正式质量通过。保留原双容器、网络、卷、镜像及回执不动，不实际创建第三容器、不运行旧工具、不连接数据库、不读取实际凭据、不执行 DDL/DML、ACL、清理、启动、停止、重启或生产操作。fixedImageVerified、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、databaseBackendsReclaimed、productionAdmitted 等仍为 false。PR #308 保持 Draft、Assignee adui-dev，不合并。下一步先完成专用 context 与构建输出的实际固定身份和静态归档验证，再申请独立合成隔离能力运行；原保留现场的 helper 位置、权限、实际 libpq、同连接 SCRAM 和源字节真实性仍须独立证明。

#### 11.8.153 独立原生能力镜像固定构建与归档审核候选（2026-12-15）

2026-12-15：维护者 Windows 在 ea86cbb2 完成增量静态验收（774 个文件零警告、零 Lint/类型错误，811 个中文文案文件、114 份 Markdown 通过，git diff --check 和 git status --short 无异常输出）。原 75 项正式离线回归继续有效。本批新增独立原生能力镜像构建与归档审核，不修改原保留现场。

固定 C 源与 Dockerfile 由原 Git Blob 和 SHA-256 双重绑定；专用临时 context 仅含 probe.c 和 Dockerfile。沿用本机 Docker Desktop Linux 引擎与默认构建器预检，固定 linux/amd64、构建步骤无网络、禁止代理及外部构建配置覆盖、关闭 provenance/SBOM 导出、无标签覆盖，仅加载候选镜像；基础镜像固定摘要仍可能需要获取，不将其宣称为完全离线构建。构建和归档审核使用独立显式确认。构建回执保留完整 IID、目标描述符、配置摘要（如有）、两个有序 DiffID、原 metadata/inspect 摘要；固定 .artifacts/gateway-trust-native-capability 目录拒绝覆盖和自动重试。后续审核绑定原回执、同次导出前后本地身份和原始归档 SHA-256，核对 OCI 目标/平台清单、配置、层摘要与解压后 DiffID；仅接受受限 USTAR、时间 PAX、普通或 gzip 层，固定两份 root 所有文件、0555 ELF 和 0444 摘要文件，拒绝额外载荷、链接、whiteout、动态 ELF、可写可执行段或可执行栈等。未知实际归档形态拒绝而不降级。结构和摘要审核不能代替来源真实性、安全扫描或实际运行隔离。

- `scripts/gateway-trust-db-native-capability-image.mjs`：固定材料、构建回执、OCI 归档、层、权限及静态 ELF 审核。
- `scripts/gateway-trust-db-native-capability-run.mjs`：固定构建/归档审核两个独立确认入口、独立证据目录与本地镜像身份复核。
- `scripts/gateway-trust-db-native-capability-image.cases.mjs`：10 组原生 Node 回归（Docker 端口使用替身），纳入 `test:gateway:trust:boundary` 和共享配置精确断言。
- `scripts/gateway-trust-db-native-build-run.mjs`：仅导出既有默认构建器检查，供新独立编排复用。

协作环境 Node 22.16.0 实际执行新增 10 组回归，10/10 通过，0 失败/取消/跳过/todo（最终复验 157.907024ms）；使用真实 Node、文件系统与合成 Docker 端口/OCI 归档，覆盖身份、元数据与层篡改、载荷名册/权限、ELF 结构、材料绑定、独立确认、上下文回收、失败留证、重复操作、回执及导出前后身份漂移。原 C 源与配方恢复字节均匹配远端 Git Blob；实际严格静态编译后由新增 ELF 审核器通过，ELF SHA-256 与上一批协作机结果相同（0e6997518b72de103484140d0921e5a0f45a85bb30ad43f3e73a82568789fc23）。三个 MJS 通过语法检查；核心审核模块局部 checkJs/type check 允许隐式 any，不作为正式 Vite+ 验收。协作环境无 Docker/pnpm/Vite+，未实际构建、导出镜像或运行容器；新 Windows 正式质量检查及目标 Docker 证据仍待执行。

门禁：先完成本批 Windows 增量检查，再单独执行构建确认；审核须在审阅实际构建回执后另行确认；本轮不启动任何候选容器。不修改既有数据库/工具容器、镜像、网络、卷、真实凭据，不访问/认证数据库，不执行清理、DDL/DML、ACL 或生产操作。fixedImageVerified、sourceAuthenticated、startupAdmitted、productionAdmitted 等不得提前置真。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.154 Windows 增量验收与实际独立镜像构建诊断（2026-12-15）

维护者 Windows 从 `ea86cbb2` 快进至 `7dbcc1b9`，格式化工作区新增专项 10/10（151.4002ms，零失败、取消、跳过、todo），Vite+ 966 个文件格式正确、777 个受检文件零警告/Lint/类型错误，11 个 TSConfig 消费端、中文 814 文件、Markdown 114 份及 Git 差异检查通过。维护者提交并推送 `d25593be6a6d1f5b69f14c61e6fc0b6119847a0f`；GitHub 确认为原提交的唯一直接后继，变更仅三份能力镜像 MJS。此前 75 项正式离线回归仍有效，不重复要求验收。

随后固定构建命令仅返回“可信采集原生能力镜像操作未完成，外部诊断已脱敏；保留证据，禁止自动重试”，未提供成功 JSON、实际退出码、证据目录名册或 Docker 构建阶段信息。源码显示外层仅保留 CapabilityRunError；动态导入、本机 Runner、固定材料/目录和共享构建器检查、最终回执写入等其他异常可能落入同一通用分支。构建阶段内部的受控失败通常另有固定阶段，故不能从该输出断言 Docker 已开始构建或推定具体根因。原拒绝保持，实际镜像构建、归档及隔离运行未验收。

下一步仅通过现有只读导出函数核对当前预检及固定证据目录名册，参见 VALIDATION 的本批追加说明；当前观察不追认此前的成功构建或恢复原授权。禁止重试、覆盖、删除/重命名失败证据或镜像、启动任何候选容器、操作原双容器/网络/卷、读取实际凭据、访问数据库、执行 DDL/DML/ACL 或生产操作。所有实际准入继续关闭。PR #308 保持 Draft、Assignee adui-dev，不合并。

本次只更新实际验收和诊断处置记录，未修改原审核规则、编排或执行入口；后续依据只读观察修复确切拒绝项，不以扩大白名单或关闭固定证据检查换取通过。

#### 11.8.155 原生能力镜像只读预检与分阶段诊断候选（2026-12-15）

维护者 Windows 在 `0dc61276` 完成 Vite+ 966 个格式文件、777 个受检文件零警告/Lint/类型错误、114 份 Markdown 及 Git 差异检查。执行 §11.8.154 的只读诊断，currentPreflight=通过、rejectedStage=null、evidenceDirectory=缺失；builder.commandSucceeded=true、nameCount=2、namesMatch/driverMatches/endpointMatches/statusMatches 均 true、errorFieldCount=0、driverOptionsFieldCount=0。当前本机 Docker Runner、固定材料读取/字节审核及默认内置构建器预检通过；当前固定证据目录不存在。该观察不证明上一次失败的唯一根因、未曾调用 Docker、原父目录可写或此前不存在镜像，不追认原构建回执。

E-308 最小诊断候选仅修改 `scripts/gateway-trust-db-native-capability-run.mjs` 与原 cases：固定材料分别读取及字节审核、默认构建器、证据父目录准备/身份、候选目录独占创建/身份、临时上下文创建/材料写入/复核、原始 metadata/IID 读取、镜像检查、回执审核、inspect 及最终回执写入分别标注固定阶段；真实 CLI 动态导入、Docker 预检、仓库根目录解析、构建/归档编排和结果输出不再统一吞掉异常阶段。只传播本模块内部固定错误或已知固定阶段，未知异常正文、路径、环境和 Docker 输出继续脱敏；失败不生成新的成功回执、不删除或覆盖证据，最终回执写入前重新检查父目录和候选目录。原构建参数与归档审核函数逐字相同，原材料、镜像、目录、构建器和生产安全门禁不放宽，独立确认参数及集中测试入口不变。原 10 组测试名保留，新增 4 组（前置拒绝、目录留证、原始元数据缺失、独占写入冲突），正式目标 14/14。

协作 Linux Node.js 22.16.0 实际恢复候选编排原件，Git Blob `2ba8764ebacdceeeeda579585bd557a8a5e5d844` 与 GitHub 完全一致，node --check 通过；独立临时原生 Node 探针 13/13（404.31362ms，零失败、取消、跳过、todo），使用真实文件系统、独占写入和两个真实 Node CLI 子进程；Docker 端口及镜像/材料/归档审核为固定合成替身，不是完整仓库 14 项、实际 OCI 或 Docker。测试候选 Blob `d1c90b0325b7b65a67e33e1d5f993a7e52583d70` 已逐项核对 10 个原用例名和 4 个新增用例名及 LF，未在本地执行该完整文件。GitHub 直连 DNS 失败，首次压缩传输校验失败未使用错误副本，改用原始编排文本并核对 Blob；无 pnpm/Vite+/Docker，正式全仓质量未执行。已重新获取 2686 行 AI_MISTAKES.md 全文（Blob `e293357ae10f1e00695e05ea7d29e634923eafde`），程序化遍历 795 段并审阅相关诊断、证据和交付错误条目，未逐段人工通读。E-308 诊断候选待正式复验，原构建失败根因仍未证实。

下一步仅对新修订执行 Windows 14 项定向测试、Vite+、共享配置、中文及文档检查；全部通过后由维护者显式选择一次新的固定构建确认，原目录若已存在则仍拒绝，禁止自动重试、删除/覆盖/重命名原证据或既有镜像。此次确认仅针对独立合成能力镜像，不授权归档审核或运行容器；失败返回完整固定阶段及退出码，停止并留证。构建成功也必须先审阅实际回执再独立授权归档。不操作原双容器、网络、卷或实际凭据，不访问/认证数据库、不执行 DDL/DML/ACL、启动或生产操作。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.156 原生能力镜像实际构建回执拒绝与原件只读观察（2026-12-15）

维护者 Windows 在 `5f7d17e7` 格式化工作区执行原生能力镜像专项 14/14（197.0073ms，零失败、取消、跳过、todo），Vite+ 966 个格式文件、777 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、中文 814 文件、Markdown 114 份及 Git 差异检查通过。维护者提交并推送 `5dc54ef104520fa66785879225e332a5b3096b18`，远端核实为原提交直接后继，两份 MJS 差异仅折行格式，无业务或断言变更。E-308 外层阶段诊断及四项新增回归正式质量验收通过，既有 75 项无需重复。

首次新构建调用因复制命令将确认参数与 `mWrite-Host` 拼接，被唯一固定确认参数门禁拒绝；不是 Docker 构建失败。维护者随后以正确独立确认参数执行，实际返回“可信采集原生能力镜像编排失败：构建回执及本地身份；外部诊断已脱敏；保留证据，禁止自动重试”，退出码 1。按当前编排源码，固定构建命令已返回 status=0、原材料后置复核、metadata/IID 有界读取和同 IID 本地 image inspect 调用已通过；在 receipt 内审核拒绝或异常，未到 inspect.json 写入及最终成功回执签发。未取得实际原始 metadata/IID 或当次 inspect 正文，不能断言具体子校验根因、候选镜像当前状态或整个构建已验收。原临时上下文回收未报额外失败不等于另有独立回收证明。

本批只读诊断复用现有固定目录、有界文件、本机 Docker Runner 及原 receipt 审核器；仅读 metadata.json、iid.txt 与当前原 IID 的两次 image inspect，输出原始证据摘要、已知审核阶段、描述符/摘要/平台/层及固定配置比较布尔值，不输出任意环境值、标签值、入口正文、路径、外部错误或完整配置。当前 inspect 不是此前未写入的原始 inspect，不能追认原成功回执，不能作为归档或运行授权。若名册、文件或镜像在观察期间变化即停止，不修改原证据。下一步依据实际投影修正确切拒绝项，并独立评审原镜像复核/留证方案；不重新构建、删除/覆盖/重命名目录、导出镜像、启动容器、操作原双容器/网络/卷、读取实际凭据、访问数据库、执行 DDL/DML/ACL 或生产操作。

本轮只追加文档及临时诊断说明，不修改仓库可执行源码或任何审核条件；当前诊断尚未在维护者本机执行，新增文档正式检查待验证。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.157 原生能力镜像参数转义属性兼容及保留归档独立审核（2026-12-15）

维护者在 `cb4316ea` 完成 114 份 Markdown 检查及固定只读诊断，退出 0，`stable=true`。原失败目录恰有 metadata.json 和 iid.txt，未保存 inspect.json 或 build-receipt.json。本机 IID、目标描述符、Linux AMD64、双层 DiffID、固定用户/入口/标签/环境均匹配；目标 OCI manifest 长度 668，配置摘要缺省符合目标描述符模式。`firstRejectedCheck=入口运行属性`，仅 `runtimeAttributes.ArgsEscaped=false`，其余运行属性谓词均通过。此处 false 是原审核谓词结果，不是实际字段值；尚未直接取得实际字段类型或 OCI 配置原始字节。

候选修正仅在已审核 Linux AMD64、固定 exec 入口和空 CMD 的配置路径中，将 ArgsEscaped 与 Tty/OpenStdin/StdinOnce/AttachStdin/AttachStdout/AttachStderr 分开。依据 OCI [配置规范](https://github.com/opencontainers/image-spec/blob/main/config.md) 的遗留 Windows 命令行转义属性定义及 BuildKit [Dockerfile 转换实现](https://github.com/moby/buildkit/blob/master/frontend/dockerfile/dockerfile2llb/convert.go) 的 CMD 兼容赋值，接受缺省或真正布尔值，拒绝 null、字符串、数字、数组和对象；缺省按 false 投影，归档与 inspect 的布尔投影仍须一致。其他运行属性、平台、用户、入口、环境、摘要、层、文件权限、ELF 及资源门禁不放宽。固定审核子阶段仅从审核器私有 WeakMap 读取，拒绝同消息冒充，不回显任意外部异常。

本代只读观察绑定值：IID/manifest `sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`，原 metadata `sha256:50fa916c6e0489acd23e8ea4c87b3ed568dfde08c2bf65a5e771a974244c856f`，原 IID 文件 `sha256:e38fa0b2412ea0660d15c2db3a5eb3845dfc81dc0b9caa37a1eb766ecff968fa`，当前两次稳定 inspect `sha256:4146bbb051563f63f0c7ed2262bf8dc3c0cd2e7136bb9ee8cc32c3f27e97dba5`。这些公开技术摘要仅绑定此代现有观察，不证明历史回执、实际来源认证或生产准入。

增加独立唯一确认 `--confirm-review-retained-gateway-trust-native-capability`。CLI 固定本代观察四摘要，拒绝外部 IID、路径、摘要及构建器覆盖。原失败目录必须仍恰有两份原件；精确核对原件、导出前 inspect 原始字节、固定构建材料及修正后的配置审核后才执行一次有界 image save。归档长度、分块和摘要一致、导出前后 inspect 字节及原件复读一致、固定材料不变后，独占写入 `.artifacts/gateway-trust-native-capability-retained-review/observed-inspect.json` 和 `image.tar`。真实归档审核成功才独占签发 `retained-archive-receipt.json`，状态 GATEWAY_TRUST_NATIVE_CAPABILITY_RETAINED_ARCHIVE_REVIEWED；若结构审核失败，保留已写入的独立原始归档与观察，不签发成功回执。旧失败目录不写入、不改名、不删除；不生成或补造历史构建成功回执。

协作 Linux Node.js 22.16.0 将最终三个 MJS 及两份固定构建材料逐份恢复并核对 Git Blob：image `87e4be73b197463bcf3030b655d0963dc33ee87b`、run `7a749d0684aab943087cbfee7ea68a2e4dd2d012`、cases `02b68675adb292407a05788b08e16dbac56c04bd`、C `e46f72e4e920b0ff3d44693ad3584ee47f8d1f60`、Dockerfile `05b1e958d0d8c62c3c24f44beb2da76acf547c71`。三个 MJS node --check 通过；完整专项实际 20/20（320.240964ms），零失败、取消、跳过、todo；包含原 14 项及新增 6 项。使用真实 Node、文件系统、加密摘要、合成 OCI/ELF 归档与 Docker 端口替身，不等于实际 Docker 归档验收。协作环境缺 pnpm、Vite+、Docker，正式 Windows 检查、实际导出及现有镜像配置复验仍待执行。

后续仅在维护者明确选择并通过增量质量检查后执行本代独立归档确认；不得重建、重试、清理、改名或覆盖任一证据目录及原镜像，不运行容器、不操作原双容器/网络/卷、不读取实际凭据、不访问或认证数据库、不执行 DDL/DML/ACL 或生产操作。即使新审核成功，originalBuildReceiptPresent、originalBuildInspectPresent、historicalBuildReceiptRestored、originalContextReclaimVerified、fixedImageVerified、sourceAuthenticated、startupAdmitted、productionAdmitted 仍为 false，不可追认原构建成功或直接准入运行。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.158 保留归档实际验收与独立合成隔离计划候选（2026-12-15）

维护者 Windows 从 `3159c687` 格式化工作区完成原生能力镜像 20/20 专项（241.2898ms，零失败、取消、跳过、todo），Vite+ 966 个文件格式正确、777 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、中文 814 文件、Markdown 114 份、Git 差异检查通过。维护者提交并推送 `c5c5bac1809bcb5d1842f392e1b6580a31d1d77c`，远端核实为 `3159c687` 唯一直接后继，两份 MJS 差异仅格式折行，无有意逻辑或断言变化。实际独立保留镜像审核返回 GATEWAY_TRUST_NATIVE_CAPABILITY_RETAINED_ARCHIVE_REVIEWED，退出码 0；archivePayloadVerified、staticElfStructureVerified、localImageIdentityBound、retainedEvidenceRechecked、archiveRetained 均为 true。E-309 修正及本次实际归档审核验收通过；既有 75 项和此次 20 项正式质量无需重复。原失败构建的 inspect 和成功回执仍缺失，未恢复历史回执或证明原上下文回收。

实际固定观察：imageId/targetDigest/manifestDigest `sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`，TARGET_DESCRIPTOR，reportedConfigDigest=null；configDigest `sha256:d1792bbbb60329d8e6744985b9e53bdba22e8e724612588180b6b4de390bf12f`；archiveSha256 `sha256:8c15db9682b8bafe613099d2d6b8af3eba1e77eb5df9e22c74ad6d3415ff817d`；elfSha256 `sha256:2daaf5fb7e8b2013af733f557e56ab363d72bccb1251bb7dd0688d36a74d01bb`。两个有序 DiffID 为 `sha256:35fd466ef73adfa474c3e2f197e0acaed003af85fd8986cfa1d796406a6eb3c7`、`sha256:611134c9f82ca96543f6d79ba48ff58e1361ea98cf8bc8f6b36f37241a3a01cc`；层摘要为 `sha256:b0ad6418870440c97ee1397a35dd8a47769f76b81fc917c1cdd00dfafe9bdc1b`、`sha256:c09da2332aaea396dcc6bc149b0904a95f75307820f2b5335f9448ce50a041a7`。原 metadata `sha256:50fa916c6e0489acd23e8ea4c87b3ed568dfde08c2bf65a5e771a974244c856f`、IID 文件 `sha256:e38fa0b2412ea0660d15c2db3a5eb3845dfc81dc0b9caa37a1eb766ecff968fa`、稳定 inspect `sha256:4146bbb051563f63f0c7ed2262bf8dc3c0cd2e7136bb9ee8cc32c3f27e97dba5`；固定 C/配方 SHA-256 分别 `03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda`、`8fa92c04f79642187a8b507bcd20a94bffda38eb120901c4b9d5e47fde40d499`。目标 ELF 不要求与不同编译器/libc 的协作机 ELF 相同；结构与摘要不能证明编译来源真实性。

依据 §11.8.152、§11.8.157，新增只读 `scripts/gateway-trust-db-native-capability-isolation.mjs`，仅接受 `--confirm-plan-gateway-trust-native-capability-isolation`。CLI 绑定本代已验收固定摘要，调用原 fixedDirectory/readBounded、材料及 OCI/ELF 审核器；严格核对原失败目录两份、独立归档目录三份证据及固定 C/配方，重构原独立归档回执并按原 JSON.stringify 加 LF 的字节形式精确比较，不签发或补造历史回执。复用原 Windows 本机 Docker Desktop Runner；两次只读查询引擎 ID 的摘要、SecurityOptions（仅接受内置 seccomp 的已知形态）、完整同 IID 的 inspect 原字节和专用固定名称/标签的容器及专用标签网络/卷空基线，再复读全部固定原件，变化即拒绝。只输出绑定归档、镜像、ELF、回执摘要、引擎/安全选项摘要及候选契约的 planSha256。该摘要不具有授权语义，不等于实际 Engine 隔离或运行能力，不写入任何证据、不重新 build/save、不创建容器或触碰原双容器。

候选独立容器契约（待维护者对实际运行方案独立审批）：专用名称 adui-scada-gateway-trust-native-capability-selftest 和标签 org.adui.scada.lab=gateway-trust-native-capability-selftest；固定 Linux AMD64、999:999、原 exec 入口 /capability-selftest、唯一 --self-test，network none、独立 PID 命名空间、IPC none、独立 cgroupns、只读根、ALL cap drop、no-new-privileges、内置 seccomp，不使用 privileged/附加组、外部环境覆盖、绑定挂载、数据卷、外部设备或发布端口；唯一自建合成资源所需 /tmp tmpfs 为 rw,nosuid,nodev,noexec,size=1m,mode=1777。候选预算 16 PIDs、64 MiB 内存及同等总内存交换上限、CPU 0.5 核（contract.cpuQuota 表示核数），local 日志上限 1 MiB 单文件、restart no、pull never、不自动移除或重试，工作总截止候选 10 秒。实际创建仍需下一批独立确认、同次重新审核计划和资源空基线、停止态 HostConfig/Config/Mounts/NetworkSettings 证据和独立启动门禁；超时不能据 CLI 退出推定容器已退出或回收，不放宽 seccomp/capability，不操作旧现场。来源认证及实际镜像安全扫描仍未完成，有限合成实验不能替代真实数据库/工具隔离与生产准入。

新增 `scripts/gateway-trust-db-native-capability-isolation.cases.mjs` 共 9 组，接入 `test:gateway:trust:boundary` 及共享配置精确断言，不修改既有 20 项用例。协作 Linux Node.js 22.16.0 实际恢复并核对两个最终候选 Git Blob：实现 `b5598acc1f1049862f9b72b7f846da62487e29fa`、cases `b9a78c7559f9956edc8dd3989270b81c7b597dc7`；node --check 两份通过，新增专项实际 9/9（403.09479ms，零失败、取消、跳过、todo）。真实文件系统、加密摘要、原生 Node 和三次非法参数 CLI 子进程；Docker 端口、材料及 OCI/ELF 审核器使用合成替身，正向 CLI 实际接线、真实 Docker 只读计划与正式 Vite+/中文/文档检查未执行。协作环境 GitHub 直连 DNS 失败，无 Docker/pnpm/Vite+；重新获取当前 2709 行 AI_MISTAKES.md 全文（Blob `7ff171383548d2e11929b43902fad4edd64894b2`），按 800 段程序化筛查并复核相关错误条目，未逐段人工通读。

原失败及独立归档证据目录保持不动，不重复构建/导出、重试、清理或覆盖原镜像/证据，不创建、启动或删除任何容器、网络、卷，不读取真实凭据，不访问或认证数据库，不执行 DDL/DML/ACL。planOnly 为 true；executionAuthorized、historicalBuildReceiptRestored、fixedImageVerified、sourceAuthenticated、runtimeIsolationVerified、imageSecurityVerified、containersCreated、containersStarted、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、startupAdmitted、productionAdmitted 均为 false。PR #308 保持 Draft，Assignee adui-dev，不合并。

本批只实现独立只读计划。实际运行计划、停止态创建及启动操作分别留待维护者独立核准，详见 VALIDATION。

#### 11.8.159 独立隔离计划实机通过及中文门禁候选修正（2026-12-15）

维护者 Windows 从 `c5c5bac1` 快进至 `e5aa252e199a459f69cad388d282ec0fd7bc0136`，格式化后独立隔离计划专项 9/9（404.712ms，零失败、取消、跳过、todo），Vite+ 968 个文件格式正确、779 个受检文件零警告/Lint/类型错误，共享配置 11 个 TSConfig 消费端通过；中文检查报告隔离计划实现的 7 处 JSDoc 缺少中文，退出 1，后续文档、Git 差异及工作区状态检查未执行。正式整体质量验收未关闭，尚未取得格式化工作区与远端树一致性的证据。

维护者随后独立执行固定只读计划，实际返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_PLAN`，退出码 0。imageId `sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`、archiveSha256 `sha256:8c15db9682b8bafe613099d2d6b8af3eba1e77eb5df9e22c74ad6d3415ff817d`、elfSha256 `sha256:2daaf5fb7e8b2013af733f557e56ab363d72bccb1251bb7dd0688d36a74d01bb`、observedInspectSha256 `sha256:4146bbb051563f63f0c7ed2262bf8dc3c0cd2e7136bb9ee8cc32c3f27e97dba5`，与已验收固定身份一致；retainedReceiptSha256 `sha256:5db90215f6ae020edc505cdb498146c1c4cfffb14803aa969cb90d584b617824`、engineIdSha256 `sha256:ad2dbc4ed8903183d86703dcc6a911d5c423e8e35102a0157b7f68cd09f21480`、securityOptionsSha256 `sha256:4ee116007ae00bf2c86ad040e719a37b68c0dd08160d5667bf9458b7a5678566`、planSha256 `sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b`。archiveReverified、retainedReceiptReverified、localImageIdentityBound、dedicatedResourcesAbsent、planOnly 均为 true；executionAuthorized、historicalBuildReceiptRestored、fixedImageVerified、sourceAuthenticated、runtimeIsolationVerified、imageSecurityVerified、containersCreated、containersStarted、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、startupAdmitted、productionAdmitted 均为 false。实际只读计划验收证据单独保留，不将其视为执行授权或整体质量通过。

E-310 最小修正仅更改隔离计划实现的两段 JSDoc：为 AcceptedObservation 补充中文说明，将 IsolationPorts 的对象字面量类型改为等价的对象 typedef 与五条带中文说明的 property；原成员名、参数、返回值、可选 error 类型和观察摘要成员不变。原实现经反向替换两段注释后与父提交全文完全一致，测试文件、运行命令、固定契约、摘要和安全门禁不变。不改中文检查器、依赖、锁文件或测试断言。

协作验证：按远端中文检查器的逐行判断规则在完整目标源码复现 7 处失败，修正后 0 处；【验收证据更正】此前报告的独立 TypeScript strict checkJs、类型等价断言及候选夹具 node --check 未实际执行，撤回相应通过结论；当次实际只有中文检查规则的独立复现及源码文本对比，不属于原生 Node 或正式类型检查。维护者随后提供的实际 Windows 正式验收仍有效。未重新执行完整 9 项测试、原中文检查 CLI 全仓、正式 Vite+ 或文档门禁。已获取当前 2715 行 AI_MISTAKES 全文并程序化筛查相关条目，未逐段人工通读。

下一步仅完成中文、格式/Lint/类型、共享配置、Markdown 及 Git 差异复验；已通过的 75、20、9 项专项与实际只读计划不因注释修正而要求重复。若格式化产生未提交差异，审阅并保留，不强制覆盖。正式质量关闭后依既定路线独立审批停止态容器创建及核验，之后再独立审批启动；不将旧计划摘要用作授权，实际资源操作前须重新复验固定身份和空基线。不重复构建/导出，不删除或覆盖证据，不操作原双容器、网络、卷或实际凭据，不访问或认证数据库，不执行 DDL/DML/ACL 或生产操作。PR #308 保持 Draft，Assignee adui-dev，不合并。

#### 11.8.160 独立停止态创建及创建后宿主复验候选（2026-12-15）

维护者 Windows 在 `d1a714a9` 格式化工作区实际完成中文 816 个自有文件、Vite+ 968 个格式文件/779 个受检文件零警告、Lint 和类型错误、共享配置 11 个消费端、Markdown 114 份及 Git 差异检查。已核实维护者格式化提交 `92360f5253b23cc1b1be0bd928d31354753e9708` 为直接后继，两份 MJS 差异仅折行和等价括号调整，未发现业务、参数或断言变化。E-310 正式关闭，原 9/9 和实机只读计划证据继续有效。

新增独立停止态创建候选 `scripts/gateway-trust-db-native-capability-stopped.mjs`，唯一确认 `--confirm-create-stopped-gateway-trust-native-capability`，复用原本机 Runner 和同次只读计划，要求重新计算 planSha256 精确匹配 `sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b` 及原准入标志。固定专用镜像、名称、标签、linux/amd64、999:999、/capability-selftest --self-test、network none、私有 PID/cgroup、IPC none、只读根、ALL cap drop、no-new-privileges、内置 seccomp、1 MiB /tmp tmpfs、16 PIDs、64 MiB 内存及同等总交换上限、0.5 CPU、无重启/拉取/自动移除、local 1 MiB 单文件日志。本批另外固定 runc、init=false、禁用健康检查，均为候选限制，不改变原计划摘要或放宽权限。

预检通过后在 `.artifacts/gateway-trust-native-capability-stopped-review` 独占创建目录并以 wx 写入 `create-intent.json`；至多一次固定 docker container create（单次 CLI 截止 30 秒）。完整返回 ID 后审核两次完整 inspect 文本及 selected Config、HostConfig、Mounts、NetworkSettings 字段：created、PID 0、起止零值、未运行/暂停/重启/OOM/死亡、入口/用户/标签/环境、固定实际 OCI manifest digest/668 字节/mediaType、若提供 platform 须为 linux/amd64；所选资源隔离配置及部分默认屏蔽/只读路径，非完整内核策略。两次观察间调用新增 recheckGatewayTrustCapabilityStoppedHost，双次复验原件、当前镜像、引擎及安全选项、名称与标签仅本次 ID、专用标签网络和卷为空，末次复读原件。创建前后七项身份摘要及完整 inspect 文本一致，独占目录身份与意图字节复核后以 wx 留存 `stopped-receipt.json`，输出 GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_CREATED。stoppedReceiptSha256 是 imageId、planSha256、containerId、inspectSha256 四元 JSON 的绑定摘要，不是回执文件摘要；不保存任意 inspect 原文。失败只输出固定脱敏阶段，保留现场；超时、创建或写入失败不证明未创建或没有不完整文件，不自动重试、删除、启动。独占证据目录不是可信跨进程锁或审批，实际操作须独占本机 Docker。

恢复上轮候选四份原件并核对 Git Blob：隔离实现 `1047e2240e5395071c2cfeafe8b61e634218e17e`、隔离 cases `e0406660a637d8b6eba58211b2acf01f7d3bb13b`、停止态实现 `ad9b3020adfbbc0dd5b290cd55997a221c3469c6`、停止态 cases `9cd51ce8b8e487a1deef0054db88c7fd6ab69e52`。Node.js 22.16.0 四份语法检查通过，真实联合 node --test 22/22（原 9、创建后复验 3、停止态 10，375.471594ms，零失败/取消/跳过/todo）。真实文件系统、加密摘要和六次非法参数 CLI 子进程；Docker、归档审核和停止态回执端口使用合成替身。原中文检查器 Blob `3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9` 独立 10 文件夹具通过（四份原件及六个空配置占位）。TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters 报告三个未恢复动态依赖模块六条 TS2307，非完整类型检查通过。Git 直连 DNS 失败，协作无 pnpm/Vite+/Docker，未执行正式全仓检查、真实正向 CLI、真实创建意图/回执写入或容器创建。已取得 2723 行 AI_MISTAKES 全文并筛查相关条目，未逐段人工通读。

原 boundary 测试入口和共享配置精确断言增加新 cases。正式 Windows 质量通过后须维护者明确确认一次独立停止态创建；实际 inspect 默认形态仍待本机核实。成功仅表示 containersCreated/stoppedConfigurationVerified/resourcesRetained/postHostReverified=true；containersStarted、executionAuthorized、historicalBuildReceiptRestored、fixedImageVerified、sourceAuthenticated、runtimeIsolationVerified、imageSecurityVerified、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、startupAdmitted、productionAdmitted=false。内核能力实际运行须独立设计、审阅固定回执、复验及启动审批。禁止直接 docker start/run/exec、重试、删除或覆盖原证据、重建/导出镜像；不操作原双容器、网络、卷、真实凭据，不访问/认证数据库或执行 DDL/DML/ACL、生产操作。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.161 停止态候选正式质量验收及一次实机创建确认（2026-12-15）

维护者 Windows 从 `92360f52` 快进至 `2937dbc2`，执行格式化后联合专项 22/22（原隔离计划 9 项、创建后宿主复验 3 项、停止态 10 项，436.1624ms，零失败、取消、跳过、todo），中文 818 个自有文件、Vite+ 970 个格式文件/781 个受检文件零警告、Lint 和类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份及 Git 差异检查全部通过。维护者格式化提交 `1c4de10e43535a5874236163eba23fd9d9e5bc8d` 已推送；远端比较确认是 `2937dbc2c442f957d2c832384bcb752546822afe` 的唯一直接后继，四份 MJS 差异为折行、尾逗号和 emptyMap 返回表达式外层等价括号。按保留字符串及注释的轻量词元比较复核，未发现业务逻辑、隔离参数或断言变化。此为静态比较及维护者实测记录，不是协作机重新运行测试。

格式化后四份源码 Blob：隔离实现 `8d04b49971199c541f0883b9ea17a79ebffe8844`、隔离 cases `f692ba63706fe238d3d887fa7651bd0aa77ecb7c`、停止态实现 `90cc540c9bbd32802c84b21b00efe738d42b142b`、停止态 cases `175215797180a1faed8981ae4e98383ae7c1c65a`。正式增量质量关闭。

E-310 的历史协作机独立 TypeScript 类型等价及 Node 语法通过描述无实际执行依据，已明确撤回；本次正式质量关闭只依据维护者提交的真实 Windows 日志及远端源码身份。该更正不否定维护者此前已通过的 9 项、实际只读计划或本次 22 项实测。

维护者同意继续，下一步由维护者在独占的 Windows 本机 Docker Desktop 环境单独执行固定停止态创建确认，至多一次。沿用 ADR-0080 §11.8.160，不更改执行源码、旧计划摘要、原件或固定镜像，不重复已通过的 22/20/75 项及实际归档或只读计划。执行前由现有脚本同次重新核验固定原件、宿主身份及专用资源空基线；独占留存创建意图，创建后复验两次完整停止态及固定资源名册。若任何阶段拒绝或超时，保留现场，不自动重试、删除、启动或签发成功回执。实际停止态创建及核验尚未执行，未取得成功回执；不将质量通过或计划摘要视为启动授权或内核隔离证据。不操作原双容器、网络、卷、真实凭据或数据库，不执行 DDL/DML/ACL 和生产操作。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.162 独立停止态实机验收及原生能力运行核验候选（2026-12-15）

维护者 Windows 在 `1c4de10e` 对应已验收执行源码工作区实际执行固定 `--confirm-create-stopped-gateway-trust-native-capability`，返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_CREATED`、退出码 0。containerId `b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef`，imageId `sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`，planSha256 `sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b`，inspectSha256 `sha256:6bff3849b6d0a39698496f74ebe4e399229ce446dc131b4af6b2c51366f940ba`，stoppedReceiptSha256 `sha256:999fca8abb42636d833b9a92213daaa926ba2360d85b3c5634831e7d2b12a2ee`。协作实际 Node SHA-256 重算固定四元 JSON 绑定匹配，非回执文件摘要。stoppedConfigurationVerified、containersCreated、resourcesRetained、postHostReverified 为 true，其余启动、运行隔离、实际凭据、数据库、镜像安全及生产准入标志为 false。停止态实机验收关闭；未单独读取维护者本机回执文件原字节，保留固定容器及原件。

新增 `scripts/gateway-trust-db-native-capability-runtime.mjs`，唯一独立确认 `--confirm-run-gateway-trust-native-capability-selftest`。固定本次完整容器 ID、四元停止态绑定及原计划七项宿主身份，复用 Windows 本机 Runner、停止态审核及固定原件/宿主名册复验。启动前核对原目录精确两文件名册、重构原意图及回执的 JSON 加 LF 原始字节、停止态 inspect 摘要、从未启动及空日志。独占新目录 `.artifacts/gateway-trust-native-capability-runtime-review` 和 `run-intent.json`，再核对原件及停止态；只允许一次固定 ID 的 `docker container start --attach`，无交互输入。CLI 超时 10000ms，附着单调时钟耗时检查；独占 `attach-observation.json` 留存脱敏退出码、错误、耗时、固定帧匹配及有界 stdout 摘要。仅接受 C 源唯一成功 JSON 帧加 LF、空 stderr、CLI 退出 0。实际退出必须 exited、PID 0、退出 0、无 OOM/错误/重启、起止时间合法且运行不超过 10000ms（毫秒精度）；比较 ID、镜像描述符、Created、入口/参数、Config、HostConfig、Mounts、NetworkSettings，复用原审核器的静态配置判定，不篡改真实退出证据。仅在同一端口前后两次实际 version/info 匹配 E-296 固定 Engine 29.10.1/API 1.57/GitCommit 54cd494/linux/amd64/cgroup v2/不支持 OomKillDisable 时，允许 false 到 null 默认展示转换，其他字段保持严格比较。独立 logs 精确匹配附着帧，原件、固定宿主及完整退出 inspect 再次复验后独占写 `runtime-receipt.json`，返回 GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_REVIEWED。syntheticKernelCapabilitiesVerified、exitVerified 仅代表该固定合成程序报告及退出核验，不等于完整 runtimeIsolationVerified、真实凭据、数据库、来源认证、镜像安全或生产准入。CLI 超时不能保证远端进程强制终止；异常或超时保留现场，禁止自动重试、删除、停止或 kill，不签发成功回执，后续只读诊断及具体处置独立评审。

协作 Linux Node.js 22.16.0 实际两份新增 MJS node --check 通过；完整新增专项 6/6（226.565128ms，零失败、取消、跳过、todo）。真实 Node、加密摘要、三次真实非法参数 CLI 子进程；Docker、固定宿主、停止态审核和文件留证端口使用合成替身，非真实正向 CLI 或 Docker。覆盖独立确认、一次启动、回执与前置拒绝、附着超时/错误/帧、退出及证据漂移、固定 OOM 转换及未知引擎拒绝。本地实际测试文件与远端 Blob 完全一致：runtime `4f99fd83b3b3bcb636d0276f55932a577f9442fe`、cases `2f92dc4379ebffa5fbe66f88423c82d5da8725a7`。远端两份源码按原中文检查规则模拟筛查 0 处，C 成功帧逐字节比较一致。实际局部 TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters 使用本机 Node 类型声明报告五个未恢复动态导入 TS2307，非完整类型检查通过。GitHub 直连 DNS 失败；协作无 pnpm、vp、Docker，未执行正式全仓质量、真实正向 CLI 或容器启动。已取得当前 AI_MISTAKES 全文 2732 行并筛查相关条目，未逐段人工通读。

先执行 Windows 新增 6 项和增量质量门禁；正式质量通过后须维护者另行明确确认一次固定合成自检。不得重复已通过的 75/20/22 项、归档、实际只读计划或停止态创建。不得直接 Docker start/run/exec、重试、删除或覆盖原证据；无并发 Docker 操作，保留独立容器及原双容器、网络、卷。不操作真实凭据或数据库，不执行 DDL/DML/ACL、生产操作。实际运行尚未取得证据，PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.163 独立原生能力运行候选 Windows 质量验收（2026-12-15）

维护者 Windows 在 `e9df2ba8` 拉取后的工作区执行 `vp check --fix`，随后运行新增原生能力专项 6/6（238.2658ms，0 失败、取消、跳过、todo）、中文文案检查 820 个文件、`vp check` 972 个格式文件及 783 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份和 `git diff --check`，均通过。两份运行核验 MJS 经格式化后由维护者提交并推送 `d4c0503f3ab2cd8874e9e0f5382722620b688f25`，提交钩子 `vp check --fix` 通过；GitHub 已核对该提交及两份变更文件。证据来自维护者提供的终端记录，非协作环境再次执行；未取得推送后本机工作区状态。Windows 新增运行候选质量门禁按证据关闭，不等于实际容器自检。

下一步仅允许维护者在原 Windows Docker Desktop 环境、确认无并发 Docker 操作后，独立执行一次既有固定合成自检入口。保留原固定容器、镜像、停止态回执、原双容器及网络和卷；不重新创建、不直接 Docker start/run/exec、不重试、不自动停止或删除、不改证据、不操作真实凭据或数据库，不执行 DDL/DML/ACL。仅通过唯一显式运行确认参数进行本机一次性操作，不将开发授权或质量通过视为实际执行证据。10 秒 CLI 截止不保证远端进程终止，任何失败均保留现场并停止后续流程。实际内核能力自检、数据库及生产准入仍未验收；PR #308 保持 Draft、Assignee adui-dev，不合并。

沿用 §11.8.162 固定执行入口、镜像、停止态绑定及成功协议，本轮仅更新文档，不改执行源码或重新审批隔离参数。真实自检成功仅关闭固定合成内核能力和实际退出核验，不等于真实凭据、完整运行隔离、数据库或生产准入。

#### 11.8.164 独立原生能力运行前日志观察拒绝（2026-12-15）

维护者 Windows 从 `d4c0503f` 快进至 `2ac854894bb9caff5aca59276e0003ec7c4f9bcc`，`vp check` 972 个格式文件、783 个受检文件零警告/Lint/类型错误，114 份 Markdown、Git 差异检查及空工作区输出通过。随后单独执行固定原生能力自检入口，得到“可信采集原生能力运行核验失败：运行前日志观察；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动”，实际退出码 1。真实自检未通过，Windows 静态质量验收仍有效。

远端 runtime Blob `708c4776d16c610aa16824a744dc6454cf3280ba` 中，`query(logs, "运行前日志观察")` 位于原件、停止态、宿主复验及 OOM 前置判断之后、独占 reserve 和附着 start 之前。该阶段拒绝覆盖命令异常、非零或空退出状态、非字符串 stdout、非空 stderr 和超限输出；若查询成功但日志非空则是另一个错误“运行前日志非空”。按控制流本次未调用 reserve、start、observe 或 retain，实际容器及目录状态仍需独立本机复验；没有运行成功回执。原始 Docker 退出码、stderr 和 error 类型未保留，不能认定具体根因或 C 程序失败。

已读取固定引擎 GitCommit `54cd494` 的 [daemon/logs.go](https://github.com/moby/moby/blob/54cd494/daemon/logs.go)、[daemon/container/container.go](https://github.com/moby/moby/blob/54cd494/daemon/container/container.go) 和 [daemon/logger/local/local.go](https://github.com/moby/moby/blob/54cd494/daemon/logger/local/local.go)：未运行容器的日志读取可调用 StartLogger，local 驱动可初始化内部日志目录和文件。因此日志查询并非保证无守护进程内部存储副作用，不能用缺少日志文件或该源码推定本次实际错误；禁止直接读取、创建或改写 Docker 私有日志文件。

暂时冻结原实际运行入口，保持原镜像、容器、停止态证据、双容器、网络和卷。只允许同一 Windows 本机受控 Runner 的固定容器观察：先核对固定完整 inspect 摘要、从未启动状态、同一引擎及运行意图目录不存在，再独立一次查询日志命令的退出码、异常分类、stdout/stderr 字节数及脱敏分类，复核观察前后状态；若前置漂移则不查询日志。该查询可能初始化 Docker 内部日志存储，但不启动容器、不写项目证据或签发回执。禁止重试原自检、直接 start/run/exec、停止、删除、覆盖、手工补证、放宽日志门禁或操作真实凭据及数据库。具体修复和首次启动的独立授权须依据实机诊断结果再评审；PR #308 保持 Draft、Assignee adui-dev，不合并。

本轮不改变 §11.8.162 固定执行契约和全部准入状态；无真实内核能力、凭据、数据库或生产准入证据。

#### 11.8.165 固定容器日志拒绝实机诊断（2026-12-15）

维护者 Windows 执行 §11.8.164 独立诊断，诊断程序退出码 0，engineMatched、stoppedInspectMatched、runtimeDirectoryAbsent、stable 均为 true，containerStarted、databaseAccessed、productionAdmitted 为 false。固定 `container logs` 命令实际退出码 1、logErrorCode=null、stdoutBytes=0、stderrBytes=83、stderrSha256=`sha256:73cd41bda8d98d78c6c4122d7b314135fc53d000c8fd060b86ccb721efb31ec6`；仅 daemonError=true，missingFile、permissionDenied、loggerError、localLogDirectoryError、invalidArgument、timeout、bufferExceeded 分类均为 false。此处诊断程序成功仅代表前后观察稳定，不代表日志查询或真实原生自检通过。原固定容器仍符合从未启动的完整 inspect 及停止态审核，运行意图目录不存在。

协作复核固定 Engine `54cd494` 的 daemon 日志 API、local 日志驱动和相关错误定义；对照源中已知错误及候选未启动错误文本实际计算摘要，未匹配已观察的 83 字节 stderr SHA-256。分类 false 仅代表既有正则未匹配，不能排除对应底层根因；原诊断未保留错误正文，故不能以摘要或 daemonError=true 推断确切语义，更不能按摘要直接接受失败。

下一步只为定位原错误，在同一维护者 Windows 本机受控 Runner、无并发 Docker 操作时，复核固定引擎、容器完整停止态摘要和运行意图目录不存在后，独立一次固定日志查询；观察前后保持一致，且状态 1、无子进程错误、stdout 为空、stderr 83 字节及摘要与上述实际观察完全一致时，仅在本机显示单行已绑定 Daemon 错误理由，供维护者检查并按需脱敏后提供。不采集其他容器日志、环境值或私有日志文件，不写项目证据。若证据不匹配或漂移，保留拒绝，不继续。禁止重试原自检、跳过日志门禁、直接 start/run/exec、停止、删除、重新创建、补造或覆盖证据，不访问真实凭据或数据库；修正及首次启动须根据实际错误再评审。PR #308 保持 Draft、Assignee adui-dev，不合并。

本轮不改变 §11.8.162 执行契约或准入状态，具体根因与实际原生能力仍未验证。

#### 11.8.166 日志压缩冲突根因及新一代隔离修正候选（2026-12-15）

维护者 Windows 执行 §11.8.165 固定错误理由提取，实际返回 GATEWAY_TRUST_NATIVE_CAPABILITY_LOG_REASON，stable=true、errorMatched=true、containerStarted=false、databaseAccessed=false。实际错误正文为 `Error response from daemon: compression cannot be enabled when max file count is 1`。输出中未附最后一行诊断退出码，不补记退出码。协作机实际 Python SHA-256 复算该 ASCII 正文加 LF 为 83 字节、`sha256:73cd41bda8d98d78c6c4122d7b314135fc53d000c8fd060b86ccb721efb31ec6`，与维护者前次证据完全匹配。原容器仍未启动，运行目录仍不存在；原停止态创建事实保留，实际内核能力未通过。

根因已定位：原固定隔离计划 `logDriver=local`、`logMaxSize=1m`、`logMaxFiles=1`，创建参数显式 max-file=1，但没有显式 compress。实际引擎 GitCommit `54cd494` 的 [local/local.go](https://github.com/moby/moby/blob/54cd494/daemon/logger/local/local.go) 定义 defaultCompressLogs=true，ValidateLogOpt 仅检查选项键；[local/config.go](https://github.com/moby/moby/blob/54cd494/daemon/logger/local/config.go) 的 newConfig 从默认值装配并调用 validateConfig，当压缩开启且 MaxFileCount<=1 时返回上述完全一致的错误。停止态创建及 inspect 校验通过不能证明日志驱动可初始化。原 C 程序未执行，此次不归因于内核、seccomp 或 C 实现。

同一固定引擎的 [UpdateConfig](https://github.com/moby/moby/blob/54cd494/api/types/container/hostconfig.go) 仅包含 Resources 与 RestartPolicy，不包含 LogConfig；受支持的容器更新入口无法原地更改该日志配置。不得修改 Docker Desktop 守护进程全局默认设置、私有 hostconfig.json 或内部存储，不得通过跳过日志门禁、日志驱动 none、直接启动、重命名或删除原容器规避。本轮停止使用原执行入口，保留旧固定容器 b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef 及全部原意图、回执、镜像与归档。

最小修正候选（待维护者明确批准新一代独立容器方案）：复用原固定镜像、归档、ELF、宿主身份与其余隔离参数，保持 local、max-size=1m、max-file=1，新增显式 `compress=false`，inspect 的 LogConfig 精确包含该字符串属性，隔离契约同时绑定 logCompress=false。不能原地修改旧容器；建议新一代独立名称 `adui-scada-gateway-trust-native-capability-selftest-v2`、独立 lab 标签 `org.adui.scada.lab=gateway-trust-native-capability-selftest-v2`、新证据目录（建议 gateway-trust-native-capability-stopped-review-v2 与 gateway-trust-native-capability-runtime-review-v2）。仅候选名称和目录，不视为已批准或已存在。旧名称及旧 lab 名册精确只含旧完整 ID，新名册创建前为空、创建后只含新完整 ID，两代标签网络及卷均为空；旧停止态完整 inspect、回执字节与原运行目录缺失状态在新操作前后复验。新计划绑定旧容器身份、旧计划/观察/回执、实际拒绝摘要及新完整配置，独立计算新摘要，不复用旧授权、计划摘要或伪造新容器 ID。

新一代批准后集中实现计划、停止态创建和后续运行审核候选、相应正负向回归及文档。创建阶段须在独占登记后至多一次创建新停止态容器，实际独立 `container logs` 必须退出 0、无子进程错误、stdout 与 stderr 均为空，完整停止态及配置、宿主和两代名册保持稳定，才签发新停止态成功回执；任何失败保留现场，不自动重试或删除。需覆盖漏配 compress、显式 true、类型/额外字段、非零日志结果、日志非空、旧容器/原件漂移及新旧名册冲突的拒绝。新实际容器创建与首次启动仍分别独立确认，后续运行绑定实际新完整 ID 和观察摘要，不能从外部任意参数接管。复用已验收镜像，不重新构建或导出，不操作原双容器、网络、卷、真实凭据、数据库或 DDL/DML/ACL。全量运行隔离及生产准入继续 false，PR #308 保持 Draft、Assignee adui-dev，不合并。

此节为待审批修正设计，不是新一代实际计划、创建或启动授权，不替换旧 §11.8.162 的实际证据，不改变路线及准入状态。

#### 11.8.167 E-312 V2 独立隔离修正实现候选（2026-12-15）

维护者明确同意 §11.8.166 的 V2 方案：原 V1 容器及全部证据保留冻结，复用固定镜像，只修正日志压缩配置与新代次身份。此次授权限于开发及仓库交付，真实 V2 创建、真实启动仍分别独立确认，不恢复 V1 运行授权。

代码提交 `c82d2459b919eb39522e087388f65042d8b8dfca`：提取原隔离契约副本构造器，复用原停止态和运行审核逻辑，V1 契约、命令及回执格式保持原语义。新增 `scripts/gateway-trust-db-native-capability-v2.mjs`，唯一固定计划及停止态创建确认分别为 `--confirm-plan-gateway-trust-native-capability-v2` 与 `--confirm-create-stopped-gateway-trust-native-capability-v2`，不提供真实启动 CLI。新独立名称及 lab 标签均以 `-v2` 结尾；保持 local、max-size=1m、max-file=1，显式 compress=false，审核精确 LogConfig 三字段，不接受缺失、true、布尔假值或额外选项。固定旧容器、旧停止态意图与回执原字节、旧运行目录缺失状态、原镜像和归档、宿主及两代专用名册前后复验。新计划绑定旧停止态四元身份、回执摘要、E-312 拒绝摘要和完整修正契约。新创建意图使用 `.artifacts/gateway-trust-native-capability-stopped-review-v2` 独占目录；创建前后复验宿主与两代名册，至多创建一次。新容器完整观察经静态审核后，独立固定日志查询必须退出 0、无子进程错误、stdout/stderr 均空，末次完整观察一致才独占写停止态回执，返回 GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V2_CREATED、logReadabilityVerified=true。异常保留现场，不清理、重试或启动。

V2 运行编排仅提供合成测试及未来固定实机装配候选 `runCapabilityV2Candidate`，拒绝旧 ID、旧计划及旧回执，绑定新计划、实际新停止态完整 ID 与观察摘要，复用原成功帧、10 秒附着截止、独立日志和退出配置门禁。尚无真实 V2 容器、实际新完整 ID、实际新观察摘要或运行回执，不能从外部参数接管；后续实机入口需另行绑定维护者实际验收的新身份。V1 原 CLI 和纯审核保留历史实现，当前冻结边界继续禁止实际调用 V1 创建或运行入口。

协作验证：从候选提交重新获取实际源码，在 V8 适配器（自实现 SHA-256、Buffer、深比较、断言、时钟和 Docker/文件端口替身）执行 V2 6/6、V1 停止态 9/9、V1 运行 5/5，共 20 通过、0 失败，3 项包含真实 CLI 子进程的测试未执行；另对实际 V2 参数判定函数执行 5 个纯确认/拒绝断言通过。SHA-256 适配器与标准 abc 向量及实际 E-312 错误正文摘要匹配。原计划摘要复算仍为 `sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b`，V2 静态候选计划摘要为 `sha256:cbcbcc9aa3f4d56aa5b55ce4913633cc49ff5e402417bec54d831515ec514c49`，并非真实本机计划回执。5 份原生能力 MJS 经去除 ESM 声明及适配 import.meta 的 V8 异步函数语法解析通过，6 份变更 MJS 按原中文检查器规则投影扫描 0 处，package.json 与共享配置的 boundary 入口一致。未完成完整 Node 原生源码恢复、真实 CLI 子进程、TypeScript/Vite+、全仓中文/文档/配置检查或 Docker。协作机 Node 22.16.0 可用，但 GitHub Git 直连 DNS 失败且无 pnpm、vp、Docker。完整错误复盘 2741 行已获取并逐行程序化筛查，相关条目已核对，未完成逐段人工通读；保留该限制，不宣称完全满足人工通读或正式质量。

新增 V2 专项 7 项已接入原 `test:gateway:trust:boundary` 及共享配置精确断言。由于共享隔离/停止态/运行审核代码发生变化，正式 Windows 集中仅复验直接受影响的原 12+10+6 项及新增 7 项，共预计 35 项；不重跑此前无关 75/20 项，不重复镜像构建、归档导出或 V1 创建。质量通过后仅执行 V2 独立只读计划，取得真实计划摘要再确认实际 V2 停止态创建。原 V1 容器、原双容器、网络、卷、所有原件保留，不操作真实凭据或 PostgreSQL，不执行 DDL/DML/ACL、不扩大权限。实际日志可读性、内核能力和生产准入尚未验收；E-312 不关闭，PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 11.8.168 E-312 V2 Windows 增量质量及实际独立只读计划通过（2026-12-15）

维护者 Windows 从 `2ac854894bb9caff5aca59276e0003ec7c4f9bcc` 快进至 `9b770869c5a3b912a7c8034c7b239fefb2d0b4bb`，执行 `vp check --fix` 后完成直接受影响的四组原生能力专项 35/35（隔离 12、停止态 10、运行 6、V2 7；零失败、取消或跳过，455.3972ms）；中文文案 822 个文件、Vite+ 974 个格式文件/785 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份及 Git 差异检查通过。维护者随后将四份格式化 MJS 提交并推送至 `736a19a5dae6c827a13e484b66f11da07bbe405d`，GitHub 已核对实际 HEAD 与该提交一致。上述验收基于维护者提供的本机命令输出，协作端未重复执行。

维护者在该提交后单独执行 `--confirm-plan-gateway-trust-native-capability-v2`，实际返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_V2_PLAN`、退出码 0。实际 `planSha256=sha256:cbcbcc9aa3f4d56aa5b55ce4913633cc49ff5e402417bec54d831515ec514c49` 与 §11.8.167 的静态候选一致；固定 `imageId=sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`，原停止态绑定、日志拒绝摘要、宿主及新契约一致。实际计划报告 `planOnly=true`、`originalStoppedPreserved=true`、`dedicatedResourcesAbsent=true`，`contract.logCompress=false`；`executionAuthorized`、`containersCreated`、`containersStarted`、`runtimeIsolationVerified`、`actualCredentialAccessed`、`databaseAccessed`、`databaseAuthenticated`、`startupAdmitted`、`productionAdmitted` 均为 false。计划通过不等于真实创建、日志驱动初始化或内核能力通过。

按既定路线，下一项仅限同一维护者 Windows 本机、独占 Docker 且无并发现场操作时，由维护者独立显式确认执行既有 V2 停止态创建入口 `--confirm-create-stopped-gateway-trust-native-capability-v2`。脚本重新复验原件、原容器、宿主及两代名册，独占登记意图，至多创建一个新固定停止态容器，独立日志查询成功且 stdout/stderr 为空、末次观察一致后才签发新停止态回执。真实新 ID、inspect 摘要及回执摘要必须来自该次实际结果；任何异常保留现场，不重试、不删除、不直接启动。原 V1 容器、原双容器、网络、卷、镜像及证据保持不动。不提前实现或执行真实 V2 启动入口，不访问真实凭据、PostgreSQL 或执行 DDL/DML/ACL；实际日志可读性、运行隔离及所有生产准入仍未通过，E-312 尚未关闭。PR #308 保持 Draft、Assignee `adui-dev`，不合并。本次仓库增量只更新研发/验收文档，不改变执行源码、授权或路线。

#### 11.8.169 E-312 V2 实机停止态通过及固定自检运行入口候选（2026-12-15）

维护者 Windows 在 `6b5ddaa2e729b1719a7b1b2da3f92d238d8daed8` 实际完成 Markdown 114 份及 Git 差异检查，随后独立执行 V2 停止态创建，返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V2_CREATED`，退出码 0。`stoppedConfigurationVerified`、`logReadabilityVerified`、`containersCreated`、`resourcesRetained`、`postHostReverified` 均 true；`containersStarted`、`executionAuthorized`、`actualCredentialAccessed`、`databaseAccessed`、`databaseAuthenticated`、`runtimeIsolationVerified`、`startupAdmitted`、`productionAdmitted` 均 false。V2 单文件禁压缩修正通过实机停止态日志查询，E-312 原日志可读性阻塞按此范围关闭，不宣称已实际启动或内核自检通过。实际 `imageId=sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`、`planSha256=sha256:cbcbcc9aa3f4d56aa5b55ce4913633cc49ff5e402417bec54d831515ec514c49`、`containerId=f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7`、`inspectSha256=sha256:1e038b235a3616517aa48d13cba905ecb465cfdf21c730a49e958f1e194efa55`、`stoppedReceiptSha256=sha256:8a60770eb457634cc770c7c9543db44a917e221cf8e0920d2fdb7fcf355ec74c`。协作 Node.js 实际 SHA-256 复算停止态绑定与回执摘要一致。

新增 `scripts/gateway-trust-db-native-capability-runtime-v2.mjs`，独立固定确认 `--confirm-run-gateway-trust-native-capability-selftest-v2`，不接受任意 ID、镜像、命令或附加参数。绑定已实测身份，核对 V1/V2 停止态原始意图与回执字节、目录身份与精确名册，要求两代运行目录均不存在；前后复验原 V1 容器完整停止态、两代资源名册、固定镜像、归档、ELF 和宿主。独占 `.artifacts/gateway-trust-native-capability-runtime-review-v2`，仅留存 `run-intent.json`、`attach-observation.json`、`runtime-receipt.json`，登记后再次复验，固定唯一一次 `container start --attach` 及 10 秒预算。复用原运行编排的合成成功帧、零退出、独立退出日志、退出配置与末次宿主复验；异常、意图冲突、原件及附着记录漂移均拒绝，不重试、不清理。原计划/创建入口语义不变，原 V1 不恢复执行授权。两共享模块仅导出既有异常类，保留固定拒绝阶段，修正候选引用未导出类的问题（E-313），名册比较采用长度和成员核验，不依赖排序。

新增独立运行接线专项 8 项，接入 `test:gateway:trust:boundary` 和共享配置精确断言。协作 Linux Node.js 22.16.0 实际恢复并核对上一轮两个原始候选 Blob，原七项 7/7（1443.652185ms）。修正后两份新增 MJS `node --check` 通过，最终隔离目录全八项首轮 7 通过、1 因原仓库运行模块未恢复报 ERR_MODULE_NOT_FOUND；按七项明确名称筛选复验实际 7/7、0 失败取消跳过（2483.725941ms），最终实现 Blob `a362170ad95100e5f38e22ee70461c6c5ba09f7c`、测试 Blob `c45a7cd05c8f533f1d9e2309b4fb1e6c4ba2eb81` 与实测文件一致。第八项实际共享异常类导入待完整仓库验证；已静态核对两个原模块导出及测试入口一致，不计为实测通过。GitHub Git 直连 DNS 失败，协作端无 pnpm、Vite+、Docker，未执行正式类型、中文、共享配置、文档或真实 Docker 检查。错误复盘 2749 行已取得并程序化筛查相关条目，未完成逐段通读。

正式 Windows 集中增量运行直接受影响的原运行 6 项、V2 7 项、新运行 8 项，预计 21 项，执行中文、零警告 Vite+、共享配置、文档与 Git 差异检查，不重复已经通过的隔离 12/停止态 10 项、真实计划、创建、构建或归档。质量通过、格式差异审查提交且工作区干净后，仅由维护者在同一独占本机 Docker 环境独立显式确认一次固定 V2 合成自检。CLI 超时不保证远端进程已退出，异常保留现场，不自动停止、删除、重试、直接启动或补证。原 V1 容器、原双容器、网络、卷及证据保持不动，不访问真实凭据或 PostgreSQL，不执行 DDL/DML/ACL，不开放实际业务启动和生产准入。PR #308 保持 Draft、Assignee `adui-dev`，不合并。

#### 11.8.170 V2 实机附着自检拒绝及独立只读诊断（E-314）（2026-12-15）

维护者 Windows 从 `6b5ddaa2e729b1719a7b1b2da3f92d238d8daed8` 快进至 `350ff96a6306c0e7d3b404083a31d7ecfca2b03e`，格式化后实际原运行 6 项、V2 7 项、新运行 8 项联合 21/21（440.5315ms，零失败、取消、跳过、todo），中文 824 个文件、Vite+ 976 个格式文件/787 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、114 份 Markdown、Git 差异检查均通过。新增共享异常类导入测试实际通过，E-313 正式质量阻塞关闭。维护者格式提交 `465c2bc2637d603d55829a496ecc3ec22187d9e4` 已推送，远端核实唯一直接后继及两份 MJS 变更范围。随后独立实际 V2 自检返回“可信采集原生能力运行核验失败：附着自检失败或超时，远端退出状态未确认；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动”，退出码 1。正式质量通过不等于真实自检通过。

按实际 `gateway-trust-db-native-capability-runtime.mjs` 控制流，此阶段位于前置门禁、独占运行意图及附着观察留存之后；失败谓词为子进程错误、CLI 非零退出、超过 10000ms 或固定 stdout/stderr 协议不匹配，尚未进入实际退出态审核。不能据此认定远端已正常退出、实际 C 失败阶段或具体 syscall/seccomp/内核原因。当前 `attach-observation.json` 实际内容未提供，不能假定退出码、耗时或摘要。既有 C `scripts/gateway-trust-db-native-capabilities.c` 固定入口返回 2 参数、3 identity、4 synthetic_open、5 synthetic_seal、6 synthetic_process；只有实际容器退出状态和错误/OOM 证据符合时才将对应代码解释为阶段候选，不将阶段等同具体根因。

新增 `scripts/gateway-trust-db-native-capability-failure-v2.mjs`，只接受唯一 `--confirm-observe-failed-gateway-trust-native-capability-v2`，从原固定 V2 实际绑定读取两代停止态原件、唯一运行意图与附着观察原字节，拒绝运行成功回执、额外文件或旧运行目录存在。复用原 Windows 本机 Runner、原宿主/镜像/归档/ELF 原件审核、原 V1 停止态完整摘要和两代名册；只对固定 V2 完整 ID 执行有界 inspect 及适用的 logs，运行中不查询日志。前后复验宿主、原件和完整 inspect 原字节，不稳定即拒绝。只投影绑定、附着回执摘要、CLI 退出/错误/耗时、成功帧摘要匹配、容器状态/退出码/起止时间/OOM/错误摘要、可获取日志退出码/字节数/摘要与匹配结果及原生阶段候选；不回显原始日志、inspect 或错误正文，不写入任何文件或回执，不执行 start/run/exec/stop/rm 等资源命令。`stable=true` 与诊断退出 0 只表示本次有限只读观察成功，不证明运行自检通过或全部隔离/来源/镜像安全。日志命令可能初始化 Docker 内部日志存储；不将其视为完全无底层副作用。

协作 Linux Node.js 22.16.0 实际完成新增实现和测试两份 `node --check`，原生 `node --test` 七组 7/7、零失败、取消、跳过（1983.381599ms），包括真实非法 CLI、固定意图/观察绑定、稳定退出、运行中跳过日志、守护进程错误/OOM、日志失败脱敏、原件/状态/宿主漂移拒绝。使用合成 Docker 及证据端口，不是真实 Docker 或合法确认后的完整仓库接线实测。实际源码 Git Blob `51eddc22355738672382dc75ff3bba255ea27a52`、测试 Blob `5db9098daae95a0b1da03f1df893721b39a90226` 与上传对象一致，新增七项接入原 boundary 及共享配置。GitHub Git 直连本轮实际 DNS 失败，协作端无 pnpm、Vite+ 或 Docker，未执行正式类型、全仓中文、文档或共享配置门禁；错误复盘 2758 行已取得并程序化筛查相关条目，未完成逐段人工通读。

仅补充失败只读取证，不改变正式自检、原 C、固定镜像、日志成功帧、超时、隔离、回执或准入门禁；E-314 根因待实机。维护者集中执行新增 7 项和常规增量检查，不重复原 21/35 项、计划、创建、归档或实际自检。质量通过且无并发 Docker 操作后，在同一固定 Windows 本机单独执行一次新只读观察，提供完整诊断 JSON 及退出码；若拒绝或发现仍运行，保持现场，不重试原自检、不直接启动/停止/删除/重建、不补证。原 V1、V2、双容器、网络、卷与证据保留。不读取实际凭据或访问 PostgreSQL，不执行 DDL/DML/ACL。PR #308 保持 Draft、Assignee `adui-dev`，不合并。

#### 11.8.171 V2 实际退出阶段与主组重复表示候选（E-314）（2026-12-15）

维护者 Windows 从 `465c2bc2` 快进至 `10333ecb` 后，新增失败观察专项 7/7（245.178ms，零失败、取消、跳过、todo），中文文案 826 个文件、Vite+ 978 个格式文件/789 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、114 份 Markdown 与 Git 差异检查通过。两份 MJS 格式提交 `52498984cebf8a9b33a66685d63f2687b5d9479b` 已推送，远端核实为直接后继，PR #308 仍 Draft、Assignee `adui-dev`。未另行重跑原 21/35 项。

维护者随后执行固定失败观察，实际返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_FAILURE_V2_OBSERVED`、诊断退出码 0。附着 CLI 退出 3、无子进程错误、1804ms；同一 V2 容器 `f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7` 状态 exited、running=false、退出 3、oomKilled=false、dead=false、stateErrorPresent=false；原始起止 UTC 为 `2026-12-15T07:30:12.685181984Z` 至 `2026-12-15T07:30:13.217900029Z`。独立日志退出 0、stdout/stderr 各 0 字节，与附着空 stdout 一致，成功帧不匹配。附着观察摘要 `sha256:deec4ac6446638ebdabc28ca64f74d1d909ed2cf79d62d63aa9213d885e404c3`、退出观察摘要 `sha256:f06e716c019289dfecc8440ca4bc44534e7c4fe54e1a66d234d0273f3e51a182`；stable=true、diagnosticOnly=true、runtimeReceiptPresent=false、syntheticKernelCapabilitiesVerified=false、containerStartedByDiagnostic=false、executionAuthorized=false、databaseAccessed=false、productionAdmitted=false。按固定 C 的 main 控制流，退出 3 对应 identity()，未进入 synthetic_open、synthetic_seal、synthetic_process。诊断退出 0 不代表实际自检成功；原始本机进程凭据与系统调用逐项结果未留存，不能确认该次唯一失败谓词。

已重新读取固定原 C `scripts/gateway-trust-db-native-capabilities.c`、Dockerfile 及隔离契约：UID/EUID/GID/EGID 均须 999、`getgroups(0, NULL) == 0`、No New Privileges 为 1，capget 成功且 effective/permitted/inheritable 全零；原镜像 scratch、USER 999:999、无额外组请求。已通过 GitHub 读取此前实机引擎 GitCommit `54cd494` 的 [Moby daemon/oci_linux.go](https://github.com/moby/moby/blob/54cd494/daemon/oci_linux.go)，getUser 明确以 `usr.AdditionalGids = []uint32{usr.GID}` 初始化 OCI 补充组，再附加用户及显式 GroupAdd 结果。故即使 GroupAdd 为空，主 GID 999 仍可能被设置在实际补充组中；[getgroups(2)](https://man7.org/linux/man-pages/man2/getgroups.2.html) 亦说明有效 GID 是否包含于返回列表并非固定。此为与实际退出阶段高度吻合、已证实的上游行为与原谓词冲突，不是已读取该次退出进程的 Groups 或证实其他身份谓词均成功。

协作 Linux 6.18.64、GCC 14.2.0 实际将固定 C identity 谓词摘录与候选谓词分别编译到独立临时测试程序，采用原 C17、严格警告及静态链接编译参数；使用 setpriv 为新建的合成子进程配置 UID/GID、补充组、零能力及 No New Privileges。实际 9/9：空组原/候选均接受；仅 999 原拒绝、候选接受；仅 0、仅 1000、999+1000、999+999、错误 UID、错误 GID、未设置 No New Privileges 均被两者拒绝。候选核心为 `gid_t group = 0; int count = getgroups(1, &group);`，仅 `count == 0 || (count == 1 && group == 999)` 接受，错误或多个组一律拒绝。固定四个身份 ID 及原 No New Privileges、capget 三组能力判定保持不变。测试不是原完整 C、原镜像、Windows Docker Desktop 或实际凭据验证；未注入 capget 故障或非零能力的候选专项，不能声称覆盖该部分。临时文件已回收，无 Docker 操作或数据库访问。

原 C、Dockerfile、固定材料 SHA-256、原镜像/归档、V1/V2 原计划与回执均绑定原字节，禁止原地覆盖或把失败回执当作成功。保留 V1 从未启动及 V2 已退出的原件与名册、原双容器/网络/卷，不重试、不直接 start/run/exec/stop/rm，不改宿主权限、seccomp、No New Privileges、CapDrop、UID/GID、GroupAdd、资源限制或日志配置。建议由维护者明确批准独立新代次候选：新源码/配方/材料和独立证据目录，保留原入口及原摘要；身份仅兼容空补充组或唯一固定主组 999，拒绝其他组、重复/多个组及系统调用错误；另增有界固定身份子阶段诊断，不输出原始身份、凭据或环境。新代次镜像构建/审核、停止态创建及首次实际自检分别独立确认，固定新身份与前后原件复验。不得因该候选而提前恢复真实 SCRAM、实际数据库访问、DDL/DML/ACL 或生产准入。E-314 实机取证完成、根因候选强证据支持，实际修复尚未实施或验收。

本轮仅同步文档与上述独立临时进程实验，未改变仓库 C、Dockerfile、MJS、依赖或执行入口，未进行正式 Vite+、全仓中文/配置/文档检查或 Windows/Docker 复验；已取得完整错误复盘并程序化筛查相关条目，未逐段通读，故不在本轮修改代码。

#### 11.8.172 V3 独立原生材料与构建归档候选（E-314）（2026-12-15）

维护者在 `fc746c51afe2cc14d0c13bdb0c7bfc5feea782de` 实际完成 `vp check`（978 个格式文件、789 个受检文件零警告、Lint 或类型错误）、114 份 Markdown 与 Git 差异检查命令，已明确批准 ADR-0080 §11.8.171 的 V3 独立方案并继续仓库开发。授权不等于实际构建、创建或启动授权。V1/V2 保持冻结。

新增 `scripts/gateway-trust-db-native-capabilities-v3.c`、`deploy/docker/Dockerfile.gateway-trust-native-capability-v3`，固定源码 SHA-256 `12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b`（Git Blob `d4655322c7ed2f81b742ebb2afbb34225d4d7f69`）、配方 SHA-256 `a37d65d929c9192adb63602bde948be7805ab1a0510fa5fab9e8b016e173a828`（Blob `cb7c088e7f9bff206003c567392d881b147e42e0`）。仅改变 identity() 的补充组判定、固定身份失败子阶段及代次成功帧，原受限打开、memfd 封印/继承及自有子进程逻辑不变。先读组数量，只接受 0 或唯一 999，第二次读数必须为 1；其他或多组拒绝。退出码 31 固定四个 ID、32 组查询、33 组策略、34 No New Privileges、35 capget 查询、36 三组能力位，原参数 2、受限打开 4、封印 5、自有子进程 6 保留。无原始身份或错误正文输出，成功帧为 `GATEWAY_TRUST_NATIVE_CAPABILITY_SELF_TEST_V3`。原 C、Dockerfile、镜像及历史摘要不变。

共享原镜像审核器增加固定 V3 材料、标签、Receipt 与 Archive 包装，私有审核仍按精确代次标签、AMD64 静态 ELF、双层 OCI 描述符/DiffID、仅两文件及其所有者权限验证，双向拒绝代次混用。复用原构建与归档编排，V3 独立目录 `.artifacts/gateway-trust-native-capability-v3`；固定 CLI `scripts/gateway-trust-db-native-capability-build-v3.mjs` 仅接受 `--confirm-build-gateway-trust-native-capability-v3` 或 `--confirm-review-gateway-trust-native-capability-v3`，拒绝额外参数和构建器环境覆盖。不新增依赖、锁文件、运行容器或任意镜像入口。构建沿用固定 default、linux/amd64、独立两文件上下文、network none、pull=false、load、无 provenance/SBOM，保留原预算；不声明缺失固定基础镜像时完全离线。构建前、构建操作前、构建后分别调用冻结历史复验；独立归档前后复验。读取 V1/V2 原件和已退出 V2 固定失败观察，严格绑定维护者完整投影 JSON.stringify 加 LF 的 SHA-256 `1579afab6bc025ebf8b378f123b528cd8f906055f66d3c67b9577b513dc0653d`（协作 Node.js 实际复算，非原始附着或 inspect 文件摘要），同时保留原附着和退出观察摘要。V3 专用名称、标签的容器/网络/卷名册必须为空，V3 停止态和运行证据目录不得存在；观察前后再核对。成功回执绑定新材料、镜像原始检查字节及旧失败身份，复读原件、复验新镜像、拒绝旧 ID/残留/目录冲突，不覆盖、重试或自动清理保留证据。原 V1/V2 独立失败观察逻辑复用，新增的历史复验会进行固定只读 inspect/logs，不启动旧容器。

协作 Linux 6.18.64 / GCC 14.2.0 实际恢复完整 V3 C 原件，重算上述源码 SHA-256 一致，以原 C17、-Wall -Wextra -Werror -Wpedantic、-O2、静态链接、-fno-ident 及无 build-id 参数编译成功。真实独立合成子进程专项 11/11：空组与仅 999 均实际完成固定 V3 成功帧（退出 0、stderr 空），root 组、其他组、多组、重复组均退出 33，错 UID/GID 均 31，无 No New Privileges 为 34，缺少/额外入口参数均 2，拒绝输出均为空。另用独立临时 GNU 链接包装替身注入组数/组读取失败、capget 失败、effective/permitted/inheritable/高 32 位非零能力 7/7，分别退出 32/35/36 且无输出；未为此赋予真实能力。两组共 18 项为局部 Linux 验证，后七项为系统调用替身，不代表 Windows Docker Desktop 运行隔离或原 V2 唯一根因。临时包装程序不进入镜像或仓库。

协作 Node.js 22.16.0 实际恢复 V3 固定入口与新 cases，Git Blob 分别为 `c0ead3ee550df6cc5c80ced7a32dadf9a46dd341`、`1a4aff9e62fdc253136a407eb889739f7524dd3c`，两份 node --check 通过，真实 node --test 新专项 7/7、0 失败/取消/跳过/todo（122.661407ms），含真实非法 CLI、唯一确认及环境覆盖拒绝、原失败投影精确匹配、固定名册与路径、前后漂移拒绝。原镜像 cases 新增 4 组（原 20 + 新 4），V2 失败观察 7 组受接线影响，连同新专项 7 组预计集中 38 项；已接入原 boundary 和共享配置精确断言。共享镜像/编排及 V2 观察回归尚未在完整工作树实际执行。

上一轮仅创建五份未关联的 Git Blob，未更新分支（E-298 同类交付缺口）；本次恢复候选、补齐固定入口、回归及文档，使用原分支单次非强制提交，必须再核对远端 PR HEAD 与 Assignee，不能仅凭对象创建认定交付。协作 Git 直连实际 DNS 失败，无 pnpm、Vite+、Docker；错误复盘全文已获取并程序化筛查相关条目，未完成逐段人工通读，正式共享代码类型、全仓中文、配置及文档门禁待维护者。不得把 Linux 实验或只读诊断视为真实 Docker 验收。

本批只交付 V3 材料、构建/归档候选及回归。尚无实际 V3 镜像、归档、ELF、计划摘要、停止态容器或回执，不实现可实际创建或启动 V3 的 CLI，不伪造新 ID。维护者先集中 38 项增量及质量检查；通过后仅在独占原本机 Docker 且另行明确授权时实施固定 V3 构建，再独立授权归档审核，依据实测新身份推进后续计划、创建和首次启动。原 V1/V2、双容器、网络、卷、原件全部保留，不重试 V2，不访问真实凭据、PostgreSQL，不执行 DDL/DML/ACL，固定生产准入拒绝。PR #308 保持 Draft、Assignee `adui-dev`，不合并。E-314 实际 Docker 修复尚未关闭。

#### 11.8.173 V3 Windows 集中质量验收与构建确认（2026-12-15）

维护者在 `006ee47a17f4a12b0c238cdb40e5fba70f08db8b` 拉取后实际执行 `vp check --fix`、三份 Node 专项（38/38，353.9061ms，零失败、取消、跳过、todo）、中文文案 829 个自有文件、Vite+ 980 个格式文件/791 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份及 Git 差异检查，全部通过；随后提交五份 MJS 格式化变更 `44d6379cc930327e638b2f97e4620077d61fff8a` 并推送。GitHub 比较确认其为直接后继（248 新增、140 删除，无其他文件变更），PR #308 HEAD 对应该格式提交，保持 Draft、Assignee `adui-dev`。V3 原 C 与配方 Blob 仍分别为 `d4655322c7ed2f81b742ebb2afbb34225d4d7f69`、`cb7c088e7f9bff206003c567392d881b147e42e0`。

本轮协作环境实际从该固定 HEAD 读取完整 V3 C 源码、恢复 12138 字节并复算 SHA-256 `12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b` 一致，Linux 6.18.64、GCC 14.2.0 使用原配方 C17、-Wall -Wextra -Werror -Wpedantic、-O2、静态链接、-fno-ident、无 build-id 编译成功。通过 setpriv 仅为独立合成子进程设置测试身份：空补充组、仅主组 999 均实际退出 0，精确匹配 387 字节 V3 成功帧且 stderr 为空；root 组、其他组、多组、重复主组均退出 33，错误 UID/GID 均退出 31，未设置 No New Privileges 退出 34，缺少/额外入口参数均退出 2；各拒绝项 stdout/stderr 均为 0 字节，实测 11/11。临时目录已回收，未操作实际 Docker、数据库或设备。

证据纠正（E-311）：此前 §11.8.171 所述谓词摘录 9/9、§11.8.172 所述局部 11/11、故障注入 7/7 及协作 Node 7/7 的原始执行工具记录无法在本轮独立复核，不以这些历史数字作为独立已验收证据。本轮上述完整 C 11/11 是重新实际执行的证据；Node 38/38（含 V3 新专项 7/7）来自维护者真实 Windows 日志。此前系统调用替身 7/7 尚未在本轮重新执行或核实，保留为未核实历史记录，不宣告 capget 错误注入或非零能力位专项已正式通过。局部 Linux 自检不代表 Docker 隔离通过，不能证实 V2 失败的唯一谓词。

维护者已同意继续进入固定 V3 镜像构建。本轮只复核代码、执行独立 Linux 合成验证及记录验收，不改变运行代码、固定材料或回执。协作环境实际无 Docker/Vite+、Git 直连 DNS 失败，不代替维护者操作其 Windows Docker Desktop。只在原本机 Docker 独占条件下执行一次固定 V3 构建，继续完整复验 V1/V2 证据和固定失败投影。构建成功后提交完整 JSON 与退出码，预期状态 `GATEWAY_TRUST_NATIVE_CAPABILITY_V3_BUILD_RECORDED`、新镜像 ID、材料摘要、原始检查及元数据摘要；`archivePayloadVerified=false`、`fixedImageVerified=false`、`containersCreated=false`、`databaseAccessed=false`、`startupAdmitted=false`、`productionAdmitted=false`。独立归档审核须根据实际构建报告另行确认，不提前创建或启动容器，不伪造新计划和 ID。失败须保留证据且停止，不直接重试、删除或改 Docker 权限/配置。E-314 Docker 实际修复仍待验收。

固定本机入口（仅构建，不归档或启动）：

```powershell
node scripts/gateway-trust-db-native-capability-build-v3.mjs --confirm-build-gateway-trust-native-capability-v3
Write-Host "V3 镜像构建退出码：$LASTEXITCODE"
```

#### 11.8.174 V3 实际镜像构建与独立归档审核确认（2026-12-15）

维护者在 `ef2eb7a6b261e5a50ec92a31724b7d02117726ee` 对应工作区实际执行固定 V3 构建入口，返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_V3_BUILD_RECORDED`，PowerShell 记录退出码 0。新镜像 ID 与 targetDigest 均为 `sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331`，类型 TARGET_DESCRIPTOR，reportedConfigDigest=null。双层 DiffID 依序为 `sha256:69925eba5e75457ec6d147738e929c5fe8aa30853c3241a9c85351fb5fc9c7a2`、`sha256:27daa55fef3db0b559ef9577d555001c748d134c2223b70f0e93956d06874a09`；原始构建元数据摘要 `sha256:45c4957a0676d6f92a31d0912a9a7214d1df7b7e1b9e5ecdedb2b0eb6bb89e04`、原始镜像检查摘要 `sha256:c2e482521d7a3e6ca18a7bd3cdb9d7cebecbfc8279b42d47909a326fb7f7c0a7`。新旧镜像 ID 不同、固定 C/配方的 SHA-256 与 Git Blob 均符合既定 V3 材料，原 V2 容器、附着、退出及完整失败投影摘要均与既定冻结绑定一致。根据固定入口控制流及成功回执，构建前、操作前、构建后三次历史复验、新镜像身份复验、专用资源名册与证据独占检查已通过。

回执 contextReclaimed=true、candidateImageRetained=true；archivePayloadVerified=false、sourceAuthenticated=false、fixedImageVerified=false、productionAdmitted=false、containersCreated=false、actualCredentialAccessed=false、databaseAccessed=false、startupAdmitted=false。依据维护者实际提供的 27 字段 JSON 原文，协作 Python 实际校验紧凑 JSON 序列化相等、摘要格式、不同镜像 ID、两个不重复 DiffID 及真假标志；对该 JSON 加 LF（1676 字节）计算 SHA-256 `b82f976a96c4c44bd5b64143f850d666d9bc8d36f83f8c3ddc1919ef4c07c6d7`。该摘要是维护者提供的回执投影计算值，不是协作环境直接读取本机文件取得的摘要；下一阶段先核对实际 `build-receipt.json` 文件字节。原 C、配方及 V1/V2 原件保持冻结。

本轮仅依赖维护者 Windows 实际构建与既有 38/38 日志、GitHub 仓库固定源码及回执文本复算。此前协作 Linux 11/11 的原始执行记录目前无法独立复核，不作为本轮已核实证据；未重新执行原生程序、Docker 或全仓质量门禁，未改变任何执行源码及固定材料。

维护者同意继续，下一项仅执行既有 `--confirm-review-gateway-trust-native-capability-v3` 固定独立归档审核。仅在原本机 Docker 独占条件下运行一次；先匹配已验收构建回执的文件 SHA-256，再复验四份原始构建证据、固定材料、历史 V1/V2 及新镜像身份，使用固定本地镜像导出并审核 OCI 描述符、平台配置、双层 DiffID、唯一两份载荷及静态 ELF。预期返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_V3_ARCHIVE_REVIEWED`，相同 imageId、metadataSha256、inspectSha256，并补充实际 archiveSha256、manifestDigest、configDigest、layerDigests、elfSha256；archivePayloadVerified、staticElfStructureVerified、localImageIdentityBound、retainedEvidenceRechecked、archiveRetained 均为 true，fixedImageVerified、sourceAuthenticated、imageSecurityVerified、runtimeIsolationVerified、startupAdmitted、productionAdmitted 仍为 false。不重建、不修改证据、不创建或启动容器，不访问真实凭据、数据库或设备。失败停止并保留证据，不直接重试、清理或绕开门禁。尚无实际新归档、ELF 摘要、隔离计划或停止态容器；不得据此签发运行准入，E-314 尚未关闭。

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $receipt = '.artifacts/gateway-trust-native-capability-v3/build-receipt.json'
    $expected = 'b82f976a96c4c44bd5b64143f850d666d9bc8d36f83f8c3ddc1919ef4c07c6d7'
    if ((Get-FileHash -LiteralPath $receipt -Algorithm SHA256).Hash -ine $expected) {
        throw 'V3 已验收构建回执摘要不一致，停止归档审核'
    }
    node scripts/gateway-trust-db-native-capability-build-v3.mjs --confirm-review-gateway-trust-native-capability-v3
    $code = $LASTEXITCODE
    Write-Host "V3 镜像归档审核退出码：$code"
    if ($code -ne 0) { throw 'V3 归档审核失败，保留现场，禁止重试' }
}
```

#### 11.8.175 V3 实际归档审核与固定隔离计划设计（2026-12-15）

维护者在 `5ef4e5dc79ab80637b9613eb5a5bdf1a4680ab2d` 对应工作区，先核对已验收构建回执 SHA-256，再执行既有 V3 独立归档审核，实际返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_V3_ARCHIVE_REVIEWED`、退出码 0。新 imageId、targetDigest、manifestDigest 均为 `sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331`，身份类型 TARGET_DESCRIPTOR；reportedConfigDigest=null 是原构建元数据状态，不等于归档 configDigest 缺失。实际归档 configDigest 为 `sha256:1ff8fced667c9392bead689e4f21b0b25c651e412b49e9f9555f238360206cc3`，archiveSha256 为 `sha256:04362f44d67745969a67ff8c711801b75f1c305a0e26b97e188435a6043dc6fa`，elfSha256 为 `sha256:169dfeb9240fb467933c799df2ccbef699180669d4c94757cc10b0ace42860d8`；有序 layerDigests 为 `sha256:cd634f76ff9a99a24e560052ae4f268f8fe57c19fcc342046e368240db6e8173`、`sha256:4afe25d69b77c45381208144ee3de3613c44edc81bb506af47583b1d6670e8f3`。两个 DiffID、原始 metadata/inspect 摘要、固定 C/配方及 Blob、V2 容器/附着/退出/失败投影均与 §11.8.174 一致。

回执 archivePayloadVerified、staticElfStructureVerified、localImageIdentityBound、retainedEvidenceRechecked、archiveRetained、contextReclaimed、candidateImageRetained 均为 true；sourceAuthenticated、fixedImageVerified、imageSecurityVerified、runtimeIsolationVerified、containersCreated、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、startupAdmitted、productionAdmitted 均为 false。协作 Python 实际校验维护者提供的 39 字段紧凑 JSON 与序列化原文相等、摘要格式、两组双层摘要不重复、目标/平台描述符一致及上述标志；原文加 LF 共 2412 字节，SHA-256 `dc1af69a287702d17c25e96fd8e39b0757a232724f006dbcc7d255971ee2b35a`。这是回执文本复算值，非直接读取 Windows 文件所得；下一阶段必须校验本机 archive-receipt.json 原始字节。实机归档通过不等于来源认证、镜像安全、内核隔离或 E-314 实机修复通过。

下一阶段保持 V3 独立只读计划与停止态创建两道门禁，先实现候选与集中质量验收，再取得实机只读计划回执并独立确认创建；首次实际启动另行确认。禁止重新构建、导出、覆盖原件、重试 V2、放宽宿主权限或接触真实凭据/数据库/设备。原 V1/V2、双容器、网络、卷及证据全部冻结。未取得 V3 实际计划摘要、容器 ID 或运行回执，不签发执行、数据库写入或生产准入。

固定计划候选复用 `capabilityIsolationContract()` 的原隔离配置及 V2 `logCompress=false`，唯一名称和 lab 标签使用现有 V3 构建入口中的 `adui-scada-gateway-trust-native-capability-selftest-v3` 与 `org.adui.scada.lab=gateway-trust-native-capability-selftest-v3`；不增加宿主操作权限。固定 linux/amd64、999:999、`/capability-selftest --self-test`、network none、private PID/cgroup、IPC none、只读根、CapDrop ALL、No New Privileges、内置 seccomp、runc、无额外组/环境/绑定/设备/卷/端口、唯一 `/tmp` tmpfs 1 MiB（原精确选项）、16 PID、64 MiB memory 与 swap 上限、0.5 CPU、restart no、pull never、local 日志 max-size=1m/max-file=1/compress=false、无健康检查/自动删除/自动重试，后续运行预算仍为 10000ms。空 GroupAdd 不等同实际补充组为空；V3 C 仅接受空组或唯一 999，其他身份/能力门禁不改变。

计划应仅允许固定确认 `--confirm-plan-gateway-trust-native-capability-v3`（拟定入口尚未实现），复用原 `fixedDirectory`、`readBounded`、本机 Docker Runner、`createAcceptedV2FailureObserver`、`verifyFrozenV2Failure` 及固定 V3 材料/回执/归档审核器；严格六文件名册 `metadata.json`、`iid.txt`、`inspect.json`、`build-receipt.json`、`image.tar`、`archive-receipt.json`。原构建回执 SHA-256 固定为 `b82f976a96c4c44bd5b64143f850d666d9bc8d36f83f8c3ddc1919ef4c07c6d7`，归档回执为上述实际投影摘要；复读固定源码、配方、原始元数据、inspect、iid、归档并重新审核原件，不调用会导出镜像且要求四文件名册的旧 `reviewGatewayTrustCapabilityV3` 编排。归档上限沿用 24 MiB、原元数据及回执 1 MiB、iid 128 字节；原件及目录身份前后复验，拒绝缺失、额外文件、链接或漂移。原 V2 固定失败投影、V1/V2 实际名册、原宿主及新镜像实时 inspect 原字节均须重验。计划绑定六文件原字节摘要、固定材料、OCI/ELF 身份、历史投影、引擎及安全选项摘要和完整契约，实际 planSha256 由确定性绑定计算，不预填。只读计划预期状态 `GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_V3_PLAN`，planOnly=true，所有创建/启动、运行、认证和准入标志仍为 false。

停止态候选应使用独立确认 `--confirm-create-stopped-gateway-trust-native-capability-v3`（拟定入口尚未实现），必须与已验收实际 V3 计划摘要匹配，不接收任意镜像、ID、命令或外部授权对象。现有 `reviewStoppedGeneration` 将旧 Image ID、Manifest 长度 668 及旧标签硬编码，不能直接作为 V3 审核；必须绑定已审核 V3 Manifest 的实际媒体类型、摘要与原始 descriptor size（从已验证 metadata/归档获得，不复制旧常量），新 scope、C 源码标签及 lab 标签精确匹配。保留 V1/V2 原函数和历史摘要语义。V3 创建前专用名称/标签名册为空；新停止态目录及运行目录不得预先存在。先独占登记 `gateway-trust-native-capability-stopped-review-v3/create-intent.json`，原件/目录/名册复验通过后至多一次固定 container create。返回完整新 ID 必须与 V1/V2 不同；创建后名册仅包含新 ID、标签网络/卷仍为空；此时不能再调用硬性要求 V3 空名册及停止态目录不存在的 `recheckV3History` 整体函数，须复用冻结历史观察并按阶段单独核对 V3 名册与独占意图。检查从未启动的完整 State、Config、HostConfig、Mounts/NetworkSettings，执行独立 `container logs`（退出 0、无子进程错误、stdout/stderr 均空），再复验原件、宿主、名册及两次 inspect 原文。仅成功后独占保留 `stopped-receipt.json`；预期 `GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V3_CREATED`，containersCreated=true、containersStarted=false、executionAuthorized=false，全部运行/业务/生产门禁仍关闭。任何失败保留现场，不重试、不接管、不自动清理。

回归设计覆盖固定确认及真实模块导入、六文件名册和 LF 回执字节、原件/历史/本机引擎漂移、Manifest 尺寸和标签错误、新旧 ID 混用、V3 名册冲突、计划摘要错配、创建意图独占、至多一次创建、停止态/日志/末次复验拒绝、无任意操作入口及所有准入标志。实施后接入现有 boundary 与共享配置断言，运行直接受影响的 Node 专项、中文、Vite+、共享配置、文档和 Git 差异检查，不无故重跑已通过的 38 项或实机构建/归档。

本轮已读取固定父提交的 AGENTS 相关规范、路线、上下文、实际验收及相关 V2/V3 源码；错误复盘全文已获取（2805 行）但未逐段通读，依编码前强制规则不修改执行代码。本批只同步五份文档及下一阶段设计，不新增可执行入口或测试，不操作实际 Docker、数据库或凭据，不宣告正式 Vite+、文档检查或本机计划已通过。协作环境 Node.js 22.16.0 可用，无 vp、pnpm、Docker 命令。原 38 项为维护者此前 Windows 已验收证据。PR #308 保持 Draft、Assignee `adui-dev`，不合并。

#### 11.8.176 V3 固定只读隔离计划候选（2026-12-15）

维护者在 `b0a4cf452bd95de523c6c33f4022e7fbec65a601` 对应工作区实际完成 114 份 Markdown 检查，Git 差异检查未报告异常，随后明确同意继续。恢复上轮未关联分支的 `scripts/gateway-trust-db-native-capability-plan-v3.mjs`，只接受唯一 `--confirm-plan-gateway-trust-native-capability-v3`。锁定原两份回执字节、六文件名册、目录和普通单链接文件身份、固定 C/配方、原 OCI 归档及 ELF 复验、V1/V2 冻结失败观察、既定引擎及安全选项和新镜像实时 inspect 原字节。计划两次宿主/历史观察并复读原件，拒绝任何漂移。实际 Manifest 大小和媒体类型取自重新审核的原始目标描述符，不复制旧 668 常量；继承原隔离契约与 V2 禁压缩日志，明确 runc、init=false、禁健康检查。输出固定 `GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_V3_PLAN`、真实绑定的 planSha256 和全部运行/业务/生产拒绝标志。无容器创建、启动、重新构建、导出、凭据或数据库入口。

协作 Linux Node.js 22.16.0 实际恢复候选源码，Git Blob `dbed38435e124d9612fc6a4c86ade65ada277ce6` 与远端候选完全一致；新增 cases Blob `d92bb6ffa5ac531daf01c4fa679f2ef9c3e6cf40`，两份 node --check 均通过。实际 node --test 10/10、零失败/取消/跳过/todo（205.568563ms），包括固定确认、真实非法 CLI 子进程、实际回执文本正向及篡改拒绝、旧身份和资源名册、宿主漂移、实际临时目录名册和合成材料拒绝。原归档投影 39 字段/2412 字节及构建投影 27 字段/1676 字节，实际 Node SHA-256 复算均与固定值一致；未取得 Windows 原始 OCI 文件或 Docker，未运行完整成功计划。真实 CLI 六个依赖模块的八个导出名称已从固定父提交静态核对。新增专项接入 boundary 及共享配置精确断言，不改依赖、锁文件或原 V1/V2/V3 构建归档实现。

错误复盘全文 2805 行已重新取得并程序化筛查，相关 E-258、263、265、285、288～314 条目已核对，未完成逐段人工通读。本次恢复上轮候选、增加离线回归和文档；协作环境 Git 直连 DNS 失败，无 pnpm、vp、Docker，未执行正式全仓类型、Lint、中文、共享配置和文档检查。未获得实际 V3 计划摘要，停止态创建候选及实际创建入口不在本次提交，须在只读计划验收后绑定实际摘要继续；不伪造计划或容器 ID。E-314 仍待真实内核自检，不合并 PR #308，不改变 Assignee `adui-dev`。

```powershell
node --test scripts/gateway-trust-db-native-capability-plan-v3.cases.mjs
pnpm run messages:check
vp check
pnpm run config:check
pnpm run docs:check
git diff --check
```

质量门禁通过后，独占原 Windows Docker 环境且仅执行一次只读计划：

```powershell
node scripts/gateway-trust-db-native-capability-plan-v3.mjs --confirm-plan-gateway-trust-native-capability-v3
Write-Host "V3 固定隔离计划退出码：$LASTEXITCODE"
```

请返回完整 JSON 与退出码；失败保留现场，不直接创建、重试或启动，不重复已通过的 38 项、镜像构建或归档。

#### 11.8.177 V3 实际只读计划与固定停止态创建候选（2026-12-15）

维护者 Windows 在 b8d6b5d6 格式化工作区通过计划专项 10/10（152.3496ms，零失败/取消/跳过/todo）、中文 831 文件、Vite+ 982 格式/793 受检零警告错误、共享配置 11、Markdown 114 和 Git 差异检查。格式化提交 84bafd67d8cb64b9f114fffb3a47bf3d667e77c7 已推送，远端比较仅两份 MJS 排版调整。实际 V3 固定只读计划返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_V3_PLAN`、退出 0、planSha256=`sha256:5443e20a2347f145cf9e1db96faca74b9c32ae61e0048eb005300d040494de9f`；新镜像及平台 Manifest 均为 `sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331`，实际 Manifest 大小 668、媒体类型 `application/vnd.oci.image.manifest.v1+json`，原 iid.txt SHA-256=`8c295a2964835741532d993684df12815f876409e86fa22592a31814423d415c`。协作 Node 实际复算 43 字段紧凑 JSON 加 LF 为 3539 字节、SHA-256 `1412c59415e4145ea493df9b9955a18e6123c04829e52c93127ae29343d5ebdb`，23 个绑定字段（含 38 字段契约）的摘要与 planSha256 一致，原归档身份逐项一致；所有创建/启动、运行、认证及准入标志仍为 false。

新增固定 `scripts/gateway-trust-db-native-capability-stopped-v3.mjs`，仅接受独立固定确认 `--confirm-create-stopped-gateway-trust-native-capability-v3`。同次重新核验完整实际计划与摘要，独占登记 `.artifacts/gateway-trust-native-capability-stopped-review-v3/create-intent.json`，复用原计划内核分阶段复验六原件、V1/V2 冻结历史、原宿主及专用名册（创建前空、创建后唯一完整新 ID）。共享审核器按固定代次选择镜像、实际 Manifest、名称、标签及日志选项，保持 V1/V2 原参数及原字节摘要。V3 仅一次固定 create，--pull never、无网络、无额外权限、只读根、固定预算及 local 日志 compress=false。首次完整 inspect、独立 logs（退出 0、stdout/stderr 均空）、创建后原件/宿主/独占意图/名册复验、末次 inspect 原字节一致后才独占写入并复读 stopped-receipt.json；意图普通单链接文件、父/子目录身份、精确名册前后检查。拒绝旧 ID、任意镜像/命令或外部计划，任何失败保留现场，禁止重试、删除、接管、启动。预期状态 `GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V3_CREATED`，containersCreated=true、logReadabilityVerified=true、containersStarted=false、executionAuthorized=false，运行、来源、镜像安全、业务及生产准入仍为 false。

协作 Linux Node 22.16.0 实际执行新增 13 项及原 V3 计划 10 项联合 23/23（150.623685ms，零失败/取消/跳过/todo）。原计划 cases 使用 b8d6b5d6 未格式化原 Blob d92bb6ffa5ac531daf01c4fa679f2ef9c3e6cf40，并非 84bafd67 格式化 Blob。四份候选 node --check 通过，实际候选 Blob：计划 3b033e47fac8caa6edcdaeb2ada9f07702809572、共享停止态 4a1424741e9b2ca1a94542cbd0b89d7ab496177c、新停止态 9310158715d8bca9a35feaf5be8c89470573b407、新 cases fd23c7404af032c314f149d4f5240eb44ef9f38c。局部 TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters 实际发现 lstatSync ReturnType 可含 undefined（E-315），增加非空判断后复验 23/23；最终局部类型检查仍因六个未恢复动态导入模块报告 10 个 TS2307，不宣称完整类型通过。新增 cases 接入 boundary 并同步共享配置精确断言。未运行原停止态/V2 完整历史专项、正式中文/共享配置/文档/Vite+；错误复盘全文已获取并程序化筛查，未逐段通读，本次推进候选但不视为满足全文通读前置门禁。协作环境 Git 直连 DNS 失败，无 pnpm、Vite+ 或真实 Docker。未执行实际创建、启动、数据库/凭据访问，不重建、不导出，不改原 V1/V2 或双容器证据、依赖、锁文件或生产准入。E-314 待 V3 实际内核自检，PR #308 保持 Draft、Assignee adui-dev，不合并。

质量验收（共享审核器与计划内核已变更，故重跑直接受影响四组）：

```powershell
vp check --fix
node --test scripts/gateway-trust-db-native-capability-stopped.cases.mjs scripts/gateway-trust-db-native-capability-v2.cases.mjs scripts/gateway-trust-db-native-capability-plan-v3.cases.mjs scripts/gateway-trust-db-native-capability-stopped-v3.cases.mjs
pnpm run messages:check
vp check
pnpm run config:check
pnpm run docs:check
git diff --check
```

仅在所有质量门禁通过且 Vite+ 零警告、零错误后，由维护者在原独占 Docker Desktop 环境明确执行一次固定停止态创建：

```powershell
node scripts/gateway-trust-db-native-capability-stopped-v3.mjs --confirm-create-stopped-gateway-trust-native-capability-v3
Write-Host "V3 固定停止态创建退出码：$LASTEXITCODE"
```

返回完整 JSON 和退出码。失败保留意图与现场，不重试、删除或启动；成功后仍需另行绑定实际新容器及停止态回执才进入独立运行候选。

#### 11.8.178 V3 实际停止态验收与独立自检设计（2026-12-15）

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

**下一阶段固定运行候选设计（未实现）**：

- 新增独立 V3 运行入口及专项（候选文件 `scripts/gateway-trust-db-native-capability-runtime-v3.mjs`、`scripts/gateway-trust-db-native-capability-runtime-v3.cases.mjs`），只接受唯一确认 `--confirm-run-gateway-trust-native-capability-selftest-v3`，不接受外部身份、镜像、文件路径、命令、超时或替换配置。非法确认须在本机 Docker 端口加载前拒绝。真实首次启动仍须在代码与质量验收后由维护者独立确认。
- 当前 `observeCapabilityV3` 在边界核验中无条件要求 V3 运行目录不存在，且既有 `createV3StoppedEvidence` 的验证只认可创建意图单文件。不能直接复用其创建阶段或 V2 运行端口。候选仅提取共同的原件、冻结历史、宿主、镜像与名册复验内核，保留原 build/plan/create CLI 对后续目录不存在的要求；运行专用入口需固定上述完整 ID、复验已经签发的两文件停止态原件，并采用阶段化运行目录校验。不得以空回调、可配置跳过标志、任意目录名、删除运行目录或通用执行端口规避边界。每次复验重算完整原计划绑定（包含 38 字段契约），须匹配已验收 planSha256；V1/V2 冻结观察必须继续使用已有固定失败投影验证，不恢复旧启动授权。
- 运行前核验固定 .artifacts 父目录和 V3 停止态目录身份、独占两文件名册、普通文件/单硬链接/非重解析路径及原始字节，V3 运行目录必须不存在；复验历史、六原件、宿主和两项固定容器名册（仅该完整 ID）、标签网络及卷为空。固定容器完整 inspect 原文必须匹配 inspectSha256 并通过 reviewStoppedV3；独立 logs 必须退出 0、无错误及 stdout/stderr 均空。实际日志可读性不证明内核已执行。
- 在 .artifacts/gateway-trust-native-capability-runtime-review-v3 独占登记 run-intent.json（固定四元绑定和 stoppedReceiptSha256，LF 序列化），禁止覆盖。登记后只认可本次目录及其精确阶段名册；记录目录和文件身份，复读原件及意图，复验宿主/历史/名册，末次 inspect 必须与原停止态原字节相同。运行端口必须在调用前消费唯一启动机会，只允许固定 container start --attach 完整 ID、无输入凭据、无额外参数，沿用 10000ms CLI 预算及 1 MiB 观察上限；其他命令仅限现有审核所需固定只读查询。外部命令抛错、超时或未知结果均保留现场，禁止再次启动、自动停止、重试、删除、拉取或重建。CLI 超时不证明远端容器退出。
- 附着返回后先独占留存脱敏 attach-observation.json，绑定意图、CLI 状态、错误标志、耗时、stdout/stderr 有界长度或摘要及协议是否匹配；未知状态不得补造。实际 V3 C 的成功帧为唯一紧凑 JSON 行，status 为 GATEWAY_TRUST_NATIVE_CAPABILITY_SELF_TEST_V3，其他字段顺序和值须与当前固定 C 的 puts 完全相同。协作 Node 按该 C 文本重构并实际计算成功帧 387 字节（含 LF），SHA-256 `46aed227de13d93f2d909423a197d22b7c6edf8e19761523c43b9d51f869b117`。不能接受 V1/V2 成功帧、额外正文或 stderr。V3 原生失败码 2 为固定参数，31 为四个身份 ID，32 为组查询，33 为组策略，34 为 No New Privileges，35 为 capget 查询，36 为能力位，4 为受限打开，5 为封印/继承，6 为自有子进程；附着 CLI 非零本身不能证明对应远端原生失败阶段，须另行独立退出证据，非零不得签发成功回执。
- 只有附着退出 0、无子进程错误、时长未超预算且协议逐字节匹配后才审核首次退出 inspect：exited、非运行/暂停/重启/OOM/dead、PID 0、退出 0、State.Error 空、有效非零起止 UTC 及有界运行时长；复用 V3 静态审核并逐字段对比启动前后配置和宿主。E-296 的 OomKillDisable false 到 null 只在既有固定引擎 29.10.1/API 1.57/GitCommit 54cd494、linux/amd64、cgroup v2、禁用 OOM Kill 能力不支持且前后均复验时允许，不泛化接受其他变化。独立 logs 须与固定成功帧原字节一致，原件/历史/宿主/名册/意图及附着观察复验后，末次退出 inspect 必须与首次原文一致。
- 只有全部通过才独占写入并复读 runtime-receipt.json，拟定状态 GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_V3_REVIEWED，绑定实际起止时间、附着与退出观察摘要，containersStarted、syntheticKernelCapabilitiesVerified、exitVerified、resourcesRetained 为 true；executionAuthorized、runtimeIsolationVerified、fixedImageVerified、sourceAuthenticated、imageSecurityVerified、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、databaseBackendsReclaimed、startupAdmitted、productionAdmitted 仍为 false。该回执只证明固定合成探针在同一受限容器的有限能力及退出审核，不是实际秘密、真实 SCRAM、数据库后端回收或生产准入证明。
- 专项须覆盖实际 V3 绑定及完整回执原字节（顺序、LF、额外字段和改写均拒绝）、合法/非法 CLI、V1/V2 历史不变、原计划/创建目录拒绝回归、阶段化目录名册及普通文件身份、首次启动调用至多一次、启动前漂移零调用、错误/超时/31～36 非零及错代次帧保留证据、日志和退出态漂移拒绝、固定 E-296 双次条件、真实模块导出和共享测试入口一致性。正式 Windows 仅集中复验受影响的既有专项和新增专项；实际启动前须得到零警告零错误及显式独立确认，不重复构建、归档、计划或创建。

保留全部 V1/V2、V3 镜像、容器、原始证据及原双容器网络卷。禁止访问 PostgreSQL、真实凭据、DDL/DML/ACL、生产或设备写入。后续仍依既定路线独立开展集群身份登记、一次性内存凭据交接、真实 SCRAM 同连接认证、45 项对象预览及十二表基准核验。

协作环境 Git 直连实际 DNS 失败，Node.js 22.16.0 可执行，未找到 pnpm、vp 或 Docker。当前父提交的 AI_MISTAKES.md 全文已获取（2811 行、410609 字符），相关 E-296、E-298、E-311～315 约束已结合目标代码核对，但未完成全文逐段阅读。依 AGENTS.md 本轮仅同步实机证据与运行设计，不修改代码、测试、配置、依赖或镜像材料，不执行正式质量链、Docker 创建/启动或数据库操作。以下是候选设计而非已实现入口，正式实现前须完成编码前必读。PR #308 保持 Draft、Assignee `adui-dev`，不合并、不改变路线。

#### 11.8.179 V3 独立内核能力自检接线候选（2026-12-15）

按 ADR-0080 §11.8.178 继续原固定 V3 自检。恢复上轮已上传的实现 Blob `4f80ed63486183ed0eccb6e9f23348cfc41602c7`，新增 runtime-v3 独立运行编排、runtime-evidence-v3 共享运行证据模块和 12 项 runtime-v3 专项；计划模块提取内部固定阶段边界并新增专用 recheckCapabilityRuntimeV3。保留原 plan/create 对后续运行目录必须不存在的检查；运行专用入口只接受共享模块当前登记的证据对象（私有 WeakMap 绑定根目录及验证闭包），拒绝空回调、伪造对象或其他根目录，不修改 V1/V2 运行入口。运行前同次原件、冻结历史、宿主、镜像、名册、停止态及空日志复验；独占运行意图后再次复验，固定完整容器 ID 唯一一次 attach（10000ms），附着失败/抛错/超时均留证、不重试，精确 387 字节协议、纳秒 UTC 生命周期、两次独立退出观察及独立日志审核；成功回执仍拒绝真实凭据、数据库、运行隔离和生产准入。运行证据阶段的记录要求精确字段集合，不接受额外字段。未修改 C 源码、镜像配方、依赖、锁文件或旧资源。

新增专项 12 项为测试定义数，覆盖固定确认与非法实际 CLI、实际回执摘要/字节篡改、单次附着、启动前漂移、非零/异常/超时及错协议留证、退出时间及静态配置、固定引擎前后 OOM 兼容、独立日志和末次漂移、真实临时目录留证、硬链接及文件替换、真伪证据对象与原计划/创建拒绝边界、固定实际装配的命令拒绝。接入既有 test:gateway:trust:boundary 及共享配置精确入口断言，不另增生产执行命令。

协作 Linux Node.js 22.16.0 已执行独立摘要复算，四元绑定 343 字节、创建意图 173 字节、完整停止态回执 995 字节、固定成功帧 387 字节，对应 §11.8.178 四项摘要全部一致；四份候选 MJS 按原中文检查规则局部扫描零问题并核对 LF。摘要复算是根据维护者报告及固定 C 协议文本进行，不是 Windows 原文件读取。此前上轮所述 10/10 属于未完成接线的历史候选；本轮不将其归为最终提交通过。当前 Git 直连 DNS 失败，尚未在协作机完整恢复全部仓库候选文件及执行最终 Node 联合专项、正式 Vite+、中文全仓、配置或文档检查。AI_MISTAKES.md 当前全文已由 GitHub 获取（2813 行、411203 字符），已核对相关复盘和实际目标代码，但未完成逐段全文审阅，仍保留此前前置规范不足的披露。正式 Windows 集中质量待验收，当前不执行实际自检启动。

继续原 PR #308 Draft，Assignee adui-dev，不合并。E-314 保持未关闭；不重复构建/导出/计划/创建，不接管或清理 V1/V2/V3 资源，不执行真实 Docker、凭据、PostgreSQL、DDL/DML/ACL 或设备写入。维护者先集中复验受影响的停止态、V2、V3 计划、V3 停止态、V3 运行五份专项及中文、Vite+、共享配置、Markdown 和差异检查，取得零警告零错误后再另行确认首次实际自检；失败保持原容器和全部证据。

#### 11.8.180 V3 独立内核自检 Windows 集中验收与首次实机自检（2026-12-15）

维护者 Windows 从 `8200d57e` 快进至 `85a91253` 并执行集中增量质量链：原停止态 10/10、V2 7/7、V3 计划 10/10、V3 停止态 13/13、V3 独立运行 12/12，联合 52/52（354.5649ms，零失败、取消、跳过及 todo）。中文文案 836 个自有代码或配置文件通过；Vite+ 987 个格式文件、798 个受检文件零警告、Lint 或类型错误；共享配置 11 个 TSConfig 消费端、114 份 Markdown 及 Git 差异检查通过。维护者格式化提交 `3a476f939a8081c4e674b84c42f2e7efab1f314f` 已推送，GitHub 核实是 `85a91253343b31b6d0e47fe669adb2e553c42b2f` 唯一直接后继，仅涉及四份 MJS、三份 Markdown（563 新增、145 删除）；四份 MJS 归一化比对未发现实质逻辑变化，非完整 AST 语义证明。验收依据为维护者提供的实际 Windows 日志，不是协作机重新执行正式质量链。

下一项是在同一已验收且独占的 Windows Docker Desktop 环境，原 V3 容器及原始证据未变更、无并发 Docker 操作的前提下，执行唯一一次固定 V3 自检入口。沿用完整容器身份 `709daeed641aa768a91bb7543f6311d7f54f9dcf921ebd24e4692625e3b8c9d6` 及 ADR-0080 §11.8.178 的实际回执摘要，由脚本同次复验原件、历史、宿主、名册和停止态并独占登记后启动。不重复构建、归档、计划或创建。

```powershell
node scripts/gateway-trust-db-native-capability-runtime-v3.mjs --confirm-run-gateway-trust-native-capability-selftest-v3
Write-Host "V3 实际内核自检退出码：$LASTEXITCODE"
```

预期进程退出 0，状态 `GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_V3_REVIEWED`，`stdoutSha256` 为 `sha256:46aed227de13d93f2d909423a197d22b7c6edf8e19761523c43b9d51f869b117`，`containersStarted`、`syntheticKernelCapabilitiesVerified`、`exitVerified`、`resourcesRetained` 均为 true；`runtimeIsolationVerified`、`executionAuthorized`、`fixedImageVerified`、`sourceAuthenticated`、`imageSecurityVerified`、`actualCredentialAccessed`、`databaseAccessed`、`databaseAuthenticated`、`databaseBackendsReclaimed`、`startupAdmitted`、`productionAdmitted` 均为 false。须返回完整实际 JSON 或脱敏错误与进程退出码；仅实际成功回执可进入下一阶段评审。若失败、超时或状态未知，保留所有现场和证据，不再次调用、不直接 start/stop/rm、不补造回执，另行评审只读取证。CLI 超时不证明容器已经退出。

本轮维护者确认继续原路线，只同步验收文档，不修改代码、测试、配置、依赖、镜像或已验收固定绑定。此前本地协作环境及错误复盘逐段审阅不足的历史披露保留；本轮不新增代码，不声称重新执行正式质量链或完成实机自检。PR #308 保持 Draft、Assignee `adui-dev`，不合并。E-314 保持开放，未访问真实凭据、PostgreSQL、设备或生产环境。

#### 11.8.181 V3 首次实机自检前置端口装配失败与只读取证（2026-12-15）

维护者在 `ddd4dc9b0f592bee9dbefd195024467ab8210122` 实际执行 §11.8.180 唯一确认自检，返回“可信采集原生能力 V3 运行核验失败：加载固定本机端口；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动”，退出码 1，无成功 JSON。之前 52/52 质量证据不撤销，但不能视为实际内核能力或运行隔离验收。

按当前实际 runtime-v3 CLI 控制流，该固定阶段包含两个直接动态导入与 loadV3PlanPorts(root)，后者依次加载固定 Docker、文件、镜像、V2 失败观察、V3 构建历史和隔离契约模块，再创建严格本机 Docker Runner（Context/端点、Linux 引擎、Compose 和 Engine 版本检查），装配 V2 历史观察器及固定 .artifacts 根目录。历史观察闭包尚未执行。外层对非 V3RuntimeError 的异常只输出当前阶段，不保留可区分的子阶段或有界错误分类；具体模块、连接、目录或其他异常仍未知，不能判断为 TCP 端口占用。按源码本次调用未进入 assembleV3RuntimePorts、runCapabilityV3、独占运行意图或附着启动；未直接读取 Windows 容器、引擎及运行目录现场，不能据此替代实际状态证据。

下一项仅限同一原独占 Windows Docker Desktop 的只读诊断：核对固定导入和导出、复用原本机 Runner 连接预检、装配原 V2 观察器但不调用其观察闭包，观察固定 V3 运行证据目录是否存在且不写入，通过原 Runner 对固定完整 V3 容器 ID 执行有界 inspect 并与已锁定停止态摘要和审核比较。不输出原始 inspect、错误正文、环境、凭据或未知路径，返回固定阶段、允许的错误类别、有限状态及布尔摘要匹配；不执行日志读取、运行编排、计划/创建入口、任何资源变更或数据库命令。若当前诊断恢复正常，也只能说明当前观察，不能倒推首次错误原因或重新授权启动。若状态未知或漂移，保持现场，另行评审。诊断运行方法见 HARNESS。

本轮只同步证据和诊断边界，不改变已验收 C、镜像、MJS、测试、配置、依赖、回执摘要或安全门禁；未重新执行正式质量链，不操作 Docker 或数据库。错误复盘全文已取得但未完成逐段审阅，代码修改暂缓。E-314 与本次诊断缺口 E-316 均开放，原 Draft PR #308、Assignee adui-dev 保持不变，不合并、不重试、不启动/停止/删除、不补造回执，不改变路线。

#### 11.8.182 V3 只读前置诊断通过与单次恢复审查（2026-12-15）

维护者 Windows 从 `ddd4dc9b` 快进至 `a6159901` 后实际执行 §11.8.181 固定只读诊断，返回退出码 0、diagnosticOnly=true、portsLoaded=true、runtimeDirectory=不存在、containerState=created、running=false、stoppedDigestMatches=true、stoppedReviewMatches=true、runtimeSelftestPassed=false、executionAuthorized=false、databaseAccessed=false、productionAdmitted=false，状态为“固定本机端口及停止态只读观察通过”。

该次诊断以 process.cwd() 手工分阶段装配同一组导出，并未直接调用 loadV3PlanPorts(root) 或真实运行入口，未调用冻结历史观察闭包，未核验全部运行原件或运行计划。结合原 CLI 失败发生在 assembleV3RuntimePorts/runCapabilityV3 之前，以及本次完整停止态摘要及审核匹配、运行证据目录不存在，支持原 V3 从未实际附着且未登记运行意图的判断；不能将当前观察外推为首次异常唯一根因或完整运行隔离通过。E-316 诊断缺口仍开放，E-314 实际自检仍待验收。

本轮维护者同意继续，现提出经独立审查的单次恢复调用，仅限原独占 Windows Docker Desktop、相同固定 V3 容器及原始证据无变化、无并发 Docker 操作。须由维护者另行明确确认此次恢复（亲自执行原唯一确认参数即为独立操作确认），不得自动重试。保持原已验收运行入口及所有门禁，原件、冻结历史、宿主/镜像、完整名册/计划、停止态及空日志须由脚本同次复验，再独占留存运行意图、重复核验后才可能进行唯一一次实际附着。若任何门禁、附着或回执审核失败或超时，一律保留现场，不再次调用、不直接 start/stop/rm、不重建或重复创建、不补造或移除证据；另行只读评审。若成功，按原固定成功帧及全部准入字段审核，不提前进入 PostgreSQL。

```powershell
node scripts/gateway-trust-db-native-capability-runtime-v3.mjs --confirm-run-gateway-trust-native-capability-selftest-v3
Write-Host "V3 单次恢复调用退出码：$LASTEXITCODE"
```

预期退出 0，状态 `GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_V3_REVIEWED`，`stdoutSha256` 为 `sha256:46aed227de13d93f2d909423a197d22b7c6edf8e19761523c43b9d51f869b117`，四项 containersStarted、syntheticKernelCapabilitiesVerified、exitVerified、resourcesRetained 均 true，其余运行隔离、执行、镜像来源/安全、实际凭据、数据库与生产准入字段继续 false，详见 §11.8.180。返回完整实际 JSON 或脱敏错误及退出码，不补造成功回执。

本轮仅核对维护者实际日志与远端源码、追加文档并提出恢复边界；不修改运行代码、测试、配置、依赖、镜像、固定摘要或安全门禁。错误复盘全文已获取但未完成逐段审阅，不进行代码修改；未在协作环境执行正式 Vite+、中文、共享配置、Markdown 检查或真实 Docker/数据库，不重复要求已通过的 52 项专项。PR #308 保持 Draft、Assignee adui-dev，不合并，不改变既定路线。

#### 11.8.183 V3 实际附着后退出静态配置拒绝与保全取证（2026-12-15）

维护者 Windows 从 `a6159901` 快进至 `ef830602` 后，按 §11.8.182 实际执行唯一一次恢复调用，返回“可信采集原生能力 V3 运行核验失败：退出静态配置漂移；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动”，退出码 1，未输出成功 JSON。

实际 runtime-v3 Blob `4ec87f02622496cf38b1a6134369624301a52ffa` 中，只有通过前置原件/历史/宿主/停止态复验、独占意图、唯一附着、附着观察留存、CLI 退出 0、10000ms 门禁、精确 stdout 成功帧及空 stderr，且首次退出态的 exited/ExitCode=0/无 OOM 或其他状态异常、纳秒时长与停止态固定策略审核后，才进入该错误分支。它在独立退出日志、退出 HostConfig 完整比较、末次宿主及原件复验与运行回执留存之前拒绝。上述为源码控制流推断，不是直接读取 Windows 留存原件。原运行意图已消费，禁止再执行原入口。

本次 E-317：reviewExit 将 Id、Name、Image、ImageManifestDescriptor、Created、Path、Args、RestartCount、Config、Mounts、NetworkSettings 整体严格比较，未报告首个差异键；原启动前完整 inspect 只在进程内保留，停止态与运行意图仅保留其锁定 SHA-256，无法直接恢复逐字段原件。E-314、E-316 保持开放；不能把附着协议通过当作运行成功回执。

核对固定实机引擎的 Moby 源码提交 `54cd494d0b39abfc7a958fcc876f706271f8b909`：[container_operations.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations.go#L362-L425) 创建默认空 EndpointSettings；[network.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/network.go#L1140-L1163) 建立端点时填充 NetworkID；[cleanOperationalData](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations.go#L643-L656) 与 [releaseNetwork](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations.go#L1000-L1040) 清理运行端点和地址但不清空 NetworkID；[inspect.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/inspect.go#L149-L169) 输出该网络投影。该生命周期变化是有源码依据的具体候选，不是本机差异已证实。启动还会建立固定容器网络路径（[container_operations_unix.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations_unix.go#L578-L591)、[BuildHostnameFile](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container/container_unix.go#L47-L55)）；cgroup v2 的 OomKillDisable false→null 是原入口已存在的有条件兼容，不是本次静态配置失败分支。

下一项仅限同一独占 Windows Docker Desktop 的固定有限只读观察：核验停止态原件、运行意图与附着观察精确字节，确认无运行成功回执，读取固定 V3 退出状态与独立日志，复核固定策略，观察固定引擎及 none 网络。仅在固定引擎与唯一空 none 端点等谓词满足时，在内存枚举至多 32 个由已知生命周期字段组成的启动前候选（NetworkID 清空、三项与固定容器 ID 绑定的生成路径清空、OOM null→false，以及已审核的 State 时间/状态复位）；候选必须精确命中原锁定完整 inspect SHA-256 且原停止态审核通过，才报告命中的字段。禁止写出候选或将其称为直接保存的启动前原件；不匹配则保持未知，不能放宽 Config/Mounts/网络/宿主门禁。末次复读目录、证据和退出 inspect，任何漂移拒绝。当前仅有限诊断，不重复原末次完整历史/宿主审核，不生成运行回执或准入。独立日志读取可能涉及 Docker 日志驱动内部行为，不是绝对零内部副作用。

诊断见 HARNESS。即使退出 0、stable=true、preStartDigestMatched=true、staticDriftExplainedByNetworkId=true，也只是本机留证与候选摘要证据，须另行审核原完整门禁与失败后处置；不得自动恢复执行、不写成功回执、不进入 PostgreSQL。若不匹配或诊断拒绝，继续冻结现场，禁止重试原 V3 入口。

协作 Linux Node.js 22.16.0 已对文档中 132 行诊断 MJS（8610 字节，SHA-256 `6814d89a5164c9c9f1ad0d684a64319b7358e3485d3eab352734595f21ce594d`）实际执行 node --check；使用独立临时合成文件与模块/Docker 替身，经标准输入实际验证四种情况：完整摘要匹配且定位 NetworkID（退出 0），额外未知 Config 变化不匹配（退出 0、仅有限观察），日志错帧拒绝（退出 1），末次 inspect 漂移拒绝（退出 1）。四种预期均满足；替身不等于实际仓库导入、固定 Windows Docker 或完整安全验收。诊断原文长度与 FNV-1a 转录核对一致。

本轮只追加文档与独立临时诊断验证，不修改运行源码、测试入口、配置、依赖、镜像及既有绑定，不操作真实 Docker/数据库，不放宽原门禁。错误复盘全文已获取但未完成逐段审阅，不进行仓库运行代码修改；正式 Vite+、中文、共享配置、Markdown 门禁未重跑。E-314、E-316、E-317 均开放。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 11.8.184 V3 实际内核成功证据与独立事后审核（2026-12-15）

维护者 Windows 快进至 `f66fe670cc1b4469cacfc273059a49d502a82d21`，实际执行 §11.8.183 只读诊断，退出码 0。报告 diagnosticOnly=true、runtimeSelftestPassed=false、runtimeReceiptPresent=false、executionAuthorized=false、databaseAccessed=false、productionAdmitted=false；attach.cliExitCode=0、cliError=false、elapsedMs=1507、protocolMatched=true、stdoutBytes=387、stdoutSha256=`sha256:46aed227de13d93f2d909423a197d22b7c6edf8e19761523c43b9d51f869b117`、stderrBytes=0；attach.observationSha256=`sha256:a71c8d551503f18a8fb5eb886ba8f0ebd8c29fbdae5d2f9047f33231dad58212`。容器 exited、running=false、ExitCode=0、OOMKilled=false；startedAt=`2026-12-15T09:46:22.402666611Z`、finishedAt=`2026-12-15T09:46:22.896643639Z`、durationMs=494、exitedInspectSha256=`sha256:79fd0021908f125fc369160d0c468338c7083b1791fc5936980c8e857645f9bd`。fixedEngineMatched、exitPolicyMatched、independentLogMatched、noneOnly、networkIdPresent、networkIdMatchesNone、noActiveEndpoint、preStartDigestMatched、staticDriftExplainedByNetworkId、stable 均为 true，oomKillDisable=null，32 候选唯一命中。协作环境从维护者日志复算 726 字节附着记录 SHA-256（紧凑 JSON 加 LF），与实际摘要一致；时长 493977028ns，向上取整 494ms。完整诊断 JSON 加 LF 的复算 SHA-256=`sha256:e675c1217d14d1af0bea79c459fcf3d5ccc4ec2d53e9b58b90d73a54016a63cc`（1330 字节）。这些复算基于日志，不冒充直接读取 Windows 原件。

实际唯一命中的启动前候选包含 NetworkSettings.Networks.none.NetworkID、HostsPath、HostnamePath、ResolvConfPath、HostConfig.OomKillDisable 五项逆向变化，连同已审核 State 生命周期变化精确匹配原启动前完整摘要 `sha256:93a226d27d9e0a600597bc773a36ba41630a5c897a8b1d7bdcaaa6afd86a21ed`，并通过原停止态策略。只有 NetworkID 位于原静态键列表并引起本次拒绝；三条生成路径不在该列表，OOM false→null 在原 HostConfig 比较之前尚未执行且已有固定引擎条件兼容。原生程序成功帧与独立日志实证已通过，E-317 根因确认但原比较源码尚未修正；E-314 内核能力实证取得但完整运行审核未结束，E-316 首次端口装配异常原因仍未知。

现进入一次独立事后审核，不再次执行原自检。使用原只读端口与现有审核导出，绑定本次实际附着与退出摘要、原始四元组、原停止态回执和独占运行两文件名册；对固定退出态按本次唯一证实的五字段及 State 进行确定性内存逆向重建，匹配启动前完整 SHA-256 并执行原审核。检查固定引擎及 none 网络身份、无活动端点，独立日志精确匹配；再次审核 V3 六原件、C/配方、归档与 ELF、完整归档回执，复用原冻结 V1/V2 历史及宿主镜像安全选项、专用名册审核，重建并匹配原完整计划 SHA-256；前后原件身份、名册和字节、退出态及日志稳定性全部通过才输出独立事后证据审核状态。原 WeakMap 登记、一次性意图与保留回执接口不作接管、不绕过，原件不写入；不把本次独立复验冒称原同进程末次审核曾执行，不生成或补造原 runtime-receipt.json。

独立事后审核命令见 HARNESS。预期退出 0、状态 GATEWAY_TRUST_NATIVE_CAPABILITY_V3_POST_EXIT_EVIDENCE_REVIEWED，postExitEvidenceReviewed、originalPlanReverified、frozenHistoryReverified、postExitHostReverified、archiveReverified、syntheticKernelCapabilitiesVerified、exitVerified、resourcesRetained、stable 均 true；originalRuntimeReceiptPresent、runtimeSelftestPassed、所有运行隔离、执行、数据库及生产准入字段均 false。必须返回实际 JSON 和退出码；若拒绝则只保留现场，禁止任何重新启动、重试原自检、重建、直接数据库操作或补写原回执。独立审核通过后仍须另行接受恢复证据，才可关闭相关当前运行证据门禁。

协作 Node.js 22.16.0 实际对 HARNESS 中的一次性 149 行 MJS 命令原文执行 node --check，通过；11058 字节、SHA-256 `19fad5aa47deb7fc09df12896c135fd56cb73b6b22d7beec68d16c7269d25c25`，FNV-1a `14bf3424`（10868 字符）。实际以独立临时合成文件、替身模块及替换的合成固定摘要运行七种场景：正常、第二次宿主漂移、历史拒绝、计划绑定漂移、独立日志不符、末次退出漂移、附着原件变化，7/7 满足预期（正常退出 0，其余退出 1）；未恢复实际仓库完整模块，不是 Windows Docker 或正式专项验收。

本轮仅更新文档及一次性只读操作命令，不修改正式 MJS/C、测试入口、镜像、依赖、配置或既有绑定，不操作真实 Docker/数据库，不放宽门禁。AI_MISTAKES.md 全文已获取但未完成逐段审阅，正式运行源码修正仍待满足前置规范；全仓 Vite+、中文、配置及文档门禁未重新运行。即使独立审核通过，也必须保留原失败记录及原运行目录，原 runtimeSelftestPassed=false、originalRuntimeReceiptPresent=false、运行隔离/执行/数据库/生产准入为 false；先独立审查并获维护者接受恢复证据路径，再按既定路线进入下一阶段。E-314/E-316/E-317 未正式关闭；PR #308 保持 Draft、Assignee adui-dev，不合并，不改变路线。


### 11.8.185 · Docker 29.10.2 观察身份与历史执行身份分离（2026-12-16）

维护者实际只读取证确认原执行引擎为 29.10.1 / 54cd494，当前 desktop-linux 观察引擎为 29.10.2 / d47b472；当前 Inspect 两次字节一致、原停止态策略与六项生命周期检查通过，然而当前退出态及逆向停止态完整 SHA-256 均未匹配原冻结摘要。历史执行身份及证据不可被当前观察身份覆盖；当前观察只作为新的、非追认的诊断证据。旧引擎完整退出态 JSON 未独立保存，现有摘要无法反推出具体字段变化。不得将当前策略通过、诊断退出 0 或引擎小版本变化单独作为恢复审核通过的充分条件。

后续候选实现必须把原历史完整摘要核验、当前引擎身份核验、生命周期策略核验、当前观察稳定性、冻结归档与历史复验分别表达；历史摘要不匹配时保持拒绝，不生成或补造 runtime-receipt.json，不改变 WeakMap/一次性意图、不扩大数据库或生产准入。对未知引擎、未知配置漂移、网络端点、状态/OOM、独立日志及观察不稳定必须拒绝。先审查旧引擎完整证据是否存在可信独立副本；没有时明确无法完成原字节等价性证明，不以模拟证据替代。E-314/E-316/E-317 保持开放，原 PR #308 Draft，不合并。
