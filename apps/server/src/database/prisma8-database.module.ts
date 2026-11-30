import { Module } from "@nestjs/common";
import {
  PRISMA8_RUNTIME_CONFIG,
  Prisma8Service,
  prisma8RuntimeStorageHash,
} from "./prisma8.service.js";
import {
  loadDockerBusinessConfig,
  loadDockerReadOnlyConfig,
  loadLocalBusinessConfig,
  resolveDockerBusinessMode,
  resolveDockerReadOnlyMode,
  resolveLocalBusinessMode,
} from "./docker-readonly-config.js";
import type { Prisma8RuntimeConfig } from "./prisma8-runtime-boundary.js";

/** 正式业务仓储统一导入此原生模块，禁止逐请求创建连接池。 */
@Module({
  providers: [
    {
      provide: PRISMA8_RUNTIME_CONFIG,
      useFactory: (): Prisma8RuntimeConfig => {
        if (resolveDockerBusinessMode(process.env)) {
          return loadDockerBusinessConfig(prisma8RuntimeStorageHash);
        }
        if (resolveLocalBusinessMode(process.env)) {
          return loadLocalBusinessConfig(prisma8RuntimeStorageHash);
        }
        if (resolveDockerReadOnlyMode(process.env)) {
          return loadDockerReadOnlyConfig(prisma8RuntimeStorageHash);
        }
        if (process.env.NODE_ENV === "production") {
          throw new Error("Prisma 8 正式部署连接边界尚未验收");
        }
        return { connectionString: process.env.SCADA_DATABASE_URL, readOnly: false };
      },
    },
    Prisma8Service,
  ],
  exports: [Prisma8Service],
})
export class Prisma8DatabaseModule {}
