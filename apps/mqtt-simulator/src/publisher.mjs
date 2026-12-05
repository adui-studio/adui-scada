import { randomUUID } from "node:crypto";
import { connect } from "mqtt";
import { createMqttPublisherConnection } from "./fixture.mjs";
import { runMqttPublisherSession } from "./publisher-session.mjs";

/** 独立模拟发布进程：只允许固定实验端点，不对外暴露 SDK 客户端。 */
export async function runMqttLabPublisher(profile, password, signal) {
  if (signal.aborted) return;
  const sessionId = randomUUID();
  const { url, options } = createMqttPublisherConnection(profile, password, sessionId);
  const client = connect(url, options);
  await runMqttPublisherSession(client, sessionId, signal);
}
