import { findPackById } from "@storagemaxxing/catalog/catalogLookup";
import type { PartId, PlacedPartId } from "@storagemaxxing/domain/Ids";
import type { InventoryItem } from "@storagemaxxing/domain/Inventory";
import type { Pack } from "@storagemaxxing/domain/Pack";
import {
  listPartCounts,
  type PartCount,
} from "@storagemaxxing/domain/PartCounts";
import type { Project } from "@storagemaxxing/domain/Project";
import type { System } from "@storagemaxxing/domain/System";

/** Where the project gets one placed part that is in the inventory. */
export type PartSource =
  | { readonly kind: "owned" }
  | { readonly kind: "pack"; readonly packId: Pack["id"] }
  /** The user buys it one at a time. */
  | { readonly kind: "single" }
  /** The project has more placed parts than the inventory count. */
  | { readonly kind: "missing" };

export type PackPurchase = { readonly pack: Pack; readonly count: number };

export type Purchases = {
  /** The complete packs that the full project needs, in inventory order. */
  readonly packs: readonly PackPurchase[];
  /** A placed part that is not in the inventory has no source. */
  readonly sources: ReadonlyMap<PlacedPartId, PartSource>;
};

/** One item, or the items of one type, with what one of it contains. */
type Supply = {
  readonly source: PartSource;
  readonly pack?: Pack;
  readonly contents: Pack["contents"];
  readonly count: number;
};

const toSupply = (
  { type, count, owned }: InventoryItem,
  systems: readonly System[],
): Supply => {
  const pack =
    type.kind === "pack" ? findPackById(systems, type.packId) : undefined;
  const bought: PartSource =
    type.kind === "pack"
      ? { kind: "pack", packId: type.packId }
      : { kind: "single" };
  return {
    source: owned ? { kind: "owned" } : bought,
    pack,
    contents:
      type.kind === "part"
        ? [{ partId: type.partId, count: 1 }]
        : (pack?.contents ?? []),
    count,
  };
};

const piecesIn = (supply: Supply, partId: PartId): number =>
  supply.count *
  (supply.contents.find((content) => content.partId === partId)?.count ?? 0);

const totalPieces = (supplies: readonly Supply[], partId: PartId): number =>
  supplies.reduce((total, supply) => total + piecesIn(supply, partId), 0);

/** Two items for the same pack are one purchase. */
const mergePacks = (supplies: readonly Supply[]): readonly Supply[] =>
  [
    ...Map.groupBy(supplies, ({ pack, contents }) =>
      pack === undefined ? contents : pack.id,
    ).values(),
  ].flatMap(([first, ...rest]) =>
    first === undefined
      ? []
      : [
          {
            ...first,
            count: rest.reduce((sum, { count }) => sum + count, first.count),
          },
        ],
  );

/**
 * Lower each count to what the other supplies do not give, from the last to
 * the first. The first supply of the inventory thus has priority. No count of
 * the result can be lower, but it is not a search for the lowest cost.
 */
const leaveOutExtra = (
  supplies: readonly Supply[],
  demand: (partId: PartId) => number,
): readonly Supply[] =>
  supplies.reduceRight<readonly Supply[]>((current, supply) => {
    const others = current.filter((other) => other !== supply);
    const count = Math.max(
      0,
      ...supply.contents.map((content) =>
        Math.ceil(
          (demand(content.partId) - totalPieces(others, content.partId)) /
            content.count,
        ),
      ),
    );
    return current.map((other) =>
      other === supply ? { ...supply, count } : other,
    );
  }, supplies);

const placedIds = ({ spaces }: Project, partId: PartId) =>
  spaces.flatMap(({ layout }) =>
    layout.placedParts
      .filter((item) => item.kind === "catalog" && item.partId === partId)
      .map((item) => item.id),
  );

/** Use the supplies in their order for the placed parts in project order. */
const sourcesOf = (
  project: Project,
  { partId, used }: PartCount,
  supplies: readonly Supply[],
): readonly (readonly [PlacedPartId, PartSource])[] => {
  const pieces = supplies.flatMap((supply) =>
    Array.from(
      { length: Math.min(used, piecesIn(supply, partId)) },
      () => supply.source,
    ),
  );
  return placedIds(project, partId).map((id, index) => [
    id,
    pieces[index] ?? { kind: "missing" },
  ]);
};

/**
 * What the full project buys for its inventory. The parts that the user has
 * come first. A pack that no placed part needs is not a purchase.
 */
export const listPurchases = (
  project: Project,
  systems: readonly System[],
): Purchases => {
  const supplies = project.inventory.map((item) => toSupply(item, systems));
  const owned = supplies.filter(({ source }) => source.kind === "owned");
  const counts = listPartCounts(project, systems);
  const demands = new Map(
    counts.map(({ partId, used, missing }) => [
      partId,
      used - missing - totalPieces(owned, partId),
    ]),
  );
  const bought = leaveOutExtra(
    mergePacks(supplies.filter(({ source }) => source.kind !== "owned")),
    (partId) => demands.get(partId) ?? 0,
  );
  return {
    packs: bought.flatMap(({ pack, count }) =>
      pack === undefined || count === 0 ? [] : [{ pack, count }],
    ),
    sources: new Map(
      counts.flatMap((count) =>
        sourcesOf(project, count, [...owned, ...bought]),
      ),
    ),
  };
};
