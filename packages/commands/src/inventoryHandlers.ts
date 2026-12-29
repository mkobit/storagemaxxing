import {
  findPackById,
  findPartById,
} from "@storagemaxxing/catalog/catalogLookup";
import { inventoryItemId as toInventoryItemId } from "@storagemaxxing/domain/Ids";
import type { InventoryType } from "@storagemaxxing/domain/Inventory";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import { failure, unknownTarget, type PlanFailure } from "./PlanFailure";

const refuseType = (
  type: InventoryType,
  { parts, systems }: FillCatalog,
): PlanFailure | null => {
  if (type.kind === "part") {
    return findPartById(parts, type.partId) === undefined
      ? failure({ reason: "unknown-part", partId: type.partId })
      : null;
  }
  return findPackById(systems, type.packId) === undefined
    ? failure({ reason: "unknown-pack", packId: type.packId })
    : null;
};

export const inventoryHandlers: Pick<
  CommandHandlers,
  "addInventoryItem" | "changeInventoryItem" | "removeInventoryItem"
> = {
  addInventoryItem: (project, command, { catalog, newIds }) => {
    const { type, count, owned } = command;
    return (
      refuseType(type, catalog) ??
      draftOf({
        ...project,
        inventory: [
          ...project.inventory,
          { id: toInventoryItemId(newIds(1)[0]), type, count, owned },
        ],
      })
    );
  },

  changeInventoryItem: (project, { inventoryItemId, count, owned }) =>
    project.inventory.some((item) => item.id === inventoryItemId)
      ? draftOf({
          ...project,
          inventory: project.inventory.map((item) =>
            item.id === inventoryItemId
              ? {
                  ...item,
                  count: count ?? item.count,
                  owned: owned ?? item.owned,
                }
              : item,
          ),
        })
      : unknownTarget("inventoryItem", inventoryItemId),

  /** The placed parts stay. The limit is then the sum of the other items. */
  removeInventoryItem: (project, { inventoryItemId }) =>
    project.inventory.some((item) => item.id === inventoryItemId)
      ? draftOf({
          ...project,
          inventory: project.inventory.filter(
            (item) => item.id !== inventoryItemId,
          ),
        })
      : unknownTarget("inventoryItem", inventoryItemId),
};
