# ADui SCADA · Docker 本机全新安装与启动

本机业务 Compose 文件为 `deploy/docker/compose.yaml`，项目名 **adui-scada**，包含 web-react、web-vue、server、demo、postgres、redis、keycloak 七个服务。OPC UA 协议实验使用独立的 `compose.opcua-lab.yaml` 和 `adui-scada-opcua-lab` 项目，不共享业务容器、网络、卷或秘密。业务库和 Keycloak 库使用同一个 PostgreSQL 19 实例中的独立逻辑数据库；正式业务结构由 Prisma 8 原生契约管理。仅用于 Windows 本机 Docker Desktop 的 Linux 引擎，不是生产部署。

## 当前本机业务环境（2026-12-02）

维护者已经完成独立 SCADA/Keycloak 运行角色、本机 Docker HTTPS、真实 OIDC、工程保存及 CAS、权限拒绝和三项发布只读联调；完整自动化与双端人工 20/20 通过。PR #262 已合并至 MVP 集成分支。保留已有库、角色、证书、秘密文件、身份绑定、工程及容器，不重复初始化或迁移。

现有服务正常时只需 `pnpm run docker:ps`，无需重启。已切换低权限业务角色的环境如确需启动，应使用下文“本机完整业务容器”入口，不执行旧管理身份 `docker:up`。正式发布及生产部署仍禁止。历史各阶段记录中的“待验收”只代表当时状态。

## 已初始化但尚未切换独立运行角色的本机环境

以下是旧阶段只读演示启动入口，不适用于已准备独立低权限业务角色的当前环境。保留现有根目录 .env、.local/docker/、证书、随机凭据和 Docker 数据卷，不重新复制或覆盖。

```powershell
pnpm run docker:up
if ($LASTEXITCODE -ne 0) { throw "Docker 一键启动验收失败，保留现场" }
pnpm run docker:ps
```

恢复唯一 adui-scada Compose 七服务一键启动，新增 docker:infra 保留三服务基础设施入口。docker:up 先准备本机随机凭据与证书、验证 Compose 和固定本机 Linux Docker Desktop 命名管道，等待基础设施，再执行已有 Prisma 8 --status 官方严格结构/标记及真实中文注释只读验证；只在成功后构建并启动 server、demo、web-react、web-vue，等待应用服务运行。容器内显式探针经 server 的 lab 网络访问固定 postgres:5432/adui_scada，必须严格只读且与宿主验证的 PostgreSQL 集群 systemIdentifier 一致；复用正式原生根模块全部只读核验与关闭流程。凭据从现有 Git 忽略的随机秘密文件读取，仅经 docker exec -T 标准输入传给一次性探针，不进入服务环境、命令行或报告。两端 Web 探针验证容器网络内静态入口、/api/health、/demo/project、/demo/events 的响应状态及 SSE 内容类型、受保护工程路由保持 404。宿主默认连接白名单和正式数据库生产禁令保持不变。Docker HTTP Server 仍显式关闭 OIDC，不开放身份、工程或设备写入接口；Keycloak 本轮仅验证容器启动，不验证真实登录、JWKS、HTTPS 回调、Cookie 或双端浏览器渲染。不存在数据库自动初始化、迁移、清卷、失败回退、旧库接管或自动授权。

## 首次安装（只用于确认全新的空库）

Docker Desktop、Node/pnpm 依赖、mkcert 及本机可信根证书须已准备，三个基础设施镜像须已在本机存在。仅在不存在 .env 时复制模板，不覆盖既有配置。先启动基础设施并运行官方只读预览：

```powershell
pnpm run docker:infra
pnpm run db:prisma8:fresh:preview
```

如果确实为全新空库，预览通过后须获得维护者独立明确授权，才执行 ADR-0073 所记录的显式首次初始化命令；不得将初始化嵌入 docker:up。随后执行 docker:db:status 与 docker:up。若库已初始化，只运行状态检查和正常启动；任何结构、标记或中文注释不一致都停止本次应用启动，不重试写入。

## 访问与验收

| 服务                     | 默认本机入口            |
| ------------------------ | ----------------------- |
| React Docker HTTP        | http://127.0.0.1:18080  |
| Vue Docker HTTP          | http://127.0.0.1:18081  |
| React Docker HTTPS       | https://127.0.0.1:18480 |
| Vue Docker HTTPS         | https://127.0.0.1:18481 |
| PostgreSQL（两个逻辑库） | 127.0.0.1:15432         |
| Redis                    | 127.0.0.1:16379         |
| Keycloak HTTPS           | https://127.0.0.1:18443 |

在旧只读演示模式，HTTP 与 HTTPS 均只提供匿名演示；显式本机低权限业务模式的 HTTPS 真实 OIDC、会话、ACL 与工程写事务已验收，HTTP 仍不开放业务 API。不自动创建用户或授予工程权限。HTTP 就绪探针只代表 HTTP 子系统；数据库就绪由独立原生探针验证。

```powershell
pnpm run docker:db:status
pnpm run docker:ps
pnpm run docker:logs
pnpm run docker:down
```

docker:down 不删除卷，禁止为排错执行 down -v、删除持久化卷或重置数据库。docker:up 使用已有基础设施镜像，不主动升级基础设施版本；失败时保留现场。不读取或输出真实凭据，不自动修改根 .env。

## 历史验证状态（以下按开发阶段保留）

维护者 Windows 已完成 PR #250 最终复验：中文注释 2/2、OIDC 身份 14/14、全新安装 28/28、CLI 4/4、82 个文件 966/966 单测、6 个文件 65/65 HTTP E2E；498 格式文件、339 受检零警告/Lint/类型错误，中文 365 个自有文件、文档 97 份，React/Vue/NestJS 构建通过。React 单个 chunk 591.62 kB 的构建体积警告暂保留。锁文件刷新与冻结安装已通过，移除 Prisma 7 三项直接依赖及 98 个包。真实 PostgreSQL 19 只读 FRESH_PROVIDER_SMOKE_READY，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释一致，所有原生根模块及只读标志为 true，最终退出码 0、工作区干净。远端验收提交 dbab7c2a7ca3737e23fd451811aef92981378801，维护者明确授权，PR #250 已 Squash 合并至 feat/mvp-first-integration 的 94106b29b328833d944f35361004411b5a3ddab2。E-160 已关闭。

协作环境 Node.js 22.16.0 对从当前远端原生 URL 解析函数提取的类型擦除片段及同等参数断言运行 node --test，2/2 通过（宿主两模式不变；容器允许路径及九种非法配置拒绝）。从远端启动编排和测试文件提取新增/调整的四个模拟编排用例，在 V8 隔离环境以基础等价断言执行，4/4 通过（启动顺序及秘密仅标准输入、数据库失败不启动本次应用、烟测失败不报告成功、基础设施入口独立）。这不是完整仓库 Node/Vitest 测试或真实 Docker 验收。Docker、pnpm、Vite+ 及固定依赖在协作容器不可用，Git 网络 DNS 不可达；Windows 增量测试、完整构建和实际七容器启动待验收。

## 2026-11-27 · 本机双端 HTTPS 候选

保留既有 HTTP 18080/18081，新增 React 18480 和 Vue 18481 的 HTTPS 回环发布端口，分别可由根环境变量 SCADA_REACT_HTTPS_PORT、SCADA_VUE_HTTPS_PORT 配置；旧 .env 缺少两项时使用默认值，不必重新复制。两个 Web 容器各自仅只读挂载既有 localhost.pem 和 localhost-key.pem，不挂载凭据目录或根 CA 私钥。共用 Nginx 模板启用 TLS 1.2/1.3，并保留原同源静态资源、健康、模拟工程、SSE 代理与受保护路由拒绝规则。

原容器数据库及 HTTP 探针通过之后，docker:up 运行宿主 HTTPS 探针，以 mkcert -CAROOT 获取公开 rootCA.pem，明确验证证书链及回环 IP；不关闭 TLS 校验，不导入信任设置，不跟随重定向，不记录业务正文。每端检查六个固定 GET 路径及状态/内容类型，SSE 仅接受 no-store（允许重复），读取响应头后主动关闭连接；工程与 OIDC 回调必须 404。两端均通过才报告启动完成；失败不清理现场。本机需保持 mkcert 可执行及现有签发 CA 可读取；本批不修改 Keycloak Realm、会话、权限或数据库写入。真实浏览器、OIDC Discovery、回调和跨端登录另行验收。

PR #251 已由维护者完成 Windows 55/55 增量专项、零警告 Vite+、真实 Linux 容器隔离及 SIGTERM、七服务启动和原生只读烟测，Squash 合并提交 71585ee998f6f6e72bf8042e231165128d7a9a76。本批局部 Node TLS 与 Nginx 实测通过；新增 4 项安全断言后完整 test:docker 预计 22 项，真实 Windows 双端 HTTPS Docker 仍待复验。

## 2026-11-27 · Keycloak Discovery/JWKS 独立只读候选

维护者 Windows 在候选 HEAD 3e677cd2dca74b0d621cb8bed029018f8b5e62a0 实测 Docker 22/22、环境和 LF、中文文案 367 文件、Markdown 97 份、Vite+ 500 格式/341 受检零警告错误、git diff --check、四镜像构建、七服务运行、容器原生只读、双端 HTTP 及宿主 HTTPS 探针均通过，增量与真实验收退出码均 0。正常 Hook 格式化提交 56f48c2f81e9df95f9d97253098abef300ea665d 已推送，远端三文件差异仅 Markdown 围栏及 JavaScript 排版，无业务变化；无审查阻塞或额外远端 CI 记录。经维护者明确授权 PR #252 Squash 合入 feat/mvp-first-integration 的 b1218c0fd290344cf152500b4105e24ee9b29745。E-161 已关闭。日志未包含双端真实浏览器渲染证据，不将其视为浏览器或登录验收。

原 docker:up 成功契约、七服务拓扑、Realm 与数据库不变。新增独立命令，仅在应用镜像包含新探针且现有栈已经启动后人工执行：

```powershell
pnpm run docker:oidc:probe
if ($LASTEXITCODE -ne 0) { throw "Keycloak 只读验收失败，保留现场" }
```

宿主访问 https://127.0.0.1:18443/realms/adui-scada，端口复用根 SCADA_LAB_KEYCLOAK_PORT；服务端容器固定连接 keycloak:8443，HTTP Host 与 TLS 证书身份仍匹配公开 Issuer（127.0.0.1）。仅以 mkcert 公开根证书为受控信任锚，规范化证书后经标准输入传递给两个一次性探针，不安装或修改系统 CA、不读取任何私钥、Client Secret、Cookie 或数据库凭据。两个视角各 GET 固定 Discovery 和 JWKS 路径，禁止重定向、固定 8 秒请求期限、256 KiB 响应上限；必须匹配公开 Issuer、授权/Token/JWKS 端点及 Authorization Code、PKCE S256、RS256、client_secret_basic 等能力。真实 RSA 公钥解析、至少 2048 位、重复 kid 和私钥字段拒绝，排序无关的签名公钥集合摘要必须一致。诊断按宿主/容器及 Discovery/JWKS 阶段脱敏，不输出原文。该命令不启动或清理任何容器，不启动 OIDC 模块，不连接业务数据库；不属于默认 ready 的真实联调链。当前同一叶证书在本机服务间复用，不能把本机 TLS/公钥一致性探针视为生产服务独立身份认证或 ID Token 验签。新镜像的真实 Windows 联调待验收。

## 本机低权限业务联调候选

独立角色凭据准备成功并经维护者明确授权后，可使用 `pnpm run docker:keycloak:business --confirm-start-local-keycloak` 启动既有 Keycloak 的低权限模式；该入口复用当前本机 PostgreSQL、镜像和证书，不拉取新镜像、不启动 NestJS、不重新导入 Realm。现有 Docker 管理账号演示入口保持原配置，切换后不要再用旧 docker:up 回切。业务仓储回滚验证使用 `pnpm run docker:db:runtime:smoke --confirm-rollback-business-smoke --tenant=实际测试租户 --subject=实际测试主体`，需已构建服务端且使用经审阅的活动主体；不自动创建身份或提交业务数据。上述命令均为本机专项授权入口，不属于默认 ready 或日常开发回归。本机真实角色准备、Keycloak 启动及业务联调尚未执行。

## 本机完整业务容器

已准备两个独立运行角色、已初始化的 PostgreSQL 正在运行、现有 Keycloak 容器及镜像保留时，经明确授权可统一启动：

```powershell
pnpm run docker:business:up --confirm-start-local-business
```

默认业务访问地址：React https://127.0.0.1:18480，Vue https://127.0.0.1:18481，Keycloak https://127.0.0.1:18443。端口以根 .env 为准。业务启动只挂载独立 SCADA 凭据及公开 CA，Keycloak 使用独立角色；HTTP 不开放业务 API，双端 HTTPS 共用会话协议。既有 Keycloak Client adui-scada-bff 须经授权添加 React HTTPS 固定回调地址（默认 https://127.0.0.1:18480/api/v1/auth/oidc/callback），已有 Realm 不重新导入；真实活动主体及映射需预先准备。固定 React 回调，Vue 登录完成后回 React，访问 Vue 可复用同主机 Cookie。日常使用 `pnpm run docker:business:stop` 保留 PostgreSQL 和现有容器；当前业务启动不适用于已删除容器后的首次重建。独立凭据存在时旧管理身份演示启动会拒绝。维护者已完成真实角色准备、业务容器启动、双端登录互通和工程业务验收；正式发布及生产准入仍未验收。

## 本机业务集中联调

完成独立角色准备并明确授权本机业务启动后，使用本节替代原 Vite 开发联调配置，不需要改写根 .env 或将管理连接字符串传给浏览器。以下操作均只针对当前已初始化的本机业务库。

1. 使用 `pnpm run docker:business:up --confirm-start-local-business` 启动既有业务栈。在 Keycloak 管理界面审阅 adui-scada Realm 的 adui-scada-bff Client，补充当前 React HTTPS 固定回调；确认一个普通测试用户并取得其实际 UUID。
2. 使用 `pnpm run docker:business:identity --tenant mvp-test --subject mvp-engineer --keycloak-sub 实际用户UUID` 预览本机测试主体映射。上述租户和主体为示例，替换为维护者审阅的标识；明确批准新增映射时才追加 `--apply --confirm-lab adui_scada`。不授予工程 ACL、不修改既有映射。
3. 保持系统根证书可信（Windows PowerShell 可设置 `$env:NODE_USE_SYSTEM_CA = "1"`）。运行 `pnpm run docker:business:browser` 使用现有测试工程完成真实登录及双端 Studio 检查；对于空业务库，经明确批准可运行 `pnpm run docker:business:browser --confirm-lab adui_scada`，在隔离浏览器内手工登录后创建一份专用测试工程、Vue 追加第二版、React 回读并复用现有双端 Studio 验证。测试数据保留，不自动删除或发布。

维护者已完成上述真实本机业务联调及同租户 CAS、跨租户读取隔离、发布只读专项；日常不重复创建测试工程或身份。正式发布、生产准入及设备控制不在本次入口的授权范围。

### 运行角色准备的失败续作

准备登录前停止现有 NestJS 和 Keycloak，保留 PostgreSQL 运行。已有两份独立凭据但准备失败时，不删除文件；仅经确认使用原命令，将首项确认参数替换为 --confirm-resume-local-runtime-logins，保持原实际集群及四项权限指纹。脚本会验证两角色尚未启用且无密码、两文件完整匹配当前集群和存储标记后复用；已有角色启用、提交结果未知、缺失或漂移均不得自动续作。仅在 LOCAL_RUNTIME_LOGINS_READY 后执行 docker:business:up。当前恢复库及其他项目的容器和卷保持不变。

## 独立 OPC UA 协议模拟实验

A9 OPC UA 实验使用 `deploy/docker/compose.opcua-lab.yaml`，与本机业务 Compose 完全分离。只创建 `opcua-simulator` 和一次性 `gateway` 两个容器，加入 `internal: true` 的独立网络；不发布宿主机端口、不挂载目录/卷、不读取根 `.env`、不连接 Docker Socket。两个容器均使用非 root、只读根文件系统、临时 `/tmp`、删除全部 Linux capabilities、no-new-privileges、PID/内存/CPU 限制。基础 Node 镜像固定官方多架构索引摘要，构建前须完成 Gateway workspace 锁文件更新。

执行 `pnpm run docker:opcua:lab` 会先确认 Windows 本机 Docker Desktop Linux 引擎、检查隔离项目没有残留容器/网络/卷，再执行 Compose 配置校验和双镜像构建；Gateway 通过 OPC UA 读取 18 次，必须观察到 GOOD/UNCERTAIN/BAD 三种质量后退出。成功后只清理本实验的容器与网络，不删除镜像或卷。失败时保留现场供排查，可运行 `pnpm run docker:opcua:lab:status` / `pnpm run docker:opcua:lab:logs`，确认后使用 `pnpm run docker:opcua:lab:down` 清理固定实验项目。禁止对业务 Compose 使用本实验清理入口。

### Docker Desktop 连接预检与故障定位

Runner 按 Docker CLI 选择优先级读取 `DOCKER_CONTEXT`、`DOCKER_HOST` 或默认 Context；`DOCKER_CONFIG` 可指向自定义 Docker CLI 配置目录。无论选择方式如何，最终只允许精确的 Windows 本机 Docker Desktop Linux 命名管道端点；远程 TCP/SSH Context 和远程 `DOCKER_HOST` 均拒绝。实际操作使用预检通过的显式 `--host`，不会继续继承连接覆盖变量。

`run`、`status`、`logs` 会先执行同一连接预检。失败时输出固定失败阶段、退出码及安全系统错误码，不输出原始 Docker stderr/stdout、配置路径或凭据。首次排查先运行 `pnpm run docker:opcua:lab:status`；若提示 Context 端点不符合本机白名单，请检查 Docker Desktop 当前选中的 Linux Context，不要切换到远程 Context。若提示 Compose 版本查询失败，确认本机 Docker Compose V2 或兼容的 V5 插件可用。状态检查显示本实验项目无容器后，才运行 `pnpm run docker:opcua:lab`。不得清理其他业务容器、卷或网络。

本实验仍使用 SecurityPolicy None 和匿名用户，仅限 internal Docker 测试网络；不证明证书认证或生产安全，不连接真实设备，不向平台上行。

### 2026-12-03 · A9-03 Windows Docker OPC UA 验收记录

维护者 Windows 实测 Docker Engine 29.10.1、Compose 5.8.1。Docker Runner 16/16、本机 OPC UA 真实协议 1/1、Gateway 类型检查通过；Vite+ 637 格式文件/463 受检零警告错误，中文 492 文件、Markdown 105 份及 Git 差异检查通过。实际构建两个镜像并在独立 internal 网络启动 Simulator/Gateway；Gateway 连接固定 OPC UA 服务名完成 18 次只读 Read、72 个 Tag 样本，液位 GOOD/UNCERTAIN/BAD 覆盖和 SourceTimestamp 递增通过。Gateway 与 Simulator 退出码均为 0，Runner 核验 PASS 后移除本实验容器/网络，保留镜像，不创建持久化卷。镜像摘要：Simulator `sha256:ba76d6449070686cc49ce6c040d5ab084b4c158bcbae3cf181d3e99bdff67f7f`；Gateway `sha256:10eee737411ffd5f2fb2e7447eca6f6c1ad1c47609eb8eb0499eab5a40e34cc7`。

本验收仅覆盖项目自有模拟器、SecurityPolicy None/匿名和 Docker internal 网络，不证明生产证书信任、机器身份或真实设备安全。

## 2026-12-07 · A9-14b2 独立候选镜像装配与构建上下文隔离

根构建上下文不应包含 .artifacts 实验 ZIP 或验收产物。Sparkplug 候选独立构建使用 `pnpm run sparkplug:broker:build --confirm-build-sparkplug-lab`，复用维护者已核验的两个固定 ZIP，生成独立系统临时上下文，固定 Linux AMD64 JRE 平台摘要并仅加载到本机镜像存储。不复制官方 allow-all、示例凭据、官方启动脚本或仓库根目录，不含 RUN，默认入口 /bin/false。不启动 Broker、不创建实验容器或网络、不推送；成功仅证明候选构建及身份核验，实际安全准入与互操作另行验收。参见 [ADR-0081](../../docs/adr/0081-sparkplug-independent-broker-lab.md)。

## 2026-12-08 · Sparkplug 候选镜像身份核验

Sparkplug 候选构建需要兼容 Docker 传统镜像存储与 containerd 镜像存储：前者 inspect `Id` 为配置摘要，后者为目标 Descriptor 摘要并附带 Descriptor。候选入口将两者分别绑定固定 JRE 配置摘要/平台 manifest 摘要，并按 Buildx metadata 同次核验候选配置摘要、目标摘要和 Descriptor。该变更不增加 Broker 启动命令、端口、卷或运行入口；默认 `/bin/false`，真实构建仍需独立确认，且不代表启动准入。

## 2026-12-08 · Sparkplug Buildx 元数据缺省兼容

构建报告按已核验基础存储模式处理配置摘要：传统存储必需；containerd 模式可因 Buildx prefer-image-digest 或索引导出合法缺省，报告 imageConfigDigest=null，仍须核对同次目标摘要、描述符及实际本地 ID/Descriptor。若审核失败，仅输出固定脱敏字段原因并退出 1；不将成功的 Docker 构建命令等同完整候选验收，不关闭 provenance、不创建或启动 Broker 容器。实际构建仍使用原显式确认入口。

## 2026-12-08 · Sparkplug 候选真实构建证据

维护者 ae1d8507 实际构建成功，退出码 0，候选镜像 ID 为 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f；containerd 目标摘要与本地 ID 一致、配置摘要缺省、5 个基础层与 2 个新增层、15 项载荷、上下文回收成功。保留现有镜像，后续独立核对实际文件内容与运行边界；本轮测试类型警告修复不改变构建命令，不需要重建。构建不是 Broker 启动或生产准入，默认禁止启动策略不变。

## 2026-12-08 · Sparkplug 候选镜像只读内容核验

PR #284 已完成实际构建及最终零警告验收、合入 main c0b5d903。保留已构建候选 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，通过 `pnpm run sparkplug:broker:content --confirm-review-sparkplug-image-content` 使用既有本机 Docker 预检及固定 image inspect/save，核验 OCI 内容、七层和十五个文件后回收临时归档。无需重建、下载、拉取或扫描；不创建容器、不启动 Broker、不授予生产准入。正式 Windows 内容核验尚待执行，XSD、许可、扩展、隔离各自仍需验收。
