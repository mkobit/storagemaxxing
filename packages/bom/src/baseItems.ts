import type { Grid } from "@storagemaxxing/catalog/Grid";
import {
  findBaseById,
  findGridById,
  findSystemById,
} from "@storagemaxxing/catalog/catalogLookup";
import type { HardwareRule } from "@storagemaxxing/domain/HardwareRule";
import type { Base, LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { BasePart } from "@storagemaxxing/domain/Part";
import type { PartLinks } from "@storagemaxxing/domain/PartLinks";
import type { Space } from "@storagemaxxing/domain/Planning";
import { mulUm } from "@storagemaxxing/geometry/Micrometres";
import type { BomCatalog } from "./BomCatalog";
import type { BomBaseNotice } from "./BomNotice";
import type { BomItem, BomPlateItem } from "./BomItem";
import type { BomContribution, IsListed } from "./contribution";
import { toBomLink, toBomPrice } from "./itemFacts";
import { splitIntoPlates, type BomPlateSize, type BomSeam } from "./plates";
import { unevaluatedRuleNotices } from "./ruleNotices";

type ResolvedBase = { readonly part: BasePart; readonly grid: Grid };

/** The catalog part and the grid of a base, or the reason why there is none. */
const resolveBase = (
  space: Space,
  { id, gridId, base }: LayoutGrid & { readonly base: Base },
  catalog: BomCatalog,
): ResolvedBase | BomBaseNotice => {
  const at = { spaceId: space.id, spaceName: space.name, layoutGridId: id };
  const { partId } = base;
  const grid = findGridById(catalog.grids, gridId);
  if (grid === undefined) return { ...at, kind: "unknownGrid", gridId };
  const part = findBaseById(catalog.parts, partId);
  if (part === undefined) return { ...at, kind: "unknownBase", partId };
  return part.gridId === grid.id
    ? { part, grid }
    : { ...at, kind: "baseGridMismatch", partId };
};

const plateItem = (
  { part, grid }: ResolvedBase,
  { long, short, count }: BomPlateSize,
  partLinks: PartLinks,
): BomPlateItem => ({
  kind: "plate",
  key: JSON.stringify(["plate", part.id, long, short]),
  name: part.name,
  count,
  // A catalog base has no size, so its price cannot apply to each size.
  price: { status: "unknown" },
  link: toBomLink(partLinks, part.id, part.links),
  partId: part.id,
  ...(part.sku === undefined ? {} : { sku: part.sku }),
  cells: { long, short },
  dimensions: {
    width: mulUm(grid.pitch, long),
    depth: mulUm(grid.pitch, short),
    height: part.thickness,
  },
  evidence: part.evidence,
});

type SeamRule = Extract<HardwareRule, { readonly kind: "seamConnector" }>;

const hardwareItem = (
  rule: SeamRule,
  seams: readonly BomSeam[],
  partLinks: PartLinks,
): BomItem => {
  const { item, perSeamCell, offset } = rule;
  return {
    kind: "hardware",
    key: JSON.stringify(["hardware", item.id]),
    name: item.name,
    count: seams.reduce(
      (sum, seam) =>
        sum + Math.max(0, perSeamCell * seam.cells + offset) * seam.count,
      0,
    ),
    price: toBomPrice(item.price),
    link: toBomLink(partLinks, item.id, item.links),
    partId: item.id,
  };
};

/**
 * Plates and seam hardware of the base of one grid. No base gives nothing. The
 * inventory can supply the plates, but not the hardware between them.
 */
export const baseContribution = (
  { space, isListed }: { readonly space: Space; readonly isListed: IsListed },
  { base, ...layoutGrid }: LayoutGrid,
  catalog: BomCatalog,
  partLinks: PartLinks,
): BomContribution => {
  if (base === undefined) return { items: [], notices: [] };
  const resolved = resolveBase(space, { ...layoutGrid, base }, catalog);
  if ("kind" in resolved) return { items: [], notices: [resolved] };

  const { part, grid } = resolved;
  const { plates, seams } = splitIntoPlates(
    { cells: layoutGrid.cells, base },
    grid.pitch,
  );
  const system = findSystemById(catalog.systems, part.systemId);
  const rules = [...part.hardware, ...(system?.hardware ?? [])];
  const seamRules = rules.filter((rule) => rule.kind === "seamConnector");
  return {
    items: [
      ...(isListed(base)
        ? plates.map((size) => plateItem(resolved, size, partLinks))
        : []),
      ...seamRules.map((rule) => hardwareItem(rule, seams, partLinks)),
    ],
    notices: [
      ...unevaluatedRuleNotices(
        { ownerKind: "part", ownerId: part.id },
        part.hardware.filter((rule) => rule.kind !== "seamConnector"),
      ),
      ...(system === undefined
        ? []
        : unevaluatedRuleNotices(
            { ownerKind: "system", ownerId: system.id },
            system.hardware.filter((rule) => rule.kind !== "seamConnector"),
          )),
    ],
  };
};
