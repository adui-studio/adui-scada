import { connect } from "mqtt";
import { runSparkplugEdgeSession } from "./sparkplug-edge-session.mjs";

/** 内部固定 SDK 装配；不提供公开启动命令，真实 Broker 准入由后续实验编排负责。 */
export function runSparkplugEdgeLab(password, mode, signal, observe, profile = "broker-local") {
  return runSparkplugEdgeSession(password, mode, signal, observe, connect, profile);
}
