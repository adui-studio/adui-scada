import { randomBytes, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const confirmation = "--confirm-rollback-business-smoke";
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/u;

function requireMatch(condition) {
  if (!condition) throw new Error("原生低权限业务验证结果不一致");
}

/** 仅使用维护者明确审阅的现有活动主体，不自动创建或选择真实用户。 */
function parseArgs(args) {
  const tenantId = args[1]?.startsWith("--tenant=") ? args[1].slice(9) : "";
  const subjectId = args[2]?.startsWith("--subject=") ? args[2].slice(10) : "";
  requireMatch(
    args.length === 3 &&
      args[0] === confirmation &&
      idPattern.test(tenantId) &&
      idPattern.test(subjectId) &&
      process.env.NODE_ENV !== "production",
  );
  return Object.freeze({ tenantId, subjectId });
}

async function requireDenied(operation, ExpectedError) {
  try {
    await operation();
  } catch (error) {
    if (error instanceof ExpectedError) return;
    throw error;
  }
  throw new Error("原生低权限业务验证未拒绝越权或冲突操作");
}

let stage = "PARAMETERS";
try {
  const principal = parseArgs(process.argv.slice(2));
  stage = "START";
  await import("reflect-metadata");
  const { Prisma8Service, prisma8RuntimeStorageHash } =
    await import("./dist/database/prisma8.service.js");
  const { loadLocalBusinessConfig } = await import("./dist/database/docker-readonly-config.js");
  const { nativeTextTransaction } = await import("./dist/database/prisma8-text-transaction.js");
  const { Prisma8RuntimeProjectVersionStore } =
    await import("./dist/projects/prisma8-runtime-project-version-store.js");
  const { ProjectVersionAccessDeniedError, ProjectRevisionConflictError } =
    await import("./dist/projects/project-version-store.js");
  const { Prisma8RuntimeAuthSessionService } =
    await import("./dist/auth/prisma8-runtime-identity.service.js");
  const { createBlankStudioDocument } = await import("@adui/scada-core");
  const config = loadLocalBusinessConfig(prisma8RuntimeStorageHash);
  const service = new Prisma8Service(config);
  const projectId = "mvp-smoke-" + randomUUID();
  const other = { ...principal, subjectId: randomUUID() };
  const foreign = { ...principal, tenantId: "mvp-smoke-" + randomUUID() };
  const document = createBlankStudioDocument(projectId);
  const updated = { ...document, projectName: "本机业务验证第二版" };
  const rollback = new Error("主动回滚本机业务验证事务");
  let issued;
  try {
    await service.onModuleInit();
    stage = "TRANSACTION";
    try {
      await service.writeTransaction(async (tx) => {
        // 保留真实提供方的事务与连接身份边界；仓储共用本次回滚事务，不开启嵌套事务。
        const scoped = {
          assertWritable: () => service.assertWritable(),
          readTransaction: (operation) => operation(tx),
          writeTransaction: (operation) => operation(tx),
        };
        const projects = new Prisma8RuntimeProjectVersionStore(scoped);
        const sessions = new Prisma8RuntimeAuthSessionService(scoped);
        const created = await projects.create(principal, { document });
        requireMatch(created.projectId === projectId && created.headRevision === 1);
        const first = await projects.read(principal, projectId, 1);
        const second = await projects.append(principal, projectId, {
          expectedRevision: 1,
          document: updated,
        });
        const current = await projects.getProject(principal, projectId);
        const versions = await projects.listVersions(principal, projectId, { limit: 2 });
        requireMatch(
          current.headRevision === 2 &&
            second.revision === 2 &&
            isDeepStrictEqual(
              versions.map((item) => item.revision),
              [2, 1],
            ) &&
            (await projects.read(principal, projectId, 1)).contentHash === first.contentHash &&
            (await projects.read(principal, projectId, 2)).contentHash === second.contentHash &&
            second.document.projectName === updated.projectName,
        );
        await requireDenied(
          () => projects.append(principal, projectId, { expectedRevision: 1, document: updated }),
          ProjectRevisionConflictError,
        );
        for (const actor of [other, foreign]) {
          await requireDenied(
            () => projects.read(actor, projectId, 1),
            ProjectVersionAccessDeniedError,
          );
        }
        stage = "SESSION";
        issued = await sessions.issueForVerifiedSubject(principal);
        const authenticated = await sessions.authenticateCookieSession(
          issued.token,
          issued.csrfToken,
        );
        const rejected = await sessions.authenticateCookieSession(
          issued.token,
          "scada_csrf_" + randomBytes(32).toString("base64url"),
        );
        requireMatch(
          authenticated.authenticated &&
            authenticated.sessionId === issued.sessionId &&
            isDeepStrictEqual(authenticated.principal, principal) &&
            !rejected.authenticated &&
            rejected.reason === "csrf_rejected" &&
            (await sessions.revokeForVerifiedSubject(other, issued.sessionId)) === false &&
            (await sessions.revokeForVerifiedSubject(principal, issued.sessionId)) === true &&
            (await sessions.authenticateWithSession(issued.token)) === null,
        );
        throw rollback;
      });
      throw new Error("原生低权限业务验证未触发主动回滚");
    } catch (error) {
      if (error !== rollback) throw error;
    }
    stage = "ROLLBACK";
    requireMatch(issued !== undefined);
    const sessionId = issued.sessionId;
    await service.readTransaction(async (tx) => {
      const text = nativeTextTransaction(tx, "业务验证回滚证据无效");
      const rows = await text.queryText({ clean: "pg/text@1" })`SELECT (
        NOT EXISTS (SELECT 1 FROM public.scada_projects WHERE tenant_id = ${principal.tenantId} AND project_id = ${projectId})
        AND NOT EXISTS (SELECT 1 FROM public.scada_project_versions WHERE tenant_id = ${principal.tenantId} AND project_id = ${projectId})
        AND NOT EXISTS (SELECT 1 FROM public.scada_project_grants WHERE tenant_id = ${principal.tenantId} AND project_id = ${projectId})
        AND NOT EXISTS (SELECT 1 FROM public.scada_project_audit WHERE tenant_id = ${principal.tenantId} AND project_id = ${projectId})
        AND NOT EXISTS (SELECT 1 FROM public.scada_project_release_state WHERE tenant_id = ${principal.tenantId} AND project_id = ${projectId})
        AND NOT EXISTS (SELECT 1 FROM public.scada_auth_sessions WHERE session_id = ${sessionId}::uuid)
      )::text AS clean`;
      requireMatch(isDeepStrictEqual(rows, [{ clean: "true" }]));
    });
  } finally {
    // 任一阶段失败均关闭真实连接；关闭失败不得返回成功。
    const previous = stage;
    stage = "CLOSE";
    await service.onModuleDestroy();
    stage = previous;
  }
  process.stdout.write(
    JSON.stringify({
      status: "LOCAL_RUNTIME_BUSINESS_ROLLBACK_VERIFIED",
      projectVersionsVerified: true,
      revisionConflictVerified: true,
      projectAuthorizationVerified: true,
      cookieSessionVerified: true,
      rollbackVerified: true,
      providerClosed: true,
      businessDataCommitted: false,
      oidcLoginVerified: false,
      admissionPassed: false,
    }) + "\n",
  );
} catch {
  // 不回显主体、工程、令牌、连接串、SQL 或底层错误。
  process.stdout.write(
    JSON.stringify({ status: "LOCAL_RUNTIME_BUSINESS_SMOKE_FAILED", stage }) + "\n",
  );
  process.exitCode = 1;
}
