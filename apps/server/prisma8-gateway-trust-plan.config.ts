import { definePrismaConfig } from "prisma/config";
import { defineConfig as definePostgresConfig } from "@prisma/orm-postgres/config";

// 仅供独立离线迁移图生成，不使用现有业务迁移目录或数据库连接。
const run = process.env.SCADA_GATEWAY_PLAN_RUN;
const mode = process.env.SCADA_GATEWAY_PLAN_MODE;
if (
  !run ||
  !/^gateway-trust-plan-[a-zA-Z0-9]{6}$/u.test(run) ||
  run.length !== "gateway-trust-plan-".length + 6 ||
  (mode !== "baseline" && mode !== "candidate")
) {
  throw new Error("可信采集迁移规划只允许独立离线目录");
}

const directory = `../../.artifacts/${run}`;
export default definePrismaConfig({
  parent: false,
  skills: { agents: ["agents"], check: true },
  orm: definePostgresConfig({
    contract: `${directory}/${mode}/contract.prisma`,
    output: `${directory}/${mode}`,
    migrations: { dir: `${directory}/migrations` },
  }),
});
