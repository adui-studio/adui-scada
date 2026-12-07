import { definePrismaConfig } from "prisma/config";
import { defineConfig as definePostgresConfig } from "@prisma/orm-postgres/config";

// 独立离线发射配置，绝不读取数据库连接或根环境文件。
const run = process.env.SCADA_GATEWAY_CONTRACT_RUN;
const mode = process.env.SCADA_GATEWAY_CONTRACT_MODE;
if (
  !run ||
  !/^gateway-trust-contract-[a-zA-Z0-9]{6}$/u.test(run) ||
  (mode !== "baseline" && mode !== "candidate")
) {
  throw new Error("可信采集契约只允许固定离线工作目录");
}

const directory = `../../.artifacts/${run}/${mode}`;
export default definePrismaConfig({
  parent: false,
  skills: { agents: ["agents"], check: true },
  orm: definePostgresConfig({
    contract: directory + "/contract.prisma",
    output: directory,
  }),
});
