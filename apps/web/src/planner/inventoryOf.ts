import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import type { PartId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import type { InventoryBin } from "./InventoryList";
import { CATALOG, planViews } from "./plannerStore";

/** The number of colors for bins in the style sheets. */
const TONES = 4;

/** The bins that the project can use, with the number that is left. */
export const inventoryOf = (project: Project): readonly InventoryBin[] => {
  const { parts } = projectCatalog(project, CATALOG);
  return planViews.partUsage(project).flatMap(({ partId, left }, index) => {
    const part = findPartById(parts, partId);
    return part?.kind === "container"
      ? [
          {
            partId,
            left,
            name: part.name,
            size: { width: part.size.width, depth: part.size.depth },
            tone: index % TONES,
          },
        ]
      : [];
  });
};

/** The color of a type of bin, the same in the drawer and in the inventory. */
export const toneIn =
  (inventory: readonly InventoryBin[]) =>
  ({ partId }: { readonly partId: PartId | null }): number =>
    inventory.find((item) => item.partId === partId)?.tone ?? 0;
