import { Module } from "@nestjs/common";
import { LocalGatewayReceiver } from "./local-gateway-receiver.js";

/** 仅供隔离实验应用显式导入；不注册控制器或自动启动任何进程。 */
@Module({
  providers: [{ provide: LocalGatewayReceiver, useFactory: () => new LocalGatewayReceiver() }],
  exports: [LocalGatewayReceiver],
})
export class LocalGatewayLabModule {}
