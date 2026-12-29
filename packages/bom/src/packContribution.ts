import {
  findPackById,
  findPartById,
} from "@storagemaxxing/catalog/catalogLookup";
import type { PartId } from "@storagemaxxing/domain/Ids";
import type { Pack } from "@storagemaxxing/domain/Pack";
import { listSpaceParts } from "@storagemaxxing/domain/PartCounts";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import type { BomCatalog } from "./BomCatalog";
import type { BomPackItem } from "./BomItem";
import type { BomNotice } from "./BomNotice";
import type { BomContribution } from "./contribution";
import { toBomPrice, toCatalogLink } from "./itemFacts";
import type { PackPurchase, PartSource, Purchases } from "./purchases";

/** The part of each placed part in `spaces` that has such a source. */
const partsFrom = (
  spaces: readonly Space[],
  { sources }: Purchases,
  matches: (source: PartSource) => boolean,
): readonly PartId[] =>
  spaces.flatMap((space) =>
    listSpaceParts(space).flatMap(({ id, partId }) => {
      const source = sources.get(id);
      return source !== undefined && matches(source) ? [partId] : [];
    }),
  );

const countOf = (partIds: readonly PartId[], partId: PartId): number =>
  partIds.filter((id) => id === partId).length;

const partName = ({ parts }: BomCatalog, partId: PartId): string =>
  findPartById(parts, partId)?.name ?? partId;

const isFrom =
  (packId: Pack["id"]) =>
  (source: PartSource): boolean =>
    source.kind === "pack" && source.packId === packId;

const packItem = (
  { pack, count }: PackPurchase,
  catalog: BomCatalog,
  used: {
    readonly project: readonly PartId[];
    readonly scope: readonly PartId[];
  },
): BomPackItem => ({
  kind: "pack",
  key: JSON.stringify(["pack", pack.id]),
  name: pack.name,
  count,
  price: toBomPrice(pack.price),
  link: toCatalogLink(pack.links),
  packId: pack.id,
  ...(pack.sku === undefined ? {} : { sku: pack.sku }),
  contents: pack.contents.map((content) => ({
    partId: content.partId,
    name: partName(catalog, content.partId),
    count: content.count * count,
    usedInScope: countOf(used.scope, content.partId),
    unused: content.count * count - countOf(used.project, content.partId),
  })),
});

const unknownPackNotices = (
  { inventory }: Project,
  { systems }: BomCatalog,
): readonly BomNotice[] =>
  inventory.flatMap(({ type }) =>
    type.kind === "pack" && findPackById(systems, type.packId) === undefined
      ? [{ kind: "unknownPack", packId: type.packId }]
      : [],
  );

/**
 * The packs that supply a part of `spaces`. Their count is for the full
 * project, because a store sells only complete packs.
 */
export const packContribution = (
  project: Project,
  spaces: readonly Space[],
  catalog: BomCatalog,
  purchases: Purchases,
): BomContribution => {
  const missing = partsFrom(spaces, purchases, (s) => s.kind === "missing");
  return {
    items: purchases.packs.flatMap((purchase) => {
      const matches = isFrom(purchase.pack.id);
      const scope = partsFrom(spaces, purchases, matches);
      return scope.length === 0
        ? []
        : [
            packItem(purchase, catalog, {
              project: partsFrom(project.spaces, purchases, matches),
              scope,
            }),
          ];
    }),
    notices: [
      ...unknownPackNotices(project, catalog),
      ...[...new Set(missing)].map((partId): BomNotice => ({
        kind: "aboveInventoryCount",
        partId,
        name: partName(catalog, partId),
        missing: countOf(missing, partId),
      })),
    ],
  };
};
