import { TagDefinitionCatalog } from "../../../../../packages/core/src/tag-definition.ts";
import { MODBUS_GATEWAY_BINDINGS } from "./modbus-bindings.ts";

/** A9-05 固定实验目录；不把 Unit ID、寄存器地址或网络端点写入 Core。 */
export function createModbusLabCatalog(): TagDefinitionCatalog {
  return new TagDefinitionCatalog(
    MODBUS_GATEWAY_BINDINGS.map(({ tagId, displayName, dataType, unit, description }) => ({
      tagId,
      displayName,
      dataType,
      unit,
      description,
    })),
  );
}
