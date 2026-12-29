import { gridRects } from "@storagemaxxing/domain/gridFrame";
import type { PartId, SpaceId } from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import type { System } from "@storagemaxxing/domain/System";
import { boxesOverlap, toFillBox, type FillBox } from "./Boxes";
import type { FillCatalog } from "./FillInput";
import type { GridScene } from "./GridOptions";
import { gridNeedOf } from "./PlanGrid";
import { isGridKept } from "./SpaceModel";

/** A place that gets a base before each other place, if the count permits it. */
export type BaseClaim = {
  readonly spaceId: SpaceId;
  readonly basePartId: PartId;
  readonly boxes: readonly FillBox[];
};

const claimOf = (
  { id }: Space,
  grid: LayoutGrid,
  basePartId: PartId,
  catalog: FillCatalog,
): readonly BaseClaim[] => {
  const need = gridNeedOf(grid, catalog);
  return need === null
    ? []
    : [
        {
          spaceId: id,
          basePartId,
          boxes: gridRects(grid, need.pitch).map(toFillBox),
        },
      ];
};

const isOnBoxes = (a: readonly FillBox[], b: readonly FillBox[]): boolean =>
  a.some((box) => b.some((other) => boxesOverlap(box, other)));

export const isOnClaim = (a: BaseClaim, b: BaseClaim): boolean =>
  a.spaceId === b.spaceId &&
  a.basePartId === b.basePartId &&
  isOnBoxes(a.boxes, b.boxes);

/** The bases that are now in the project. */
export const listBases = (
  { spaces }: Project,
  catalog: FillCatalog,
): readonly BaseClaim[] =>
  spaces.flatMap((space) =>
    space.layout.grids.flatMap((grid) =>
      grid.base === undefined
        ? []
        : claimOf(space, grid, grid.base.partId, catalog),
    ),
  );

/**
 * The bases that the user selected on the grids that a refill builds again. A
 * grid that has its base now is before one that waits for it.
 */
export const chosenBases = (
  { spaces }: Project,
  spaceIds: readonly SpaceId[],
  catalog: FillCatalog,
): readonly BaseClaim[] => {
  const chosen = spaces
    .filter(({ id }) => spaceIds.includes(id))
    .flatMap((space) =>
      space.layout.grids
        .filter((grid) => !isGridKept(grid, space.layout.placedParts))
        .flatMap(({ baseChoice, ...grid }) =>
          baseChoice === undefined || baseChoice === "none"
            ? []
            : claimOf(space, grid, baseChoice.partId, catalog).map((claim) => ({
                claim,
                hasBase: grid.base !== undefined,
              })),
        ),
    );
  return [
    ...chosen.filter(({ hasBase }) => hasBase),
    ...chosen.filter(({ hasBase }) => !hasBase),
  ].map(({ claim }) => claim);
};

/** The claims that the inventory can meet, in their order. */
export const grantedClaims = (
  claims: readonly BaseClaim[],
  left: ReadonlyMap<PartId, number>,
): readonly BaseClaim[] =>
  [...Map.groupBy(claims, ({ basePartId }) => basePartId)].flatMap(
    ([basePartId, same]) => same.slice(0, left.get(basePartId) ?? same.length),
  );

/**
 * Fill does not add a base when the inventory has no more of it, or when this
 * space or a later one has a claim on the bases that are left.
 */
export const baseLimit = (
  project: Project,
  systems: readonly System[],
  {
    spaceId,
    claims,
  }: {
    readonly spaceId: SpaceId;
    /** Of this space and the spaces after it. */
    readonly claims: readonly BaseClaim[];
  },
): GridScene["hasBase"] => {
  const left = new Map(
    listPartCounts(project, systems).map((item) => [item.partId, item.left]),
  );
  const granted = grantedClaims(claims, left);
  return (basePartId, grids, boxes) => {
    const count = left.get(basePartId);
    if (count === undefined) return true;
    const own = granted.filter((claim) => claim.basePartId === basePartId);
    const isClaimed = (cells: readonly FillBox[]) =>
      own.some((claim) =>
        isOnClaim(claim, { spaceId, basePartId, boxes: cells }),
      );
    const added = grids.filter(
      (grid) => grid.isNew && grid.basePartId === basePartId,
    );
    return isClaimed(boxes)
      ? added.length < count
      : added.filter((grid) => !isClaimed(grid.boxes)).length <
          count - own.length;
  };
};
