import {
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Req,
  ServiceUnavailableException,
} from "@nestjs/common";
import { OidcProviderDiscoveryService } from "../auth/oidc-provider-discovery.service.js";
import { Prisma8Service } from "../database/prisma8.service.js";

/** 仅容器回环可检查低权限业务连接和固定身份提供方，不公开连接身份。 */
@Controller("health")
export class DockerBusinessReadinessController {
  constructor(
    @Inject(Prisma8Service) private readonly database: Prisma8Service,
    @Inject(OidcProviderDiscoveryService) private readonly discovery: OidcProviderDiscoveryService,
  ) {}

  @Get("database")
  @Header("Cache-Control", "no-store")
  async check(@Req() request: { readonly socket: { readonly remoteAddress: string | undefined } }) {
    const address = request.socket.remoteAddress;
    if (address !== "127.0.0.1" && address !== "::ffff:127.0.0.1" && address !== "::1") {
      throw new NotFoundException("业务就绪探针仅供容器内部使用");
    }
    try {
      this.database.assertWritable();
      await this.database.readTransaction(() => Promise.resolve(undefined));
      await this.discovery.getConfiguration();
      return { status: "ok", mode: "docker-business" } as const;
    } catch {
      throw new ServiceUnavailableException("低权限业务数据库或身份提供方未就绪");
    }
  }
}
