import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  appendCasVersionInPage,
  armHeldCasResponseInPage,
  heldCasResponsePhaseInPage,
  releaseHeldCasResponseInPage,
  verifyLateCasAudit,
  createCasProjectInPage,
  describeDualOidcFailure,
  grantSecondSubject,
  identityInPage,
  parseDualOidcMode,
  parseDockerDualOidcMode,
  findDockerStudioProjectInPage,
  requireDockerProjectReadDeniedInPage,
  requireDockerCasDatabase,
  readCasProjectInPage,
  requireCasResult,
  requireDifferentSubjects,
  resolveDockerDualIdentity,
  verifyCasAudit,
} from "./test-oidc-dual-cas.mjs";

const origin = "https://127.0.0.1:15173";
const projectId = "b34-oidc-cas-00000000-0000-4000-8000-000000000001";
const first = { tenantId: "test-lab", subjectId: "test-a" };
const second = { tenantId: "test-lab", subjectId: "test-b" };
const csrf = "scada_csrf_" + "a".repeat(43);

void describe("真实双 Keycloak 主体 CAS 浏览器安全预检", () => {
  void it("默认只读，写入必须使用完整的本机 Lab 双重确认", () => {
    assert.deepEqual(parseDualOidcMode([]), { write: false });
    assert.deepEqual(parseDualOidcMode(["--run-cas", "--confirm-lab", "adui_scada"]), {
      write: true,
    });
    assert.deepEqual(parseDualOidcMode(["--run-late-response", "--confirm-lab", "adui_scada"]), {
      write: true,
      lateResponse: true,
    });
    for (const args of [
      ["--run-cas"],
      ["--run-cas", "--confirm-lab", "adui_scada_test"],
      ["--run-cas", "--confirm-lab", "adui_scada", "--force"],
      ["--run-late-response"],
      ["--run-late-response", "--confirm-lab", "adui_scada_test"],
      ["--run-late-response", "--confirm-lab", "adui_scada", "--force"],
    ]) {
      assert.throws(() => parseDualOidcMode(args), /只支持只读预检或显式确认的本机 CAS 验收/);
    }
  });

  void it("Docker 双主体仅接受只读或明确确认 CAS，拒绝不可信宿主环境", () => {
    assert.deepEqual(parseDockerDualOidcMode([], {}), { write: false });
    assert.deepEqual(parseDockerDualOidcMode(["--run-cas", "--confirm-lab", "adui_scada"], {}), {
      write: true,
    });
    assert.deepEqual(parseDockerDualOidcMode(["--verify-cross-tenant"], {}), {
      write: false,
      crossTenant: true,
    });
    for (const args of [
      ["--run-cas"],
      ["--verify-cross-tenant", "--confirm-lab", "adui_scada"],
      ["--verify-cross-tenant", "--run-cas"],
      ["--run-late-response", "--confirm-lab", "adui_scada"],
      ["--run-cas", "--confirm-lab", "other"],
      ["--run-cas", "--confirm-lab", "adui_scada", "--force"],
    ]) {
      assert.throws(() => parseDockerDualOidcMode(args, {}), /只支持只读或显式确认/);
    }
    for (const env of [{ NODE_ENV: "production" }, { NODE_TLS_REJECT_UNAUTHORIZED: "0" }]) {
      assert.throws(() => parseDockerDualOidcMode([], env), /必须保持可信 TLS/);
    }
  });

  void it("Docker 原工程必须为完整首页唯一四版专用夹具", async () => {
    const candidate = { projectId, headRevision: 4 };
    const runtime = {
      location: { origin },
      fetch: async () => Response.json([candidate, { projectId: "other", headRevision: 1 }]),
    };
    assert.equal(await findDockerStudioProjectInPage(origin, runtime), projectId);
    for (const projects of [
      [],
      [{ ...candidate, headRevision: 3 }],
      [candidate, candidate],
      Array.from({ length: 10 }, () => candidate),
    ]) {
      const invalid = { ...runtime, fetch: async () => Response.json(projects) };
      await assert.rejects(findDockerStudioProjectInPage(origin, invalid), /无法确认原四版/);
    }
    await assert.rejects(
      findDockerStudioProjectInPage("https://example.com", runtime),
      /无法确认原四版/,
    );
  });

  void it("另一活动主体必须收到三条真实 404，不能以未登录或服务故障代替", async () => {
    const paths = [];
    const runtime = {
      location: { origin },
      fetch: async (path, init) => {
        paths.push(path);
        assert.equal(init.method, "GET");
        assert.equal(init.credentials, "same-origin");
        assert.equal(init.redirect, "error");
        return new Response("敏感正文", { status: 404 });
      },
    };
    assert.equal(await requireDockerProjectReadDeniedInPage(origin, projectId, 4, runtime), true);
    const base = "/api/v1/projects/" + projectId;
    assert.deepEqual(paths, [base, base + "/versions?limit=10", base + "/versions/4"]);
    for (const status of [200, 401, 403, 409, 500]) {
      const invalid = { ...runtime, fetch: async () => new Response("敏感正文", { status }) };
      await assert.rejects(requireDockerProjectReadDeniedInPage(origin, projectId, 4, invalid), {
        name: "Error",
        message: "Docker 双主体专项未获得真实工程读取拒绝",
      });
    }
    await assert.rejects(
      requireDockerProjectReadDeniedInPage(origin, "other-project", 4, runtime),
      /未获得真实工程读取拒绝/,
    );
  });

  void it("Docker 授权事务须校验实际数据库集群及原生标记，拒绝错误目标", async () => {
    const systemIdentifier = "123456789";
    const queries = [];
    const client = {
      query: async (statement, values) => {
        queries.push({ statement, values });
        return { rows: [{ verified: 1 }] };
      },
    };
    await requireDockerCasDatabase(client, systemIdentifier);
    assert.equal(queries.length, 1);
    assert.equal(queries[0].values[1], systemIdentifier);
    assert.match(queries[0].values[0], /^[0-9a-f]{64}$/u);
    assert.match(queries[0].statement, /pg_control_system/);
    assert.match(queries[0].statement, /session_user = 'adui_scada'/);
    await assert.rejects(
      requireDockerCasDatabase({ query: async () => ({ rows: [] }) }, systemIdentifier),
      /数据库身份或标记不一致/,
    );
    await assert.rejects(requireDockerCasDatabase(client, "other"), /数据库身份或标记不一致/);
    assert.equal(queries.length, 1);
  });

  void it("拒绝相同主体、不同租户和非法的可信身份上下文", () => {
    assert.doesNotThrow(() => requireDifferentSubjects(first, second));
    assert.throws(
      () => requireDifferentSubjects(first, first),
      /两次登录映射到同一本地主体，第二个浏览器须使用另一位已预绑定的测试用户/,
    );
    assert.throws(
      () => requireDifferentSubjects(first, { ...second, tenantId: "other" }),
      /两次登录所属租户不一致，请核对第二位测试用户的本机身份预绑定/,
    );
    assert.throws(
      () => requireDifferentSubjects(first, { ...second, subjectId: "不可信" }),
      /真实身份响应格式不正确/,
    );
  });

  void it("Docker 同租户不同主体保留原写入确认且不能冒充跨租户通过", () => {
    assert.deepEqual(resolveDockerDualIdentity(first, second, second, { write: true }), {
      write: true,
      crossTenant: false,
    });
    assert.deepEqual(resolveDockerDualIdentity(first, second, second, { write: false }), {
      write: false,
      crossTenant: false,
    });
    assert.throws(
      () => resolveDockerDualIdentity(first, second, second, { write: false, crossTenant: true }),
      /必须使用两个不同租户/,
    );
    assert.throws(
      () => resolveDockerDualIdentity(first, first, first, { write: true }),
      /映射到同一本地主体/,
    );
  });

  void it("真实不同租户即使已确认 CAS 也只能进入只读隔离验收", () => {
    const other = { ...second, tenantId: "other" };
    for (const mode of [{ write: true }, { write: false }, { write: false, crossTenant: true }]) {
      assert.deepEqual(resolveDockerDualIdentity(first, other, other, mode), {
        write: false,
        crossTenant: true,
      });
    }
    const sameSubjectName = { ...first, tenantId: "other" };
    assert.deepEqual(
      resolveDockerDualIdentity(first, sameSubjectName, sameSubjectName, { write: true }),
      {
        write: false,
        crossTenant: true,
      },
    );
  });

  void it("Docker 优先区分第二主体跨端会话漂移和真实租户差异且不回显身份", () => {
    const other = { ...second, tenantId: "private-other" };
    assert.throws(
      () => resolveDockerDualIdentity(first, second, other, { write: true }),
      (error) =>
        error instanceof Error &&
        error.message === "Docker 双主体专项另一主体的跨端会话不一致" &&
        describeDualOidcFailure(error) === error.message &&
        !("actual" in error) &&
        !("expected" in error),
    );
    assert.throws(
      () =>
        resolveDockerDualIdentity(
          first,
          second,
          { ...second, subjectId: "test-c" },
          { write: true },
        ),
      /另一主体的跨端会话不一致/,
    );
    assert.throws(
      () => resolveDockerDualIdentity(first, null, other, { write: true }),
      /真实身份响应格式不正确/,
    );
  });

  void it("只能接受恰好一个 HTTP 201、一个 HTTP 409 与合法成功摘要", () => {
    const hash = "b".repeat(64);
    assert.deepEqual(
      requireCasResult([{ status: 409 }, { status: 201, revision: 2, contentHash: hash }]),
      { winnerIndex: 1, contentHash: hash },
    );
    assert.throws(
      () => requireCasResult([{ status: 201 }, { status: 201 }]),
      /结果不是一次 201 与一次 409/,
    );
    assert.throws(
      () => requireCasResult([{ status: 201, revision: 2, contentHash: "bad" }, { status: 409 }]),
      /事务历史或审计不一致/,
    );
  });

  void it("身份只从同源真实 BFF 读取，不跨 Origin 读取或公开 Cookie", async () => {
    const runtime = {
      location: { origin },
      fetch: async (path, options) => {
        assert.equal(path, "/api/v1/auth/me");
        assert.equal(options.method, "GET");
        assert.equal(options.credentials, "same-origin");
        return { status: 200, json: async () => ({ authenticated: true, principal: first }) };
      },
    };
    assert.deepEqual(await identityInPage(origin, runtime), first);
    assert.equal(await identityInPage("https://127.0.0.1:15174", runtime), null);
  });

  void it("工程准备仅允许专用前缀，缺少 CSRF 或跨 Origin 时零写入", async () => {
    let writes = 0;
    const runtime = {
      location: { origin },
      document: { cookie: "" },
      fetch: async () => {
        writes += 1;
        throw new Error("不可访问");
      },
    };
    await assert.rejects(
      createCasProjectInPage("https://127.0.0.1:15174", projectId, runtime),
      /禁止修改其他工程/,
    );
    await assert.rejects(
      createCasProjectInPage(origin, "production-project", runtime),
      /禁止修改其他工程/,
    );
    await assert.rejects(
      createCasProjectInPage(origin, projectId, runtime),
      /缺少有效 CSRF Cookie/,
    );
    assert.equal(writes, 0);
  });

  void it("专用工程通过正式同源 POST 新建空白 0.3.0 文档且不触碰已有工程", async () => {
    const runtime = {
      location: { origin },
      document: { cookie: "__Host-adui-scada-csrf=" + csrf },
      fetch: async (path, options) => {
        assert.equal(path, "/api/v1/projects");
        assert.equal(options.method, "POST");
        assert.equal(options.credentials, "same-origin");
        assert.equal(options.headers["X-SCADA-CSRF"], csrf);
        const value = JSON.parse(options.body);
        assert.equal(value.document.projectId, projectId);
        assert.equal(value.document.schemaVersion, "0.3.0");
        assert.deepEqual(value.document.tags, []);
        assert.equal(value.document.pages.length, 1);
        assert.deepEqual(value.document.pages[0].nodes, []);
        return { status: 201, json: async () => ({ projectId, headRevision: 1 }) };
      },
    };
    assert.equal(await createCasProjectInPage(origin, projectId, runtime), true);
  });

  void it("两会话只能从同源读取限定测试工程首版，拒绝无效快照", async () => {
    const runtime = {
      location: { origin },
      fetch: async (_, options) => {
        assert.equal(options.method, "GET");
        return {
          status: 200,
          json: async () => ({
            projectId,
            revision: 1,
            contentHash: "a".repeat(64),
            document: {
              schemaVersion: "0.3.0",
              projectId,
              tags: [],
              pages: [{ name: "双主体 CAS 验收", nodes: [] }],
            },
          }),
        };
      },
    };
    assert.deepEqual(await readCasProjectInPage(origin, projectId, 1, runtime), {
      revision: 1,
      contentHash: "a".repeat(64),
    });
    await assert.rejects(
      readCasProjectInPage("https://127.0.0.1:15174", projectId, 1, runtime),
      /首版契约不正确/,
    );
  });

  void it("浏览器 CAS 请求只携带当前会话 CSRF，失败不泄漏响应正文", async () => {
    const runtime = {
      location: { origin },
      document: { cookie: "__Host-adui-scada-csrf=" + csrf },
      fetch: async (path, options) => {
        assert.equal(path, "/api/v1/projects/" + projectId + "/versions");
        assert.equal(options.headers["X-SCADA-CSRF"], csrf);
        assert.equal(JSON.parse(options.body).expectedRevision, 1);
        return { status: 409, json: async () => ({ secret: "不能带回 Node" }) };
      },
    };
    assert.deepEqual(await appendCasVersionInPage(origin, projectId, 1, runtime), { status: 409 });
  });

  void it("仅允许向新建空白工程授权第二主体的三项固定 ACL", async () => {
    const sql = [];
    const client = {
      query: async (statement, values) => {
        sql.push({ statement, values });
        if (statement.includes("FROM public.scada_projects")) {
          return { rows: [{ head_revision: "1" }] };
        }
        if (statement.includes("FROM public.scada_project_versions")) {
          return { rows: [{ created_by: first.subjectId }] };
        }
        if (statement.includes("FROM public.scada_identities")) {
          return { rows: [{ subject_id: first.subjectId }, { subject_id: second.subjectId }] };
        }
        if (statement.includes("FROM public.scada_project_grants")) {
          return {
            rows: ["project:read", "version:read", "version:append"].map((permission) => ({
              subject_id: first.subjectId,
              permission,
            })),
          };
        }
        return { rows: [] };
      },
    };
    await grantSecondSubject(client, projectId, first, second);
    const inserts = sql.filter((row) => row.statement.startsWith("INSERT"));
    assert.equal(inserts.length, 1);
    assert.deepEqual(inserts[0].values, [first.tenantId, projectId, second.subjectId]);
    assert.equal(sql.at(-1).statement, "COMMIT");
    await assert.rejects(
      grantSecondSubject(client, "existing-project", first, second),
      /专用工程 ACL 准备失败/,
    );
  });

  void it("Docker 专用授权在同一事务前后核验集群，漂移时只回滚不提交", async () => {
    const systemIdentifier = "123456789";
    for (const failAt of [0, 1, 2]) {
      const sql = [];
      let checks = 0;
      const client = {
        query: async (statement, values) => {
          sql.push({ statement, values });
          if (statement.includes("FROM prisma_contract.marker")) {
            checks += 1;
            return { rows: checks === failAt ? [] : [{ verified: 1 }] };
          }
          if (statement.includes("FROM public.scada_projects")) {
            return { rows: [{ head_revision: "1" }] };
          }
          if (statement.includes("FROM public.scada_project_versions")) {
            return { rows: [{ created_by: first.subjectId }] };
          }
          if (statement.includes("FROM public.scada_identities")) {
            return { rows: [{ subject_id: first.subjectId }, { subject_id: second.subjectId }] };
          }
          if (statement.includes("FROM public.scada_project_grants")) {
            return {
              rows: ["project:read", "version:read", "version:append"].map((permission) => ({
                subject_id: first.subjectId,
                permission,
              })),
            };
          }
          return { rows: [] };
        },
      };
      const operation = grantSecondSubject(client, projectId, first, second, systemIdentifier);
      if (failAt === 0) await operation;
      else await assert.rejects(operation, /专用工程 ACL 准备失败/);
      assert.equal(sql[0].statement, "BEGIN ISOLATION LEVEL SERIALIZABLE");
      assert.equal(sql.at(-1).statement, failAt === 0 ? "COMMIT" : "ROLLBACK");
      const inserts = sql.filter((row) => row.statement.startsWith("INSERT"));
      assert.equal(inserts.length, failAt === 1 ? 0 : 1);
      if (inserts.length) {
        assert.deepEqual(inserts[0].values, [first.tenantId, projectId, second.subjectId]);
      }
      assert.equal(checks, failAt === 1 ? 1 : 2);
    }
  });

  void it("真实数据库摘要和操作主体必须与 HTTP CAS 成功者一致", async () => {
    const hash = "e".repeat(64);
    const client = {
      query: async (statement) => {
        if (statement.includes("FROM public.scada_project_versions")) {
          return {
            rows: [
              { revision: "1", created_by: first.subjectId, content_hash: "a".repeat(64) },
              { revision: "2", created_by: second.subjectId, content_hash: hash },
            ],
          };
        }
        if (statement.includes("FROM public.scada_project_audit")) {
          return {
            rows: [
              { revision: "1", actor_id: first.subjectId },
              { revision: "2", actor_id: second.subjectId },
            ],
          };
        }
        return { rows: [{ head_revision: "2" }] };
      },
    };
    await verifyCasAudit(client, projectId, first, second, 1, hash);
    await assert.rejects(
      verifyCasAudit(client, projectId, first, second, 0, hash),
      /事务历史或审计不一致/,
    );
  });

  void it("未知浏览器异常与敏感字段必须统一脱敏", () => {
    const diagnostic = describeDualOidcFailure(new Error("secret_cookie=不允许进入终端"));
    assert.equal(diagnostic, "双身份 OIDC Lab 专项未通过，内部错误详情已脱敏");
    assert.equal(diagnostic.includes("secret_cookie"), false);
    const sameSubject = new Error(
      "两次登录映射到同一本地主体，第二个浏览器须使用另一位已预绑定的测试用户",
    );
    assert.equal(describeDualOidcFailure(sameSubject), sameSubject.message);
    const differentTenant = new Error(
      "两次登录所属租户不一致，请核对第二位测试用户的本机身份预绑定",
    );
    assert.equal(describeDualOidcFailure(differentTenant), differentTenant.message);
    for (const message of [
      "Docker 双主体专项第一主体的会话发生变化",
      "Docker 跨租户专项必须使用两个不同租户的已预绑定主体",
      "Docker 同租户 CAS 未执行：请使用与第一主体同租户的另一已预绑定用户，禁止覆盖已有绑定",
    ]) {
      assert.equal(describeDualOidcFailure(new Error(message)), message);
      assert.equal(
        describeDualOidcFailure(new Error(message + " secret_cookie=不允许进入终端")),
        "双身份 OIDC Lab 专项未通过，内部错误详情已脱敏",
      );
    }
  });

  void it("迟到响应模式只向本次随机专用工程发一次正式同源 POST", async () => {
    const calls = [];
    const response = new Response(JSON.stringify({ revision: 2, contentHash: "b".repeat(64) }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
    const runtime = {
      location: { origin },
      document: { cookie: "__Host-adui-scada-csrf=" + csrf },
      fetch: async (path, options) => {
        calls.push({ path, options });
        return response;
      },
    };
    assert.equal(armHeldCasResponseInPage(origin, projectId, runtime), true);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(heldCasResponsePhaseInPage(origin, projectId, runtime), "received");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].path, "/api/v1/projects/" + projectId + "/versions");
    assert.equal(calls[0].options.method, "POST");
    assert.equal(calls[0].options.credentials, "same-origin");
    assert.equal(calls[0].options.headers["X-SCADA-CSRF"], csrf);
    assert.equal(JSON.parse(calls[0].options.body).expectedRevision, 1);
    assert.deepEqual(await releaseHeldCasResponseInPage(origin, projectId, runtime), {
      status: 201,
      revision: 2,
      contentHash: "b".repeat(64),
    });
    assert.equal(heldCasResponsePhaseInPage(origin, projectId, runtime), "missing");
    assert.equal(calls.length, 1);
  });

  void it("迟到响应未完成、跨站、重复启动及缺少 CSRF 必须拒绝，不能额外发起写入", async () => {
    let writes = 0;
    let resolveResponse;
    const runtime = {
      location: { origin },
      document: { cookie: "__Host-adui-scada-csrf=" + csrf },
      fetch: () => {
        writes += 1;
        return new Promise((resolve) => {
          resolveResponse = resolve;
        });
      },
    };
    assert.throws(
      () => armHeldCasResponseInPage("https://127.0.0.1:15174", projectId, runtime),
      /请求状态不符合预期/,
    );
    assert.throws(
      () => armHeldCasResponseInPage(origin, "existing-project", runtime),
      /请求状态不符合预期/,
    );
    assert.equal(writes, 0);
    assert.equal(armHeldCasResponseInPage(origin, projectId, runtime), true);
    assert.equal(heldCasResponsePhaseInPage(origin, projectId, runtime), "pending");
    await assert.rejects(
      releaseHeldCasResponseInPage(origin, projectId, runtime),
      /请求状态不符合预期/,
    );
    assert.throws(() => armHeldCasResponseInPage(origin, projectId, runtime), /请求状态不符合预期/);
    assert.equal(writes, 1);
    resolveResponse(
      new Response(JSON.stringify({ revision: 2, contentHash: "a".repeat(64) }), {
        status: 201,
      }),
    );
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(heldCasResponsePhaseInPage(origin, projectId, runtime), "received");
    assert.equal((await releaseHeldCasResponseInPage(origin, projectId, runtime)).revision, 2);
    runtime.document.cookie = "";
    assert.throws(
      () => armHeldCasResponseInPage(origin, projectId, runtime),
      /缺少有效 CSRF Cookie/,
    );
    assert.equal(writes, 1);
  });

  void it("真实响应非 201 或签名摘要错误时不得释放为成功，不能泄漏响应正文", async () => {
    for (const response of [
      new Response(JSON.stringify({ secret: "sensitive" }), { status: 409 }),
      new Response(JSON.stringify({ revision: 2, contentHash: "wrong" }), { status: 201 }),
    ]) {
      const runtime = {
        location: { origin },
        document: { cookie: "__Host-adui-scada-csrf=" + csrf },
        fetch: async () => response,
      };
      armHeldCasResponseInPage(origin, projectId, runtime);
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(heldCasResponsePhaseInPage(origin, projectId, runtime), "failed");
      await assert.rejects(
        releaseHeldCasResponseInPage(origin, projectId, runtime),
        /请求状态不符合预期/,
      );
    }
  });

  void it("第二主体只能以修订号 2 追加到 3，旧主体修订号 2 返回 409", async () => {
    let writes = 0;
    const runtime = {
      location: { origin },
      document: { cookie: "__Host-adui-scada-csrf=" + csrf },
      fetch: async (_, options) => {
        writes += 1;
        assert.equal(JSON.parse(options.body).expectedRevision, 2);
        return { status: 409 };
      },
    };
    assert.deepEqual(await appendCasVersionInPage(origin, projectId, 2, runtime), { status: 409 });
    await assert.rejects(
      appendCasVersionInPage(origin, projectId, 3, runtime),
      /事务历史或审计不一致/,
    );
    await assert.rejects(
      appendCasVersionInPage(origin, "existing-project", 2, runtime),
      /事务历史或审计不一致/,
    );
    assert.equal(writes, 1);
  });

  void it("迟到成功回包与第三版必须逐项核对真实版本和审计，拒绝额外版本", async () => {
    const hash2 = "b".repeat(64);
    const hash3 = "c".repeat(64);
    const versions = [
      { revision: "1", created_by: first.subjectId, content_hash: "a".repeat(64) },
      { revision: "2", created_by: first.subjectId, content_hash: hash2 },
      { revision: "3", created_by: second.subjectId, content_hash: hash3 },
    ];
    const audits = [
      { revision: "1", actor_id: first.subjectId },
      { revision: "2", actor_id: first.subjectId },
      { revision: "3", actor_id: second.subjectId },
    ];
    const client = {
      query: async (sql, params) => {
        assert.deepEqual(params, [first.tenantId, projectId]);
        if (sql.includes("FROM public.scada_project_versions")) return { rows: versions };
        if (sql.includes("FROM public.scada_project_audit")) return { rows: audits };
        return { rows: [{ head_revision: "3" }] };
      },
    };
    await verifyLateCasAudit(client, projectId, first, second, hash2, hash3);
    versions.push({ revision: "4", created_by: first.subjectId, content_hash: hash3 });
    await assert.rejects(
      verifyLateCasAudit(client, projectId, first, second, hash2, hash3),
      /版本或审计不一致/,
    );
    versions.pop();
    audits[2].actor_id = first.subjectId;
    await assert.rejects(
      verifyLateCasAudit(client, projectId, first, second, hash2, hash3),
      /版本或审计不一致/,
    );
  });
});
