import { Test } from "@nestjs/testing";
import { expect, test } from "vite-plus/test";
import { LocalGatewayLabModule } from "./local-gateway-lab.module.js";
import { LOCAL_GATEWAY_SCOPE, LocalGatewayReceiver } from "./local-gateway-receiver.js";

test("隔离网关模块可装配并在关闭上下文后撤销接收", async () => {
  const module = await Test.createTestingModule({ imports: [LocalGatewayLabModule] }).compile();
  await module.init();
  const receiver = module.get(LocalGatewayReceiver);
  const channel = receiver.open(LOCAL_GATEWAY_SCOPE);
  try {
    expect(receiver.snapshot(LOCAL_GATEWAY_SCOPE).change.values).toEqual([]);
    expect(receiver.snapshot(LOCAL_GATEWAY_SCOPE).machineIdentityAuthenticated).toBe(false);
  } finally {
    await module.close();
  }
  expect(channel.push(new Uint8Array())).toBe(false);
  expect(() => receiver.open(LOCAL_GATEWAY_SCOPE)).toThrow("网关实验接收已停止或容量耗尽");
});
