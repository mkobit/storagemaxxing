import type { PartId, PlacedPartId, SpaceId } from "./Ids";
import type { InventoryType } from "./Inventory";
import type { Pack } from "./Pack";
import type { Space } from "./Planning";
import type { Project } from "./Project";
import type { System } from "./System";

/** The inventory count of one part, and where the project uses it. */
export type PartCount = {
  readonly partId: PartId;
  /** The hard limit: the sum over the items and packs with this part. */
  readonly count: number;
  /**
   * The placed parts of all spaces, from the user and from fill. A base is one
   * part, with each number of plates.
   */
  readonly used: number;
  /** Never less than 0. These parts have no ID, position, or look. */
  readonly left: number;
  /** How many more are placed than the inventory has. `0` when it is met. */
  readonly missing: number;
  /** The spaces that use the part, in project order. */
  readonly spaces: readonly {
    readonly spaceId: SpaceId;
    readonly used: number;
  }[];
};

/** The placed catalog parts of a space and its bases, which all are parts. */
export const listSpaceParts = ({
  layout,
}: Space): readonly {
  readonly id: PlacedPartId;
  readonly partId: PartId;
}[] => [
  ...layout.placedParts.flatMap((item) =>
    item.kind === "catalog" ? [{ id: item.id, partId: item.partId }] : [],
  ),
  ...layout.grids.flatMap(({ base }) =>
    base === undefined ? [] : [{ id: base.id, partId: base.partId }],
  ),
];

const usedIn = (space: Space, partId: PartId): number =>
  listSpaceParts(space).filter((item) => item.partId === partId).length;

/** The number of one part in one item of this type. */
const contentsOf = (
  type: InventoryType,
  packs: ReadonlyMap<string, Pack>,
): Pack["contents"] =>
  type.kind === "part"
    ? [{ partId: type.partId, count: 1 }]
    : (packs.get(type.packId)?.contents ?? []);

/**
 * The count, used, and left number of each part that is in the inventory. A
 * part that is not in the list has no limit. `systems` has the built-in packs;
 * the imported systems of the project are always included.
 */
export const listPartCounts = (
  project: Project,
  systems: readonly System[],
): readonly PartCount[] => {
  const packs = new Map(
    [...systems, ...project.importedSystems].flatMap((system) =>
      system.packs.map((pack) => [pack.id, pack] as const),
    ),
  );
  const supplied = project.inventory.flatMap((item) =>
    contentsOf(item.type, packs).map(({ partId, count }) => ({
      partId,
      count: count * item.count,
    })),
  );
  return [...new Set(supplied.map((item) => item.partId))].map((partId) => {
    const count = supplied
      .filter((item) => item.partId === partId)
      .reduce((total, item) => total + item.count, 0);
    const spaces = project.spaces
      .map((space) => ({ spaceId: space.id, used: usedIn(space, partId) }))
      .filter((space) => space.used > 0);
    const used = spaces.reduce((total, space) => total + space.used, 0);
    return {
      partId,
      count,
      used,
      left: Math.max(0, count - used),
      missing: Math.max(0, used - count),
      spaces,
    };
  });
};
