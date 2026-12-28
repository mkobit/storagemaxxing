import {
  findPartById,
  findSystemById,
} from "@storagemaxxing/catalog/catalogLookup";
import type { PartLinks } from "@storagemaxxing/domain/PartLinks";
import type { Placement } from "@storagemaxxing/domain/Placement";
import type { Surface } from "@storagemaxxing/domain/Planning";
import type { BomCatalog } from "./BomCatalog";
import type { BomNotice } from "./BomNotice";
import type { BomContribution } from "./contribution";
import { installationContribution } from "./installationRows";
import { placementRow } from "./placementRows";
import { unevaluatedRuleNotices } from "./ruleNotices";

/**
 * Rules of a placed part and of its system that no pass evaluates. A seam rule
 * of a system applies to tiles, so the installation pass handles it.
 */
const placementNotices = (
  placement: Placement,
  catalog: BomCatalog,
): readonly BomNotice[] => {
  if (placement.kind !== "catalog") return [];
  const part = findPartById(catalog.parts, placement.partId);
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

const outOfScopeNotices = ({
  id,
  name,
  layout,
}: Surface): readonly BomNotice[] =>
  (["dividers", "cableRoutes"] as const)
    .filter((feature) => layout[feature].length > 0)
    .map((feature) => ({
      kind: "notCounted",
      feature,
      surfaceId: id,
      surfaceName: name,
    }));

export const surfaceContribution = (
  surface: Surface,
  catalog: BomCatalog,
  partLinks: PartLinks,
): BomContribution => {
  const installations = surface.layout.gridInstallations.map((installation) =>
    installationContribution(surface, installation, catalog, partLinks),
  );
  const { placements } = surface.layout;
  return {
    rows: [
      ...placements.map((p) => placementRow(p, catalog, partLinks)),
      ...installations.flatMap((c) => c.rows),
    ],
    notices: [
      ...installations.flatMap((c) => c.notices),
      ...placements.flatMap((p) => placementNotices(p, catalog)),
      ...outOfScopeNotices(surface),
    ],
  };
};
