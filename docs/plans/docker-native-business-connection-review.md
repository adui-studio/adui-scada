# Docker 原生业务连接安全评审

- 状态：双库角色目录已安装；本机低权限业务连接代码已接入，真实运行角色登录、仓储联调及 C/D 正式容器模式未验收
- 日期：2026-11-28
- 前置：[ADR-0073](../adr/0073-prisma8-fresh-install.md)、[ADR-0066](../adr/0066-single-local-compose-project.md)、[ADR-0065](../adr/0065-oidc-bff-and-project-api.md)
- 关联：FR-001、FR-008、FR-013、FR-014、NFR-006
- 基线：PR #256 已 Squash 合入集成分支 2783cbc5d2376d1269387a8daa5d9fd20fdd8af3。

## 1. 已验收事实和当前限制

维护者真实 Windows Docker 原生临时表事务已经通过：提交、主动回滚恢复原值、同一后端、临时表清理及连接关闭；没有写入正式业务表。常驻只读、Discovery/JWKS 和七服务回归退出码 0。详见 [验收记录](../VALIDATION.md)。

当前代码有四条连接边界：

| 连接             | 目标                       | 当前限制                                     |
| ---------------- | -------------------------- | -------------------------------------------- |
| 宿主原生连接     | 127.0.0.1:15432/adui_scada | 固定非生产连接入口                           |
| 容器常驻连接     | postgres:5432/adui_scada   | docker-readonly、严格只读、无 OIDC/工程 API  |
| 容器独立临时事务 | postgres:5432/adui_scada   | docker-transaction-probe、显式确认、单连接池 |
| 本机低权限业务   | 127.0.0.1:15432/adui_scada | local-business、显式启用、固定独立运行角色   |

[Compose](../../deploy/docker/compose.yaml) 将 PostgreSQL POSTGRES_USER 与 Keycloak KC_DB_USERNAME 都设置为 adui_scada，并使用同一随机数据库密码。Keycloak 独立逻辑库的初始 SQL 仅创建数据库。固定原生运行时边界同样要求当前角色、会话角色均为 adui_scada。当前角色及两个数据库的实际所有权、角色属性、有效权限和 PUBLIC 权限尚未通过本次真实目录核验；配置中的共享身份不是数据库级最小权限证据。default_transaction_read_only 是连接模式，不等于角色无写权限。

[原生数据库模块](../../apps/server/src/database/prisma8-database.module.ts) 对不属于现有只读模式的 production 连接明确拒绝；[启动入口](../../apps/server/src/main.ts) 保持常驻只读与 OIDC 根模块独立；[Nginx 配置](../../deploy/docker/nginx.conf) 只转发 /api/health，其他 /api/ 请求返回 404。不得通过移除这些门禁提前启用业务写入。

## 2. 建议的安全边界（待确认）

保持单一 adui-scada Compose 项目、七服务、一个 PostgreSQL 实例、现有两个逻辑库及现有数据卷。角色拆分是当前新库自身的安全建设，不是旧库接管或历史数据迁移。

| 角色职责          | 建议边界                                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 安装与管理身份    | 保留受控管理用途；不作为正式常驻应用或 Keycloak 的连接凭据                                                                                           |
| SCADA 运行身份    | 建议独立登录角色 adui_scada_runtime，仅访问 adui_scada；按实际仓储 SQL 授予必要表/列/序列权限，不具备任意 DDL、角色管理、跨库访问或发布写入特权      |
| Keycloak 运行身份 | 建议独立登录角色 adui_scada_keycloak_runtime，仅访问 adui_scada_keycloak；其当前版本实际启动与自身 Schema 演进所需权限必须独立确认，不授予业务库权限 |

角色名称、权限矩阵和身份切换方案为建议，需核对当前真实目录后评审。运行身份不得拥有 SUPERUSER、CREATEDB、CREATEROLE、REPLICATION、BYPASSRLS 或可继承/切换到管理角色的成员关系；禁止拥有业务表、业务 Schema 或数据库而获得隐含管理能力。跨库拒绝必须核验有效 CONNECT 权限、PUBLIC 及成员关系，而非仅检查显式 GRANT。Keycloak 既有对象所有权与 Schema 管理要求单独评审，不自动迁移所有权或回收 PUBLIC 权限。

当前原生身份核验使用 pg_catalog.pg_control_system()、prisma_contract.marker 和固定角色等条件。新运行身份须保留真实集群、库、角色、Schema、PG19、存储指纹和事务模式校验；优先评估必要的精确只读权限，不通过授予超级用户或通用监控角色绕过。不改变原生契约与业务表结构、索引、中文注释或发布安全门禁。

未来应用凭据必须独立随机生成、仅通过精确的本机秘密文件绑定交付，禁止把管理密码、Keycloak 管理密码、根私钥或其他秘密目录挂入 SCADA 服务；禁止写入 Git、镜像、命令行、诊断和前端。既有绑定仍保留，不自动覆盖、轮换或切换运行身份。

## 3. 分阶段实施与验收

### A. 当前新库角色只读预检（代码候选待真实验收）

- 拟新增独立宿主只读预检入口，复用已有本机 Docker Desktop、固定业务库、严格原生契约及集群核验，不进入 docker:up 或 ready 的真实数据库步骤。
- 只执行固定目录查询，核对业务库及 Keycloak 库的所有者、既有登录角色属性、直接/间接成员关系与有效 CONNECT 权限、业务 Schema CREATE/USAGE、现有自有业务表/序列所有权与操作权限、标记和集群身份函数访问条件。对 Keycloak Schema 的实际权限核对使用严格只读的独立连接，不从业务库查询冒充已验证其对象。
- 仅输出必要的固定状态和最小权限矩阵，不显示连接串、口令、业务行、外部身份或无关角色名。若发现权限过宽，区分目录核查成功与角色准入不通过；拒绝将无法读取目录、缺字段或未知权限伪装为安全。
- 拒绝非本机、旧项目、非预期数据库/集群、额外命令参数和非严格只读事务。无 CREATE ROLE、ALTER、GRANT、REVOKE、业务 DML、DDL、初始化、迁移、清库或卷操作。默认应用及现有只读探针保持不变。
- 离线测试覆盖共享管理身份、过宽有效权限、跨库、继承或 SET ROLE、缺少必要只读权限、目录异常、报告不完整和脱敏；真实预检仅由维护者在当前新库执行，结果作为 B 阶段权限设计输入。

### B. 独立运行角色配置候选（单独审批）

根据 A 阶段真实目录和当前仓储语句形成准确权限矩阵、受控 SQL、变更前核验、非破坏性失败处置及经授权的回退方案。明确 Keycloak 启动及已有数据所有权的影响。未经维护者明确确认，不创建或修改角色、授权、密码、库所有权及现有对象权限；不执行旧数据迁移、不重新初始化数据库。执行后必须核验原生存储指纹不变，分别证明正向最小访问及负向跨库、DDL、管理权限拒绝，不能以模拟代替。

### C. 正式本机业务连接候选（单独审批）

仅在 B 阶段验收后提出独立显式启用的容器业务模式。复用唯一 Prisma8Service、既有正式事务边界和 OIDC/工程根模块；不得复用 docker-transaction-probe 作为常驻写模式，不允许任意 URL、回退到管理角色或通用 production 放行。默认 docker:up 继续只读，默认关闭 OIDC；模式冲突、绑定不匹配、角色或集群漂移时拒绝启动及关闭资源。健康检查报告实际模式，不公开内部数据库探针。是否需要独立启动命令及具体配置名后续随代码评审确定。

### D. OIDC 和双端真实联调（单独审批）

只允许固定本机 HTTPS 同源代理、固定 Issuer、可信 CA、显式授权码/PKCE/JWS 校验及现有外部身份预绑定。明文 HTTP 仍不得公开认证/工程 API；React/Vue 的回调、Cookie 作用域、CSRF、Origin 和跨端会话语义需独立审查，不假定不同端口等同不同 Cookie 作用域。真实身份创建/绑定与工程写入夹具逐项授权，验证会话撤销、租户/ACL 拒绝、工程 CAS 与版本事务、双端互通；禁止打开正式发布/回滚门禁或设备控制。未完成现场安全评审不得声称达到生产部署资格。

## 4. 本次交付及待决策

维护者已同意继续实施 A 阶段。PR #257 在同一功能分支增加独立只读核查入口和离线测试，不修改 Compose、环境变量、数据库、角色、凭据、依赖、接口或运行容器。B 阶段必须依据真实权限矩阵另行审批，C、D 保持独立小批次验收。

## 5. A 阶段候选实现及报告边界

执行入口为 `pnpm run docker:db:role:review`，复用 `apps/server/prisma8-fresh-install.mjs --role-review` 的固定本机 Docker Desktop、回环 15432、随机秘密、原生存储指纹、官方严格结构及真实中文注释核验，拒绝旧项目容器，并在双库核查结束后再次核对 Docker 集群。实际连接仅将同一已验证只读 URL 的数据库路径切换到两个固定库名。新入口不进入 `docker:up` 或 `ready`，只有离线用例进入 `test:docker`。

每库独立 REPEATABLE READ READ ONLY 事务，前后核验真实库名、角色与会话角色、Schema、PG19、集群标识、只读设置及非恢复状态；成功回滚并关闭连接后才返回结果。读取当前角色属性和递归成员计数、继承/SET ROLE 能力、拟议角色是否已存在、两库直接所有权/所有者角色有效权限、CONNECT/CREATE/TEMP 和 PUBLIC CONNECT；分别核对业务库 public/prisma_contract 和 Keycloak public Schema、PUBLIC CREATE、public 表及序列权限，统计其他非系统 Schema 数量。业务表逐一匹配当前 12 个固定表名，Keycloak 表和两库序列仅输出聚合计数，不回显其任意对象名。anyColumn 字段是至少一个列或整个表的有效权限，并非逐列授权清单。owner 是当前登录角色的直接所有权，ownerPrivileges 是所有者角色有效 USAGE 能力（含超级用户及隐式角色语义），不是具体所有者名字。业务库单独核验原生 marker 和集群函数权限；两库共享目录摘要必须一致。

`DOCKER_DB_ROLE_REVIEW_READY`、`directoryReviewPassed=true` 只表示当前共享角色目录核查完成；`admissionPassed=false` 固定表示尚未批准正式运行身份，`databaseWritten=false` 表示本命令未执行数据库写入。此报告不是对候选运行身份的实际登录/最小权限验收，也不覆盖额外 Schema 内全部对象、逐列 ACL、所有者角色名称或并发角色变更的全局一致快照；其他 Schema 非零须先另行审查，B 阶段继续核对精确仓储 SQL、对象所有权和 Keycloak 实际 Schema 管理要求。失败不输出原始异常、连接串、凭据、任意角色名或业务行，不执行任何角色及数据库变更。

协作环境 Node.js 22.16.0 实际执行新增角色核查核心及测试的 node --check 和 node --test，8/8 通过。远端 Git Blob 分别为 ef9dc9d5810457d0d9e745fdf8ca5872bee34ffb、7115a369da54aacf7bb3324badc25c0d0a9215f5，与本地实际执行文件一致。已逐项核对入口、参数白名单、严格契约验证分支及 package.json 质量链；未运行完整 Docker 68 项、Prisma 8 全新专项、全仓 Vite+、env/messages/docs 或真实 PostgreSQL 19 目录查询。

## 6. A 阶段完成及 B1 候选

维护者已在 Windows 完成 PR #257 真实双库角色目录核查，退出 0，PR #257 已合并至 8d94a418021376d6803b16bb793eefcf4a79b280。B1 新增独立 docker:db:role:plan，复用真实双库只读核查与固定原生契约、集群和当前权限基线，仅生成两条 NOLOGIN 角色创建和六条精确授权 SQL 文本，不执行 SQL，不改实际角色、ACL、所有权、数据库、容器或 OIDC。当前方案仅准备 SCADA Provider 启动查询所需列、Schema 与集群函数权限及两库显式 CONNECT；PUBLIC 权限、行锁、正式业务 ACL、Keycloak 对象所有权及实际 LOGIN 均尚待单独评审。 详见 [角色准备预览与权限矩阵](docker-native-role-bootstrap-plan.md)。

## 7. B1 结案与 B2 受控事务候选

PR #258 已合入集成分支 `569bc45c2162eda28d8161011455d5810e6804fc`。B2 候选实现复用 B1 八条固定 SQL，在独立 SERIALIZABLE READ WRITE 事务中获取固定事务级 advisory lock，前后重验同一业务库目录、集群、会话身份及读写模式。仅允许两个既定 NOLOGIN/NOSUPERUSER/无密码角色及原预览启动读权；验证角色属性、成员和配置不存在、无非预期所有权/跨库依赖、十项直接 ACL（包含五个列权限）、有效表/列/序列/Schema/数据库 CREATE 边界，并以 SET LOCAL ROLE 执行固定启动读取探针，再恢复管理身份。明确保留 PUBLIC CONNECT，两个候选角色仍可获得跨库有效 CONNECT，尚未完成隔离或正式 LOGIN 准入；Keycloak 对象所有权、完整权限及业务写入授权仍待专项。事务演练执行真实目录 DDL 和 GRANT 但 ROLLBACK，随后重新严格结构、注释与双库只读核查确认两角色不存在；独立创建模式只有精确确认参数才可 COMMIT，提交后重验相同基线和实际角色属性/ACL。提交结果未知、关闭失败、后置失败均拒绝成功，不自动重试、删除角色、清理容器或卷。没有业务 DML、现有角色密码或服务绑定修改；不启用 OIDC、发布或正式运行身份。事务级锁仅协调同一执行器，不替代对外部并发管理员变更的控制；实际操作前禁止并发权限维护。

详见 [角色准备预览与事务门禁](docker-native-role-bootstrap-plan.md)。当前仅安排回滚演练和只读状态核查，正式提交另行授权。

## 8. 本机 MVP 低权限业务连接

新增根环境开关 `SCADA_DATABASE_RUNTIME_ENABLED=false`，默认不变。仅在非生产、回环监听、OIDC 启用且无模拟/容器只读模式时允许显式开启；复用现有 OIDC 根模块和唯一 Prisma8Service，不新增 ORM 或连接池。独立秘密文件为 `.local/docker-runtime/server-business-database.json`（现有 Git 忽略目录），沿用 password、systemIdentifier、storageHash 三字段格式；使用独立运行角色的随机凭据、实际集群标识和生成 Contract 的存储哈希。绑定由后续明确授权的本机运行角色准备过程产生，不能复制管理身份的密码或填入虚构值。只构造 adui_scada_runtime 到固定回环库的 URL，失败不回退管理连接。已有开发管理连接、容器只读和临时探针模式保持原行为。

启动以及每次现有业务事务的前后校验仍检查实际数据库、current_user、session_user、Schema、PG19、集群标识、marker 和读写模式；低权限模式额外要求运行角色具备 LOGIN 且没有 SUPERUSER、CREATEDB、CREATEROLE、REPLICATION、BYPASSRLS、INHERIT 或角色成员关系。此检查不替代已安装 ACL、实际多租户业务授权与越权拒绝验证，不承诺数据库 RLS。启动监听失败时关闭已创建应用资源。现有生产、正式发布、设备写入和 Docker 启用门禁保持。未修改实际数据库、登录属性、凭据、Compose 或服务状态，当前 NOLOGIN 不会因代码提交改变。

优先完成本机业务代码、独立凭据准备及真实仓储验证，再进行 Keycloak 启动、React/Vue 登录与工程互通、统一 Docker 业务模式集成。严格物理灾备目录另作生产专项；禁止将其未通过状态改写为成功。本机实机验证和权限启用仍需明确批准。

## 9. 独立运行角色凭据与登录准备

新增 `docker:db:runtime:prepare` 受控执行入口，默认启动、ready 和普通只读命令均不调用。只有维护者明确授权对应本机集群角色变更后，才可提供 `--confirm-enable-local-runtime-logins`、实际 `--system-identifier`、已安装双库 isolation/scada-catalog/keycloak-plan/projection 四项原证据指纹执行。复用当前本机 Compose、严格原生契约和 B4 双库已安装状态读取，不要求历史恢复目标的物理目录通过，也不重建任何数据库。不得在未批准的原库、旧恢复、新恢复或生产环境执行。运行前停止 NestJS、Keycloak 并禁止并发管理员操作。

两个角色分别生成 32 字节随机密码，先以禁止覆盖和文件刷新方式写入 Git 忽略的固定 `.local/docker-runtime/server-business-database.json` 与 `.local/docker-runtime/keycloak-business-database.json`。Windows 上须保持该目录由维护者账户保护，文件 mode 不能替代 NTFS 权限。Keycloak 文件中的 storageHash 仅关联当前 SCADA 工程契约，不代表 Keycloak Schema 指纹。两条固定 ALTER ROLE 使用生成的 SCRAM-SHA-256 验证器而非明文密码；不输出密码或验证器，不新增角色、ACL、成员关系或业务数据。复用同一事务级协调锁，检查实际集群、标记、双库无其他客户端及两角色属性、成员关系和跨库 CONNECT，两个 LOGIN 在同一事务提交或回滚，提交后用各自实际 TCP 连接只读检查角色与库，SCADA 另核对标记和集群；最后独立宿主核验。密码验证器及数据库日志仍须作为敏感材料管理。

结果 LOCAL_RUNTIME_LOGINS_READY 仅表示此入口的登录准备和连接核验完成，不等同真实多租户仓储、Keycloak Schema 演进、正式准入或服务切换。提交后失败或提交结果未知时保留本机秘密文件和现场，不自动重试或覆盖。原 B4 安装状态入口仍是 NOLOGIN 历史阶段检查，不用于已启用登录状态。当前代码已接入，未执行真实角色变更；默认业务开关和原 Compose 保持不变。后续将新绑定接入实际业务联调及 Docker 服务。

## 10. 本机业务仓储与 Keycloak 联调入口

新增 `docker:db:runtime:smoke`。在明确授权的本机低权限角色已经启用、NestJS 已构建、维护者已经审阅活动测试主体后，参数为 `--confirm-rollback-business-smoke --tenant=实际租户 --subject=实际主体`。复用实际 Prisma8Service、原生工程版本仓储及会话仓储；使用随机工程 ID，在同一真实写事务中创建工程、追加和读取两版历史、检查过期修订冲突、其他主体及其他租户访问拒绝、Cookie/CSRF 与会话撤销。仓储共享该回滚事务的连接，不测试每个 HTTP 操作独立提交；主动抛出固定异常触发回滚，再用独立事务检查本次工程、版本、授权、审计、发布初态和会话均不存在。既有主体仅供读取/授权，不修改其数据。不创建身份，不启用网络 OIDC，不启动后台清理，不触碰发布/设备控制，不输出凭据或业务正文。真实运行必须单独授权，当前仅新增入口。

新增 `docker:keycloak:business --confirm-start-local-keycloak`。复用本机 Docker、严格业务契约及独立 Keycloak 凭据，检查实际集群、凭据非管理密码、唯一停止的既有 Keycloak 容器及当前本地镜像 ID；仅通过业务 Compose 覆盖启动 Keycloak，不启动其他服务、不拉取新镜像、不执行 Realm 导入，Schema 参数固定 validate/initialize-empty=false/auto-create-missing-indexes=false。密码仅经子进程环境注入（本机 Docker 管理者可见容器环境），不进入命令行或报告。启动命令成功不代表 Schema 演进、Discovery、用户登录或业务准入已通过。原 docker:up 保持原演示配置，已启用独立运行角色后不得用旧入口回切 Keycloak，完整业务容器入口将在双端联调后统一。未经明确授权不执行本机启动和数据库写入。

## 11. 本机完整业务容器候选

新增 `docker:business:up --confirm-start-local-business`，前提为当前已初始化 PostgreSQL 正在运行、两个独立运行角色已准备、既有 Keycloak 容器与本机镜像仍存在。统一复用现有 Compose 项目和卷：严格宿主业务契约核验、两个独立绑定和公开 mkcert CA 准备、最终 Compose 合并后的低权限角色和挂载目标校验、既有低权限 Keycloak 启动/复用、Redis、NestJS、Demo、React、Vue 启动、OIDC Discovery/JWKS 与双端 HTTPS 未登录接口核验。禁止自动初始化、迁移、拉取新镜像、重建数据库、启用角色或创建身份；旧 docker:up/docker:infra 在本机独立凭据存在时拒绝回退管理账号。使用 docker:business:stop 停止六个应用/辅助服务并保留 PostgreSQL 和现有容器，便于再次启动。docker:down 删除容器后不属于本入口当前支持的重启路径。

NestJS 显式 docker-business 模式只构造 adui_scada_runtime 容器内连接，复用原生事务校验和正式 OIDC 根模块；健康接口仅容器回环读取数据库身份及 Discovery。Docker 业务覆盖通过相同挂载目标替换管理文件，单独只读挂载公开 CA；固定公开 Issuer、两个 Web HTTPS Origin、BFF Client 和事务加密密钥。React/Vue 共用 Nginx 业务模板，HTTP 不开放 /api/v1/，HTTPS 保持同源 API、禁止记录授权码回调 URL，不新增前端 Token 或设备写入。固定 React HTTPS 为回调，保持现有同主机 Cookie 共享协议；Vue 发起登录后回到 React，打开 Vue 即可共享会话，未新增跨 Origin 动态回调协议。

新 Realm 模板登记默认 React 开发及 Docker HTTPS 两个精确回调。既有 Realm 不重新导入、不自动修改：实际业务登录前须由维护者通过 Keycloak 管理界面为 adui-scada-bff 添加当前 React HTTPS 的固定回调（默认 https://127.0.0.1:18480/api/v1/auth/oidc/callback），并使用已审阅的活动主体及映射。成功启动仅表示运行连接、Discovery/JWKS 与未登录拒绝契约通过；不等同实际用户登录、工程跨端互通、正式发布或生产准入。协作环境两份完整连接边界模块的四项独立定向 Node 用例通过，实际 Docker/Prisma/NestJS 联调仍待集中验收。

## 12. 真实双端联调复用

Docker 模式不再借用 Vite 开发端口或要求向根 .env 写入管理连接字符串。业务身份入口 `docker:business:identity` 只在实际原库严格核验与独立运行绑定匹配后，由既有管理工具读取本机凭据并在事务内检查集群标识；预览与显式 apply 语义不变，禁止覆盖已有映射、重新激活主体或隐式授予 ACL。既有 Realm Client 的 React HTTPS 固定回调及实际普通用户 UUID 仍须经维护者审阅，不自动创建 Keycloak 用户或重新导入 Realm。

业务浏览器入口 `docker:business:browser` 使用 Docker 根配置的两个 HTTPS Origin，复用手工真实登录、双框架工程管理与 Studio 载入检查，默认只读工程；附加 `--confirm-lab adui_scada` 后，仅创建一份随机专用测试工程，复用已存在的 CAS HTTP 夹具完成 React 创建、Vue 追加第二版、React 回读两版与摘要一致性。测试工程保留，不删除其他数据；不得将 HTTP 版本往返描述为编辑器保存或真实发布验收。此入口不加载管理凭据，不启动容器或修改角色。一次集中启动、登录、双端联调之后再关闭 MVP 实机验收。

### 运行角色准备失败后的续作（E-193）

先停止当前本机 NestJS 与 Keycloak，保留 PostgreSQL、恢复实例、原凭据及卷。首次准备使用 --confirm-enable-local-runtime-logins；若事务失败留下两份秘密文件且未确认启用角色，可将原确认参数替换为 --confirm-resume-local-runtime-logins，保留实际集群和四项指纹。续作必须重新通过原双库安装状态、管理事务锁、双库空闲、两角色 NOLOGIN/无密码、角色属性和跨库 CONNECT 核验，只读取两份完整匹配的独立普通文件；不覆盖、不补写、不回退管理身份。提交后或提交未知的失败不得重试。仅 LOCAL_RUNTIME_LOGINS_READY 后允许进入业务启动。真实续作待验收。

### Prisma 原生标记读取兼容（E-194）

真实独立角色登录已通过，后续启动失败时 PostgreSQL 报告 marker 表权限拒绝。当前运行角色仅有 space/core_hash 列 SELECT，而固定原生 SDK 首次查询还读取自身的契约标记。仅本机/容器低权限业务模式使用官方 verifyMarker: false 关闭重复 SDK 检查，继续在提供方初始化和事务前后硬验证相同存储哈希、集群及身份，不扩大列/表 ACL 或修改标记。其他模式保留 onFirstUse。修复待实际构建和启动复验；保持已启用的独立凭据及现有 Keycloak，不重新执行角色准备。

## 13. 本机业务启动实测通过后的真实联调（2026-12-01）

维护者已同步 bf42376c45d4b3fc0df26efac0a55a4ccb4e27d4，并实际运行 `docker:business:up --confirm-start-local-business`，终端确认业务服务启动、OIDC 发现和双端未登录接口验证通过。E-194 不再阻塞启动。本轮不重复启动、角色准备、初始化、Realm 导入、灾备诊断或完整 ready；仅文档修订不要求重建业务镜像。

### 13.1 可信身份准备

- 按根 .env 的实际端口使用现有 HTTPS 服务。默认 Keycloak 为 https://127.0.0.1:18443，React 为 https://127.0.0.1:18480，Vue 为 https://127.0.0.1:18481；自定义端口以实际配置为准。维护者在 Keycloak 的 adui-scada Realm 中核对 adui-scada-bff 客户端的固定 React HTTPS 回调，默认 https://127.0.0.1:18480/api/v1/auth/oidc/callback；不得添加通配回调或关闭 TLS 校验。
- 使用已有普通测试用户；若尚无用户，由维护者在该 Realm 内明确创建并核对其实际 UUID。不要使用 Keycloak 管理员账号充当业务测试身份，不输出密码、Cookie、Client Secret 或数据库凭据。
- 若尚未确认可信预绑定，先使用实际租户、主体和 Keycloak UUID 执行只读预览：`pnpm run docker:business:identity --tenant <实际租户> --subject <实际主体> --keycloak-sub <实际UUID>`。参数为分别传入的值，不使用等号；尖括号内容仅表示待替换的参数，不是可执行命令。已匹配的绑定直接复用；预览明确无冲突且维护者批准新增测试身份时，才用相同参数追加 `--apply --confirm-lab adui_scada`。绑定不授予工程 ACL，拒绝覆盖、重新激活或隐式关联已有授权。出现拒绝时停止，不自动重试或直接修改业务表。

### 13.2 一次真实浏览器联调

保持当前本机业务容器运行，在可信 mkcert 根证书已经安装到 Windows 系统信任库时，于 PowerShell 设置 `$env:NODE_USE_SYSTEM_CA = "1"`；也可使用已核验的 `NODE_EXTRA_CA_CERTS` 根证书路径。不得关闭证书校验。

- 已有授权工程，仅核验登录及工程管理：`pnpm run docker:business:browser`。此模式不会创建服务端工程，但需要至少一份授权工程。
- 新库或需验证真实 HTTP 持久化往返时，经维护者明确同意保留一份新专用测试工程后执行 `pnpm run docker:business:browser --confirm-lab adui_scada`。在打开的隔离 Chrome/Edge 中手工完成普通 Keycloak 用户登录，不在终端输入密码。脚本等待真实 BFF 会话，使用随机工程 ID 完成 React Origin 创建首版、Vue Origin 追加第二版、React Origin 回读两版及摘要，再分别核对 Studio 工程列表、取消载入保护、模拟修订水位冲突和确认载入后的 CAS 基线。此路径产生真实会话与一份持久化测试工程，不自动删除或发布；失败后先保留现场，不盲目重复创建。
- 成功依据为脚本真实输出及退出码 0。仅出现“真实 OIDC 会话已在 React Origin 验证”不是双端全部通过；需取得工程往返及两端 Studio 最终结果。授权工程不足十一项时不声称有效第二页已覆盖。

### 13.3 尚未覆盖的 MVP 边界

上述往返使用真实浏览器 Origin 的 HTTP 夹具，两版文档内容相同，不能证明实际编辑器内容修改及跨端 UI 保存。后续需在专用工程上分别通过 React/Vue Studio 修改不同内容、真实保存及跨端重新载入，并核对修订号、快照和内容摘要。实际不同主体及不同租户拒绝、真实低权限仓储回滚、并发和发布/运行时专项按既有安全边界验收；未实测的项目不标记通过。正式发布、工业设备写入及生产准入不由本机业务启动或上述联调自动开放。严格恢复物理目录仍为独立未通过专项。

### 13.4 真实登录及工程往返实机结果

维护者已取得真实 OIDC 会话和双端 HTTP 工程往返通过输出，已保留一份专用测试工程；React Studio 工程管理菜单与首页摘要阶段退出 1，后续 UI 验收未完成。E-195 修复测试页码定位和安全诊断，未修改应用或权限。同步后只执行 `pnpm run docker:business:browser`，同一普通测试用户登录，复用已有授权工程，不再次传入创建确认参数。不需要重建业务镜像或重新准备身份。以实际两端 Studio 结果和退出码为准。

### 13.5 React 首页复验及取消载入保护

维护者使用已有专用工程完成真实登录和 React 工程管理首页，取消载入保护阶段退出 1；E-195 首页阻塞解除，E-196 候选修订共用浏览器测试的视口网格快照、TDesign Dialog 实例隔离与载入阶段诊断，不变更正式应用、身份、权限或工程。同步后继续 `pnpm run docker:business:browser`，不重新创建测试工程或重建业务镜像。后续须实际完成两端 Studio 保护，不能以本地模拟或 HTTP 往返代替 UI 保存及行授权验收。

### 13.6 双端真实工程管理通过后的 Studio 编辑保存

维护者同步 8d467be3 后运行默认只读业务浏览器，两端均通过真实身份、工程列表、临时草稿/自动保存、取消保护、模拟确认前/后水位变化及确认载入 CAS，最终报告未新增、覆盖或发布服务端工程。E-196 阻塞解除。有效第二页未覆盖，不为此重复创建工程。

下一步以维护者明确操作为授权，复用此前 HTTP 往返所保留的同一专用测试工程，不需要停止服务、重建镜像、再次绑定身份或执行创建工程脚本。实际 HTTPS 端口以根 .env 为准，默认 React 18480、Vue 18481。

1. 使用普通已预绑定测试用户登录 React，进入组态编辑、工程管理。明确辨认此前创建的唯一专用工程（实际 ID 以 b34-oidc-cas- 加 UUID 组成；初始夹具为一页“双主体 CAS 验收”、零图元、零 Tag）。前缀并非充分身份依据：若存在多份候选或无法确认目标、服务端水位并非 2，停止写入，不选任意其他工程。
2. 确认打开该工程最新版本 2，在服务端工程菜单核对工程 ID、最新修订号及 CAS 基线均符合目标。通过图元库添加一个水箱，确认画布中仅出现该新增图元。点击服务端工程中的“保存至服务端”一次，核对成功提示“已追加服务端版本 #3”、最新修订号和 CAS 基线均为 3；查询服务端历史并用“查看差异”核验版本 3 的快照内容一致和 SHA-256。不得使用本地保存草稿代替服务端保存。
3. 使用同一普通用户打开 Vue，通过工程管理重新打开同一工程版本 3，确认水箱可见、CAS 基线为 3；通过图元库添加另一个不同图元，保留原水箱。点击“保存至服务端”一次，核对版本 4、最新修订号及 CAS 基线为 4，查询历史并查看差异，确认内容一致且摘要核验成功。
4. 切回 React，通过工程管理刷新并确认重新打开最新版本 4，确认两个图元均正确显示且 CAS 基线为 4。查询服务端历史，核对 1 至 4 的修订记录；分别查看版本 3 和 4 的差异，版本 3 应与当前不同、版本 4 与当前一致。记录两端实际保存提示、修订号、画布和历史查询结果。若任何保存冲突、失败或结果不明，停止并保留现场，不自动重试、跳过 CAS、追加额外版本或直接修改数据库。

本步骤只追加原测试工程的两个不可变版本，不执行发布、删除或设备写入。浏览器通过记录不能替代实际不同主体及不同租户授权拒绝、真实事务回滚/并发和后续完整质量链。当前手工流程为待执行方案，不视为已验收；旧开发 Lab 的多主体/迟到响应脚本仍使用开发环境解析和身份目标，不应直接传入 Docker 业务参数。

### 13.7 自动化真实 Studio 编辑保存候选

将 13.6 的手工验收变成现有业务浏览器的独立互斥模式，关联 FR-002、FR-006、FR-013、FR-016。先保持当前 Docker 业务服务和已有普通用户预绑定，设置可信根证书（例如 Windows 系统根证书已安装时使用 `$env:NODE_USE_SYSTEM_CA = "1"`）。执行：

```powershell
pnpm run test:projects:oidc:config
pnpm run docker:business:browser --verify-studio-save --confirm-lab adui_scada
```

第二条命令明确授权向已存在的唯一专用测试工程追加两个版本，不是只读验收。登录后仅允许完整授权首页少于十项且唯一符合固定 UUID 前缀的工程，headRevision 必须为 2；分别独立核对原版本 1、2 的 SHA-256 和精确空白文档，其他情况停止（即使恰好十项也不猜测后续分页）。快照摘要包含修订和时间，不假定不同版本摘要相同。React 通过实际图元库添加水箱，真实保存并回读 3；Vue 重新载入 3 后添加水泵，真实保存并回读 4；React 重新载入 4，核对图元数量和界面最新修订/CAS，逐版独立读取四份快照并验证历史不变。

仅在隔离浏览器测试会话内预装工程请求守卫；未武装时拒绝写入，每个保存页面只放行一次目标 Origin/工程/版本路径、匹配 CSRF、原 CAS 及预期单图元新增的 POST。拒绝原有内容变化、绑定、其他工程、额外保存、创建或发布。该守卫不代替正式服务端权限/CSRF/CAS。出现失败（含 201 后界面或回读失败）立即保留现场，可能已有版本 3 或 4 持久化；不要再次运行原始确认命令或手动降低修订水位，须先独立只读核对实际版本。完成后才记录真实 Studio 保存通过；本候选仅有 Node 模拟 7/7，不代表真实业务数据写入、不同主体/租户授权、并发、正式发布或完整 MVP 已通过。

### 13.8 双端真实编辑保存通过与低权限仓储回滚

维护者于 2026-12-02 同步 a3134903 后，完整离线专项 50/50 通过，React、Vue 真实 Studio 编辑分别追加第 3、4 版，HTTP 201、界面 CAS、内容和快照摘要通过，React 重载版本 4 且四版历史全部回读一致。E-197 已关闭；没有创建或发布工程。保留该专用工程及全部四版历史，不重复执行 13.6/13.7 的原始两版起步流程。

下一阶段使用第 10 节已存在的 `docker:db:runtime:smoke`，不是新增业务浏览器写入模式。保持已运行的本机业务容器及已有独立低权限凭据。由维护者使用先前真实预绑定的普通测试主体对应的本地 tenantId、subjectId（并非 Keycloak 用户 UUID），确认其为现有活动测试主体。宿主先执行 `pnpm run build:server` 编译当前代码；在非生产环境使用独立命令 `pnpm run docker:db:runtime:smoke --confirm-rollback-business-smoke --tenant=实际租户 --subject=实际主体`，参数中的说明必须替换为已核对真实值。命令采用固定 127.0.0.1:15432/adui_scada 和现有秘密绑定；不得打印凭据或改用管理连接。

该入口显式授权一份随机临时业务夹具在真实数据库写事务内创建、追加、读取并主动回滚，验证过期修订拒绝、其他随机主体及其他租户读取拒绝、Cookie/CSRF 与撤销，另起事务核对工程、版本、授权、审计、发布初态及会话六类记录均无残留。成功标准是 LOCAL_RUNTIME_BUSINESS_ROLLBACK_VERIFIED、对应验证布尔值为 true、businessDataCommitted=false、admissionPassed=false，并记录实际退出码。不是严格只读入口，不自动执行；失败保留阶段，不重新准备角色、不清库、不自动重试。随机拒绝主体不等于第二个实际登录的活动用户；仍需单独审查真实跨用户权限、并发与发布/Runtime 边界。

### 13.9 低权限仓储真实回滚通过与双主体准备

维护者实机返回 LOCAL_RUNTIME_BUSINESS_ROLLBACK_VERIFIED，全部六项验证布尔值为 true，businessDataCommitted=false、oidcLoginVerified=false、admissionPassed=false。宿主服务端构建及原生运行时契约生成已完成。第 10 节和 13.8 所述真实仓储回滚专项闭环，不再重复执行。本次未提交随机工程与会话夹具，原四版 Studio 工程保持既有用途。

下一步以真正两个不同的已预绑定活动用户验证授权边界和并发。保留现有第一位普通测试用户，由维护者在当前 adui-scada Realm 中核对已有第二位普通测试用户，若无则明确创建；不得用 Realm 管理员代替。第二位用户绑定至第一位相同本地租户、不同且未使用的本地主体（例如 mvp-editor-b，仅为建议），使用真实 Keycloak UUID，先运行现有 `docker:business:identity --tenant 实际租户 --subject 第二主体 --keycloak-sub 实际UUID` 预览，再在无冲突且维护者明确授权时追加 `--apply --confirm-lab adui_scada`。不得覆盖已有映射或关联已有授权。绑定只准备身份，不授予工程 ACL，不修改已有四版工程。

既有 `test:oidc:dual:cas` 仍直接解析旧开发 Lab 目标，且以新专用工程为范围准备第二主体 ACL；当前 Docker 业务模式不得直接调用。后续适配须复用严格 Docker 本机目标、独立浏览器与实际集群/契约校验，先证明无授权的活动主体确实被拒绝，再经明确确认仅对独立新测试夹具授权和竞争同一 CAS（201 与 409），核对历史、审计和连接回收；不能直接为原四版工程授予第二主体权限。此处为下一阶段准备和验收计划，不声称脚本已适配或真实多主体专项已通过；发布及 Runtime 仍待独立验收。

### 13.10 Docker 双主体授权与 CAS 自动化候选

维护者确认两位普通 Keycloak 测试用户均已完成可信预绑定。沿用当前根环境、Docker 业务服务与证书，不重复角色准备、身份绑定、数据库烟测或四版 Studio 保存。新增独立宿主命令 `docker:business:dual`，默认只读预检；不复用开发 Lab 的端口或迟到写入模式。以已持有四版专用工程的普通主体登录第一个 React 隔离浏览器，以同租户另一普通主体登录第二个隔离浏览器（先 React 回调再切换 Vue）。要求实际 BFF 主体不同且租户相同，第二主体跨端身份一致。先定位完整授权首页（少于十项）中的唯一四版专用工程，独立核对四版摘要和既有空白/水箱/水泵夹具；第二主体的正式工程详情、版本列表及第 4 版读取均必须返回 404，401、403、其他 HTTP 或网络错误不作为通过。

维护者明确授权额外保留一份独立随机双主体测试工程及其三项第二主体 ACL 时执行：

```powershell
$env:NODE_USE_SYSTEM_CA = "1"
pnpm run test:oidc:dual:config
pnpm run docker:business:dual --run-cas --confirm-lab adui_scada
```

先完成上述身份及原工程预检，再使用既有 Docker 身份管理端目标及运行绑定核验真实数据库；正式 POST 新建随机专用空白工程，不使用原四版工程。第二主体在授权前必须实际收到详情/历史/首版 GET 及追加 POST 的 404；不接受意外成功。随后仅为该新工程准备第二主体 project:read、version:read、version:append 三项 ACL，复用既有严格检查首版、水位、创建者、活动身份与原三项授权的事务，增加事务前后真实角色/库/集群/标记核验。两浏览器读取首版后竞争同一 CAS，严格要求一个 201、一个 409、最终修订号 2、成功者与审计匹配、双端读取相同摘要。结束前重新核对原四版历史摘要、工程水位与第二主体读取拒绝，原工程不写入或授权。不授予发布权限，不执行设备写入、删除或自动清理。只读模式不携带确认参数；显式 CAS 模式会持久化新工程和 ACL，若中途失败须保留现场并检查已提交状态，禁止盲目重复执行。

候选五项新增及一项原有独立 Node 模拟回归通过；完整 21 项、真实双主体及并发尚待实机。关联 FR-002、FR-013 及既有 OIDC/工程授权与 CAS 安全规范。不同租户的两个真实活动用户仍未覆盖，不以随机租户仓储烟测或同租户双主体通过代替。

### 13.11 真实租户不一致后的只读分流（2026-12-02）

维护者在 364c0cc3 实测双主体离线 21/21，通过两次真实 OIDC 登录，但在同租户前置检查处退出 1，尚未到达工程创建或 ACL 写入。原提示先比较第一主体与 Vue 的第二主体，未先区分第二主体 React/Vue 会话漂移，因此尚不能仅据原报错断言实际预绑定错误。

候选先核验两端第二主体完整 BFF 身份一致，再识别同租户或不同租户。真实不同租户只允许复用原四版工程的三条正式 GET 拒绝和前后摘要、工程水位、两会话核对，必须全部 404；即使携带 CAS 写入确认也不得获取管理连接或创建工程、ACL。意外不同租户在只读专项通过后仍以非零退出提示同租户 CAS 未执行，不把跨租户通过冒充并发通过。显式只读模式：

```powershell
pnpm run test:oidc:dual:config
pnpm run docker:business:dual --verify-cross-tenant
```

第二个浏览器选择现有不同租户普通用户；同租户、同主体或跨端漂移不得通过此专项。若两个用户确实属于不同租户，保留既有映射用于跨租户回归。后续同租户 CAS 使用同第一主体租户的另一个已预绑定普通用户；若不存在，按 13.9 创建新的 Keycloak 测试用户并使用实际第一租户、未占用本地主体和新 UUID 执行既有预览/显式绑定。禁止覆盖、迁移原身份或授予原四版工程权限。不重启 Docker 或重建服务端。新增离线测试候选和实机跨租户/CAS 结果分开记录。

### 13.12 真实跨租户读取隔离通过，继续同租户 CAS（2026-12-02）

维护者实际同步 6f9aa29e，完整离线 24/24（零失败、零跳过），随后独立跨租户模式明确返回“真实跨租户读取隔离专项通过：三条 GET 均返回 404，原四版工程历史保持不变；未创建工程或修改 ACL”。按实际脚本，第二主体 React/Vue 会话一致、两个主体属于不同本地租户、两会话及原四版摘要和水位前后复核通过。E-198 实机诊断闭环；未单独打印最终数值退出码，不扩大为跨租户 POST 或同租户 CAS 通过。

保留现有两位用户与其绑定，以持有原四版工程的第一主体为同租户 CAS 基准。若没有可复用的同租户普通用户，则在现有 adui-scada Realm 创建第三位普通测试用户，核对新用户 UUID，使用第一主体实际本地 tenantId 和新的未使用 subjectId（例如 mvp-editor-b）按 13.9 进行预览，确认无冲突后显式 apply。不要使用跨租户第二主体 UUID、重绑既有映射、授予原工程 ACL 或重启/重新初始化 Docker。待该用户预绑定完成且维护者明确批准保留新专用测试工程及三项 ACL，再使用已通过离线测试的原 CAS 命令 `pnpm run docker:business:dual --run-cas --confirm-lab adui_scada`。第一浏览器登录原持有者，第二浏览器登录同租户的新主体。若失败，保留现场并先只读核查，不盲目重试。

### 13.13 真实同租户双主体授权与并发通过（2026-12-02）

维护者同步 22ccacd3，使用既有身份工具完成第三位同租户普通测试主体的只读预览与明确确认绑定，输出绑定提交且无工程授权。随后 `docker:business:dual --run-cas --confirm-lab adui_scada` 实际通过：同租户不同主体真实登录，原四版工程三条 GET 404，独立随机 CAS 新工程授权前 GET/POST 404，三项 ACL 授权后同修订竞争 201+409，最终修订 2，成功版本及审计匹配，双端摘要、首版和原四版工程完整，原工程未授权、未修改、未发布。终端明确输出成功，未另打印数值退出码。保留两份工程及三位现有身份；不重复绑定、创建、角色准备或重启服务。该结果不覆盖真实跨租户追加拒绝。

### 13.14 下一阶段只读发布与模拟 Runtime 验收边界

核对现有 `scripts/test-oidc-release-preflight.mjs`、`scripts/test-oidc-studio-release-preflight.mjs` 和 `scripts/test-oidc-published-runtime-readonly.mjs`：三者仍调用 `resolveProjectBrowserLab`，不得直接作为当前 Docker 业务验收命令。后续适配仅复用现有 Docker 可信 Origin 与 BFF 会话，不连接管理库或授予 ACL；对原四版夹具的已保存版本执行只读发布预检，核对摘要、水位、非法版本 400、过期水位 409 和禁止缓存；对未授予 release:read 的普通主体验证正式发布读取真实 404、无 SVG 和无实时数据冒充。双框架预检明确不是正式发布许可。原生 `project-release-safety-gate.ts` 保持固定 fail-closed，未完成 Runtime 准入和工业只读策略时不允许任何工程正式发布；不创建伪造已发布记录、不绕过门禁、不打开工业设备写入。非生产 MVP 的模拟 Runtime、Tag 与质量、趋势和完整质量链按既有需求集中核验，不将正式发布成功或生产资格混同。此为下一阶段计划，未新增执行入口，未声明通过。

### 13.15 Docker 发布预检与已发布 Runtime 拒绝候选

同租户 CAS 已真实通过后，不再创建工程或身份。上述三份旧开发 Lab 浏览器专项已适配 Docker 公开 HTTPS 业务 Origin；统一拒绝生产、不安全 TLS、额外参数和写入模式，不读取管理连接。保留原开发 Lab 行为。

```powershell
$env:NODE_USE_SYSTEM_CA = "1"
pnpm run test:release:preflight:oidc:config
pnpm run test:release:preflight:oidc:studio:config
pnpm run test:published:oidc:config
pnpm run docker:business:release:preflight
pnpm run docker:business:release:studio
pnpm run docker:business:published
```

每个真实专项在独立浏览器中手工登录原四版工程持有者，不用新增同租户主体或跨租户主体。复用完整首页唯一四版候选与四份快照的真实摘要、原空白/水箱/水泵内容校验，避免误选已有两版 CAS 工程。预检应核对真实当前修订报告、400/409 和 no-store；Studio 保留真实按钮、未保存本地编辑及模拟拒绝断言；已发布 Runtime 选择真实存在的原四版工程，未具备独立 release:read 时必须实际返回 404、无 SVG 并标记 UNAVAILABLE。三项前后复核原四版历史，工程 API 仅 GET，不新增发布记录、权限或设备操作；OIDC 登录可正常建立测试会话。当前 Node 真实预检函数及完整用例局部 15/15，另外两组离线和真实业务验收仍待执行；不等于正式发布通过。

### 13.16 三项真实发布只读通过及 MVP 集中验收（2026-12-02）

维护者在 c5b07ed5 实机完成配置专项 15+14+15 项，合计 44/44，随后真实双 HTTPS HTTP 预检、双端 Studio 按钮/本地保护和已发布 Runtime 实际存在工程的独立读取 404 均输出通过。原四版工程摘要与水位不变，无工程写入、ACL、发布指针或设备操作。首次 Studio 四版识别失败在同提交后续运行未复现；无证据确定真实原因，保持原选择和权限门禁。最后未单独输出数值退出码。

复用现有根 ready 作为阶段质量链，另以现有严格宿主解析取得 Docker HTTPS Origin 并在当前会话覆盖两端浏览器 URL，执行已有 Studio、UI、Tag、互通和 SSE 浏览器专项。不要因 ready 本身成功就记录真实浏览器已通过。导入工程模拟运行的共享源、趋势/CSV、质量和定时器释放已有单元覆盖；两端实际上传临时演示 JSON、观察合成数据和切换趋势、导出 CSV、非法 JSON 保留现会话、返回示例及离开页面须独立核对。现有服务、原四版工程、新两版 CAS 工程及三位身份均不修改；不重做已通过的发布和 CAS，不部署、不启用正式发布。跨租户追加拒绝、正式发布成功路径、真实工业接入与生产准入仍待专项，不纳入本地模拟通过结论。

### 13.17 MVP 集中自动化验收通过（2026-12-02）

首次 ready 在 1b9a6c56 的七脚本格式处退出 1，维护者使用 vp check --fix 提交 b687fe46，GitHub 差异回读确认七个脚本仅格式变化。第二次 ready 完整运行，Vite+ 591 文件格式及 427 文件零警告/Lint/类型错误、455 文件中文文案、100 份 Markdown、独立类型检查和 React/Vue/NestJS 构建日志无失败；Vitest 971/971、30 组 Node 720/720、HTTP E2E 71/71，合计 1762 项。React 入口 591.62 kB 的 500 kB 分包提示不阻断构建，列入性能优化。实际 Docker HTTPS 18480/18481 上 Studio 312/312，双框架双分辨率双主题四工作区 32 场景，Tag/Interop/SSE 心跳、过期、重连和退出释放全部通过。两条完整命令链最终未单独打印数值退出码。

本轮最后一项为两端真实页面导入本地临时演示 JSON（含合法 string/unknown Tag），观察合成数据、未知质量 BAD、数值趋势及 CSV、切换趋势 Tag、非法导入保护、返回内置示例与退出页面。只使用临时文件和当前模拟，不创建服务端工程、发布或 ACL，不重新执行已经通过的 CAS、发布、ready 与综合浏览器专项。成功后提交最终人工验收记录，保持 Draft 等待维护者明确合并授权。未验证真实跨租户 POST、正式发布与授权发布成功、业务 HTTPS TCP 真实故障、生产灾备及工业现场。

### 13.18 本地模拟 MVP 人工验收闭环与 PR 审阅（2026-12-02）

维护者在 ee2bc59a 文档版本上准备临时演示工程和非法 JSON，并明确确认 React/Vue 人工验收各十项，20/20。该工程使用 Schema 0.3.0、1 页、5 图元和 5 Tag，覆盖 number/boolean/string/unknown；确认导入、SVG、模拟标识、值与质量、数值趋势、Tag 切换隔离、未知类型曲线空态、CSV、非法导入保护、返回示例与页面切换。人工结果来自维护者，不宣称 Agent 独立浏览器复跑、CSV 文件逐字节审计或页面请求/定时器计数。

此前自动化 1762/1762、Studio 312/312、UI 32 场景及 Tag/Interop/SSE 均已实机通过；真实跨租户 GET 隔离、同租户授权与 CAS、三项发布只读专项也已实机通过。本地模拟 MVP 第一闭环完成验收。#262 阶段审阅时 head 为 ee2bc59a，相对 feat/mvp-first-integration ahead 113、behind 0、128 文件，GitHub 可合并且无已有审阅线程或远端 CI 结果；目标分支相对 main ahead 97、behind 0。保持目标与 Draft 不变，最终文档检查和明确合并授权仍需完成。此次关键安全代码复核不代表全部差异逐行独立审计，也不允许正式发布、设备写入、生产部署或自动合并 main。
