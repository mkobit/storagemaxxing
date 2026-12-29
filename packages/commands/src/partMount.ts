import {
  findBaseById,
  findGridById,
} from "@storagemaxxing/catalog/catalogLookup";
import {
  cellsOnGrid,
  findContainer,
  mountKindOn,
  type PartContent,
} from "@storagemaxxing/catalog/mounting";
import {
  cellsAt,
  gridRects,
  rectOfCells,
} from "@storagemaxxing/domain/gridFrame";
import {
  layoutGridId,
  placedPartId,
  type PartId,
} from "@storagemaxxing/domain/Ids";
import type { CellRect, LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { Mount, PlacedMount } from "@storagemaxxing/domain/Mount";
import {
  isKeptOnRefill,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { RotationQuarterTurns } from "@storagemaxxing/domain/Rotation";
import type { UmPoint } from "@storagemaxxing/domain/UmPoint";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect, rectArea } from "@storagemaxxing/geometry/Outline";
import {
  addTurns,
  oppositeTurn,
  turnSize,
} from "@storagemaxxing/geometry/QuarterTurn";
import { intersectRegions, regionArea } from "@storagemaxxing/geometry/Region";

type Container = Extract<
  ReturnType<typeof findContainer>,
  { readonly ok: true }
>["container"];

/** A place that the user gives. Both are relative to the space. */
export type Placement = {
  readonly position: UmPoint;
  readonly rotation: RotationQuarterTurns;
};

/** How a part sits, and the new grid that it needs. */
export type ChosenMount = {
  readonly mount: PlacedMount;
  readonly rotation: RotationQuarterTurns;
  readonly newGrid?: LayoutGrid;
};

type Snapped = {
  readonly chosen: ChosenMount;
  readonly grid: LayoutGrid;
  /** The area of the cells that the grid has below the part, from 0 to 1. */
  readonly share: number;
};

/** The nearest cells of one grid for the part, or `[]` if it cannot be there. */
const snapTo = (
  container: Container,
  { position, rotation }: Placement,
  grid: LayoutGrid,
  catalog: FillCatalog,
): readonly Snapped[] => {
  const kind = mountKindOn(container, grid);
  const pitch = findGridById(catalog.grids, grid.gridId)?.pitch;
  if (kind === null || pitch === undefined) return [];
  const relative = addTurns(rotation, oppositeTurn(grid.rotation));
  const size = cellsOnGrid(container, grid, pitch, relative);
  const room = turnSize(
    {
      width: micrometres(size.columns * pitch),
      height: micrometres(size.rows * pitch),
    },
    grid.rotation,
  );
  const cells: CellRect = cellsAt(
    grid,
    pitch,
    createRect(position.x, position.y, room.width, room.height),
  );
  const rect = rectOfCells(grid, pitch, cells);
  return [
    {
      grid,
      chosen: {
        mount: {
          kind,
          layoutGridId: grid.id,
          cell: { x: cells.x, y: cells.y },
        },
        rotation: relative,
      },
      share:
        regionArea(intersectRegions([rect], gridRects(grid, pitch))) /
        rectArea(rect),
    },
  ];
};

const cellCount = (cells: readonly Pick<CellRect, "columns" | "rows">[]) =>
  cells.reduce((total, { columns, rows }) => total + columns * rows, 0);

/** What decides the mount of one part. */
export type MountRequest = {
  readonly space: Space;
  readonly content: PartContent;
  readonly placement: Placement;
  readonly catalog: FillCatalog;
  /** For a new grid and its base. */
  readonly ids: readonly [string, string];
  /** True when the inventory has one more of this base. */
  readonly hasBase: (basePartId: PartId) => boolean;
};

const partsOn = ({ layout }: Space, grid: LayoutGrid): readonly PlacedPart[] =>
  layout.placedParts.filter(
    ({ mount }) => mount.kind !== "loose" && mount.layoutGridId === grid.id,
  );

const isOwnGrid = (
  space: Space,
  self: PlacedPart,
  grid: LayoutGrid,
  catalog: FillCatalog,
): boolean => {
  const pitch = findGridById(catalog.grids, grid.gridId)?.pitch;
  const found = findContainer(self, catalog.parts);
  if (pitch === undefined || !found.ok) return false;
  const [first, ...others] = partsOn(space, grid);
  const own = cellsOnGrid(found.container, grid, pitch, self.rotation);
  return (
    first?.id === self.id &&
    others.length === 0 &&
    cellCount(grid.cells) === cellCount([own])
  );
};

/**
 * The space without a grid from fill that has only the cells of this part. The
 * grid is there because of the part, so it must not hold the part back.
 */
export const withoutOwnGrid = (
  space: Space,
  self: PlacedPart,
  catalog: FillCatalog,
): Space => ({
  ...space,
  layout: {
    ...space.layout,
    grids: space.layout.grids.filter(
      (grid) =>
        grid.origin === "user" ||
        !isKeptOnRefill(self) ||
        !isOwnGrid(space, self, grid, catalog),
    ),
  },
});

/** The grid of a mount and its base, with an ID for a new base. */
const kindFor = (
  mount: Exclude<Mount, { readonly kind: "loose" }>,
  baseId: string,
  { parts }: FillCatalog,
): Pick<LayoutGrid, "gridId" | "base"> | null => {
  if (mount.kind === "grid") return { gridId: mount.gridId };
  const base = findBaseById(parts, mount.basePartId);
  return base === undefined
    ? null
    : {
        gridId: base.gridId,
        base: { id: placedPartId(baseId), partId: base.id },
      };
};

/** A new grid with only the cells of the part. The refill adds the others. */
const newGridFor = (
  container: Container,
  mount: Mount,
  { placement, ids, catalog }: MountRequest,
): readonly ChosenMount[] => {
  if (mount.kind === "loose") return [];
  const kind = kindFor(mount, ids[1], catalog);
  const pitch = kind && findGridById(catalog.grids, kind.gridId)?.pitch;
  if (kind === null || !pitch) return [];
  const { position, rotation } = placement;
  const id = layoutGridId(ids[0]);
  const cells = cellsOnGrid(container, kind, pitch, rotation);
  return [
    {
      newGrid: {
        ...kind,
        id,
        origin: "auto",
        position,
        rotation: 0,
        cells: [{ x: 0, y: 0, ...cells }],
      },
      rotation,
      mount: { kind: mount.kind, layoutGridId: id, cell: { x: 0, y: 0 } },
    },
  ];
};

/** The first mount of the catalog data that the inventory permits. */
const onNewGrid = (
  container: Container,
  request: MountRequest,
): ChosenMount | undefined => {
  const mounts = container.mounts ?? [];
  const inStock = mounts.filter(
    (mount) => mount.kind !== "base" || request.hasBase(mount.basePartId),
  );
  return [...inStock, ...mounts].flatMap((mount) =>
    newGridFor(container, mount, request),
  )[0];
};

const onOldGrid = (
  container: Container,
  request: MountRequest,
  isEnough: (snapped: Snapped) => boolean,
): ChosenMount | undefined =>
  request.space.layout.grids
    .flatMap((grid) =>
      snapTo(container, request.placement, grid, request.catalog),
    )
    .filter(isEnough)
    .toSorted((a, b) => b.share - a.share)[0]?.chosen;

/**
 * Select how a part sits at a place: on the cells of a grid that is there, or
 * loose, or partly on a grid. If not, fill can add cells to one of its own
 * grids, or the part gets a new grid. `null`: the catalog has none of its grids.
 */
export const chooseMount = (request: MountRequest): ChosenMount | null => {
  const { content, catalog, placement } = request;
  const found = findContainer(content, catalog.parts);
  if (!found.ok) return null;
  const { container } = found;
  const loose: ChosenMount | undefined =
    container.mounts?.every((mount) => mount.kind !== "loose") === true
      ? undefined
      : {
          mount: { kind: "loose", position: placement.position },
          rotation: placement.rotation,
        };
  return (
    onOldGrid(container, request, ({ share }) => share === 1) ??
    loose ??
    onOldGrid(
      container,
      request,
      ({ share, grid }) => share > 0 || grid.origin === "auto",
    ) ??
    onNewGrid(container, request) ??
    null
  );
};

/** The mount that a part keeps when its content or the base of its grid changes. */
export const settleMount = (
  { mount }: Pick<PlacedPart, "mount">,
  content: PartContent,
  grids: readonly LayoutGrid[],
  { parts }: FillCatalog,
): PlacedMount | null => {
  const found = findContainer(content, parts);
  if (!found.ok) return null;
  const { container } = found;
  if (mount.kind === "loose") {
    return container.mounts?.every(({ kind }) => kind !== "loose") === true
      ? null
      : mount;
  }
  const grid = grids.find((item) => item.id === mount.layoutGridId);
  const kind = grid === undefined ? null : mountKindOn(container, grid);
  return kind === null ? null : { ...mount, kind };
};
