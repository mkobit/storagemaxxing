import { listScopeSpaces, type Project } from "@storagemaxxing/domain/Project";
import { placedPartLook } from "@storagemaxxing/domain/PartLook";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { DisplayUnit, Space } from "@storagemaxxing/domain/Planning";
import type { BomCatalog } from "./BomCatalog";
import type { BomNotice } from "./BomNotice";
import type { BomItem } from "./BomItem";
import type { BomScope } from "./BomScope";
import { mergeItems } from "./mergeItems";
import { packContribution } from "./packContribution";
import { listPurchases, type Purchases } from "./purchases";
import { spaceContribution } from "./spaceContribution";

/** What the user must buy or print. It is calculated and never saved. */
export type Bom = {
  readonly scope: BomScope;
  readonly displayUnit: DisplayUnit;
  readonly items: readonly BomItem[];
  /** When this is not empty, the items can be incomplete. */
  readonly notices: readonly BomNotice[];
};

const unique = (notices: readonly BomNotice[]): readonly BomNotice[] => [
  ...new Map(
    notices.map((notice) => [JSON.stringify(notice), notice]),
  ).values(),
];

/** Give each placed part the look of its type, so that its color counts. */
const withTypeLooks = (space: Space, { partLooks }: Project): Space => ({
  ...space,
  layout: {
    ...space.layout,
    placedParts: space.layout.placedParts.map((placedPart) => ({
      ...placedPart,
      ...placedPartLook(placedPart, partLooks),
    })),
  },
});

/** The user buys or prints it as one piece, and not in a pack. */
const isListed =
  ({ sources }: Purchases) =>
  ({ id }: PlacedPart): boolean =>
    (sources.get(id)?.kind ?? "single") === "single";

/** `catalog` includes the imported systems (see `projectCatalog`). */
export const calculateBom = (
  project: Project,
  catalog: BomCatalog,
  scope: BomScope,
): Bom => {
  const spaces = listScopeSpaces(project, scope);
  const purchases = listPurchases(project, catalog.systems);
  const contributions = [
    packContribution(project, spaces, catalog, purchases),
    ...spaces.map((space) =>
      spaceContribution(
        withTypeLooks(space, project),
        catalog,
        project.partLinks,
        isListed(purchases),
      ),
    ),
  ];
  return {
    scope,
    displayUnit: project.displayUnit,
    items: mergeItems(contributions.flatMap((c) => c.items)),
    notices: unique(contributions.flatMap((c) => c.notices)),
  };
};
