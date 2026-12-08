import { runSparkplugClientMain } from "../../../scripts/sparkplug-client-session.mjs";

await runSparkplugClientMain("edge", {
  async runEdge(password, mode, signal, observe) {
    const { runSparkplugEdgeLab } = await import("./sparkplug-edge.mjs");
    return runSparkplugEdgeLab(password, mode, signal, observe, "broker-docker");
  },
});
