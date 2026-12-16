import { parseGatewayTrustDualRetirementRequest } from "./gateway-trust-db-dual-retirement-runner.mjs";

// 仅 §11.8.100 已取证的保留现场，不接受名称接管、替换 ID 或任意资源参数。
const originalExpected = Object.freeze({
  databaseId: "52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286",
  toolId: "6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c",
  networkId: "e9a26f58e47107c3c08b33a218849821c2d4b0c354de40f2d0cc9d24a9c1ea1e",
  startedAt: "2026-12-13T23:52:51.472839974Z",
  pid: 12449,
});

// 仅 §11.8.109 已取证的新一代失败探针现场；不能由参数覆盖任何资源身份。
const failedExpected = Object.freeze({
  databaseId: "c28f760b98b2270fd4ae7bdd24a3c3e0784841838d39135599a34dcf9b1e63a1",
  toolId: "cf04ad81f7804423e297816d7312ab22ac1723bedf3d57a6ec00c24b8dcd7ceb",
  networkId: "aad85fe56e1d55096e19ee31f7d05ae03f775167f39662f06b0017c6cfcde43d",
  startedAt: "2026-12-14T01:16:33.22121972Z",
  pid: 84752,
  failedProbe: Object.freeze({
    creationId: "9f3d86cade2754b9f4718a2f03d0fcc6",
    volumeCreatedAt: "2026-12-14T01:15:55Z",
    toolStartedAt: "2026-12-14T01:16:56.112132359Z",
    toolFinishedAt: "2026-12-14T01:16:58.712467319Z",
    buildReportDigest: "sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f",
  }),
});

// 仅 §11.8.115 已独立取证的 E-296 复验失败现场；不复用已退役代次。
const recheckExpected = Object.freeze({
  databaseId: "d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79",
  toolId: "4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee",
  networkId: "cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937",
  startedAt: "2026-12-14T02:17:35.135001375Z",
  pid: 32857,
  failedProbe: Object.freeze({
    creationId: "760f6b1a45312ec4ba831ea2ac9e2441",
    volumeCreatedAt: "2026-12-14T02:16:55Z",
    toolStartedAt: "2026-12-14T02:17:59.042151947Z",
    toolFinishedAt: "2026-12-14T02:18:01.606758376Z",
    buildReportDigest: "sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f",
  }),
});

// 仅 §11.8.122 已取证的 HostConfig 比较失败现场；不得替换旧代次或独立复现容器。
const hostConfigExpected = Object.freeze({
  databaseId: "ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9",
  toolId: "d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544",
  networkId: "15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c",
  startedAt: "2026-12-14T03:15:00.441736873Z",
  pid: 77550,
  failedProbe: Object.freeze({
    creationId: "0b5c1577b9e24bbf852462c166380c09",
    volumeCreatedAt: "2026-12-14T03:14:24Z",
    toolStartedAt: "2026-12-14T03:15:22.425370535Z",
    toolFinishedAt: "2026-12-14T03:15:24.728086839Z",
    buildReportDigest: "sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f",
  }),
});

/**
 * 固定入口只允许选择已取证代次和固定操作，不接受任意资源、标签或摘要替换身份。
 * 选择不授权任何操作；实际停止和退役仍由同一现场重新计算独立用途摘要。
 * @param {readonly string[]} rawArgs 固定入口参数。
 * @returns {{args: readonly string[], disposition: "never-started", expected: typeof originalExpected} | {args: readonly string[], disposition: "failed-probe", expected: typeof failedExpected | typeof recheckExpected | typeof hostConfigExpected}} 固定处置目标。
 */
export function selectGatewayTrustDualRetirementTarget(rawArgs) {
  const selector = rawArgs[0];
  if (
    selector === "--failed-probe" ||
    selector === "--failed-probe-recheck" ||
    selector === "--failed-probe-hostconfig"
  ) {
    const expected =
      selector === "--failed-probe"
        ? failedExpected
        : selector === "--failed-probe-recheck"
          ? recheckExpected
          : hostConfigExpected;
    const args = rawArgs.slice(1);
    parseGatewayTrustDualRetirementRequest(args, "failed-probe");
    return { args, disposition: "failed-probe", expected };
  }
  parseGatewayTrustDualRetirementRequest(rawArgs, "never-started");
  return { args: rawArgs, disposition: "never-started", expected: originalExpected };
}
