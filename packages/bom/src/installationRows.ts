import type { Grid } from "@storagemaxxing/catalog/Grid";
import type { GridTile } from "@storagemaxxing/catalog/GridTile";
import type { HardwareRule } from "@storagemaxxing/catalog/HardwareRule";
import {
  findGridById,
  findGridTileById,
  findSystemById,
} from "@storagemaxxing/catalog/catalogLookup";
import type { GridInstallation } from "@storagemaxxing/domain/GridInstallation";
import type { PartLinks } from "@storagemaxxing/domain/PartLinks";
import type { Surface } from "@storagemaxxing/domain/Planning";
import { mulUm } from "@storagemaxxing/geometry/Micrometres";
import type { BomCatalog } from "./BomCatalog";
import type { BomTileNotice } from "./BomNotice";
import type { BomGridTileRow, BomRow } from "./BomRow";
import { toBomLink, toBomPrice } from "./itemFacts";
import { splitIntoTiles, type BomSeam, type BomTileSize } from "./tiling";
import { unevaluatedRuleNotices } from "./ruleNotices";
import type { BomContribution } from "./contribution";

type ResolvedTile = { readonly tile: GridTile; readonly grid: Grid };

/** The tile and grid of an installation, or the reason why there is none. */
const resolveTile = (
  surface: Surface,
  installation: GridInstallation,
  catalog: BomCatalog,
): ResolvedTile | BomTileNotice => {
  const at = {
    surfaceId: surface.id,
    surfaceName: surface.name,
    installationId: installation.id,
  };
  const { tilePartId, gridId } = installation;
  if (tilePartId === undefined) return { ...at, kind: "noTileSelected" };
  const grid = findGridById(catalog.grids, gridId);
  if (grid === undefined) return { ...at, kind: "unknownGrid", gridId };
  const tile = findGridTileById(catalog.gridTiles, tilePartId);
  if (tile === undefined) {
    return { ...at, kind: "unknownTile", partId: tilePartId };
  }
  return tile.gridId === grid.id
    ? { tile, grid }
    : { ...at, kind: "tileGridMismatch", partId: tilePartId };
};

const tileRow = (
  { tile, grid }: ResolvedTile,
  { long, short, count }: BomTileSize,
  partLinks: PartLinks,
): BomGridTileRow => ({
  kind: "gridTile",
  key: JSON.stringify(["gridTile", tile.id, long, short]),
  name: tile.name,
  count,
  // A catalog tile has no size, so its price cannot apply to each size.
  price: { status: "unknown" },
  link: toBomLink(partLinks, tile.id, tile.links),
  partId: tile.id,
  ...(tile.sku === undefined ? {} : { sku: tile.sku }),
  cells: { long, short },
  dimensions: {
    width: mulUm(grid.pitch, long),
    depth: mulUm(grid.pitch, short),
    height: tile.thickness,
  },
  evidence: tile.evidence,
});

type SeamRule = Extract<HardwareRule, { readonly kind: "seamConnector" }>;

const hardwareRow = (
  rule: SeamRule,
  seams: readonly BomSeam[],
  partLinks: PartLinks,
): BomRow => {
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

/** Tiles and seam hardware of one installation. */
export const installationContribution = (
  surface: Surface,
  installation: GridInstallation,
  catalog: BomCatalog,
  partLinks: PartLinks,
): BomContribution => {
  const resolved = resolveTile(surface, installation, catalog);
  if ("kind" in resolved) return { rows: [], notices: [resolved] };

  const { tile, grid } = resolved;
  const tiling = splitIntoTiles(
    installation.extent,
    installation.splitStrategy,
    grid.pitch,
  );
  const system = findSystemById(catalog.systems, tile.systemId);
  const rules = [...tile.hardware, ...(system?.hardware ?? [])];
  const seamRules = rules.filter((rule) => rule.kind === "seamConnector");
  return {
    rows: [
      ...tiling.tiles.map((size) => tileRow(resolved, size, partLinks)),
      ...seamRules.map((rule) => hardwareRow(rule, tiling.seams, partLinks)),
    ],
    notices: [
      ...(tiling.isIncomplete
        ? [
            {
              kind: "noWholeCells" as const,
              surfaceId: surface.id,
              surfaceName: surface.name,
              installationId: installation.id,
            },
          ]
        : []),
      ...unevaluatedRuleNotices(
        { ownerKind: "gridTile", ownerId: tile.id },
        tile.hardware.filter((rule) => rule.kind !== "seamConnector"),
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
