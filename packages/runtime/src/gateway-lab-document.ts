import {
  createSyntheticGatewayCatalog,
  GATEWAY_LAB_SCOPE,
  parseScadaDocument,
  SCADA_SCHEMA_VERSION,
} from "@adui/scada-core";
import type { ScadaDocument, ScadaNode } from "@adui/scada-core";

function node(
  id: string,
  type: string,
  x: number,
  y: number,
  width: number,
  height: number,
  props: ScadaNode["props"] = {},
  bindings: ScadaNode["bindings"] = {},
): ScadaNode {
  return {
    id,
    type,
    symbolVersion: "1",
    transform: { x, y, width, height, rotation: 0 },
    props,
    bindings,
    rules: [],
  };
}

/** 每次返回独立的固定模拟工程，不导入、保存或绑定用户工程。 */
export function createGatewayLabDocument(): ScadaDocument {
  return parseScadaDocument({
    schemaVersion: SCADA_SCHEMA_VERSION,
    projectId: GATEWAY_LAB_SCOPE.projectId,
    projectName: "独立网关模拟实验",
    tags: createSyntheticGatewayCatalog().snapshot(),
    pages: [
      {
        id: "gateway-overview",
        name: "模拟网关只读监控",
        size: { width: 960, height: 540 },
        nodes: [
          node("title", "label", 48, 30, 864, 44, { text: "独立合成网关 · 非现场控制" }),
          node("tank", "tank", 110, 130, 180, 280, {}, { level: { tagId: "lab.gateway.level" } }),
          node("pipe", "pipe", 292, 280, 300, 24),
          node(
            "pump",
            "pump",
            592,
            220,
            150,
            150,
            {},
            { running: { tagId: "lab.gateway.running" } },
          ),
          node(
            "level",
            "label",
            48,
            436,
            300,
            36,
            { text: "模拟液位", unit: "%" },
            { value: { tagId: "lab.gateway.level" } },
          ),
          node(
            "running",
            "label",
            490,
            400,
            420,
            36,
            { text: "模拟运行" },
            { value: { tagId: "lab.gateway.running" } },
          ),
          node(
            "status",
            "label",
            490,
            446,
            420,
            36,
            { text: "模拟状态" },
            { value: { tagId: "lab.gateway.status" } },
          ),
        ],
      },
    ],
  });
}
