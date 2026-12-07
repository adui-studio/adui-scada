import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import {
  gatewayTrustPlanFailure,
  reviewGatewayTrustPlanInputs,
} from "./gateway-trust-plan-review.mjs";

let stage = "ROOT";
try {
  const root = realpathSync(resolve(import.meta.dirname, ".."));
  const report = reviewGatewayTrustPlanInputs(root, process.argv.slice(2), (nextStage) => {
    stage = nextStage;
  });
  console.log("可信采集离线规划输入复核通过", JSON.stringify(report));
} catch (error) {
  console.error(
    "可信采集离线规划输入复核失败；请保留原始证据",
    JSON.stringify(gatewayTrustPlanFailure(stage, error)),
  );
  process.exitCode = 1;
}
