import {
  findPartById,
  findSystemById,
} from "@storagemaxxing/catalog/catalogLookup";
import type { PartLinks } from "@storagemaxxing/domain/PartLinks";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Space } from "@storagemaxxing/domain/Planning";
import { baseContribution } from "./baseItems";
import type { BomCatalog } from "./BomCatalog";
import type { BomNotice } from "./BomNotice";
import type { BomContribution, IsListed } from "./contribution";
import { placedPartItem } from "./placedPartItems";
import { unevaluatedRuleNotices } from "./ruleNotices";

/**
 * Rules of a placed part and of its system that no pass evaluates. A seam rule
 * of a system applies to plates, so the pass for the bases handles it.
 */
const placedPartNotices = (
  placedPart: PlacedPart,
  catalog: BomCatalog,
): readonly BomNotice[] => {
  if (placedPart.kind !== "catalog") return [];
  const part = findPartById(catalog.parts, placedPart.partId);
  if (part === undefined) return [];
  const system = findSystemById(catalog.systems, part.systemId);
  return [
    ...unevaluatedRuleNotices(
      { ownerKind: "part", ownerId: part.id },
      part.hardware,
    ),
    ...(system === undefined
      ? []
      : unevaluatedRuleNotices(
          { ownerKind: "system", ownerId: system.id },
          system.hardware.filter((rule) => rule.kind !== "seamConnector"),
        )),
  ];
};

const outOfScopeNotices = ({ id, name, layout }: Space): readonly BomNotice[] =>
  (["dividers", "cableRoutes"] as const)
    .filter((feature) => layout[feature].length > 0)
    .map((feature) => ({
      kind: "notCounted",
      feature,
      spaceId: id,
      spaceName: name,
    }));

export const spaceContribution = (
  space: Space,
  catalog: BomCatalog,
  partLinks: PartLinks,
  isListed: IsListed,
): BomContribution => {
  const bases = space.layout.grids.map((grid) =>
    baseContribution({ space, isListed }, grid, catalog, partLinks),
  );
  const { placedParts } = space.layout;
  return {
    items: [
      ...placedParts
        .filter(isListed)
        .map((p) => placedPartItem(p, catalog, partLinks)),
      ...bases.flatMap((c) => c.items),
    ],
    notices: [
      ...bases.flatMap((c) => c.notices),
      ...placedParts.flatMap((p) => placedPartNotices(p, catalog)),
      ...outOfScopeNotices(space),
    ],
  };
};
