import type { PartId } from "@storagemaxxing/domain/Ids";
import type {
  CellRect,
  CellSize,
  LayoutGrid,
} from "@storagemaxxing/domain/LayoutGrid";
import type { Mount, PlacedMount } from "@storagemaxxing/domain/Mount";
import type { BasePart, Part } from "@storagemaxxing/domain/Part";
import type {
  CatalogPlacedPart,
  CustomPlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import type { RotationQuarterTurns } from "@storagemaxxing/domain/Rotation";
import {
  micrometres,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";
import { findPartById } from "./catalogLookup";
import { occupiedLength } from "./Clearance";

/** What a placed part is, without its place. */
export type PartContent =
  | Pick<CatalogPlacedPart, "kind" | "partId">
  | Pick<
      CustomPlacedPart,
      "kind" | "width" | "depth" | "height" | "clearancePerSide" | "cells"
    >;

/** The size and the mounts of a container. */
type Container = {
  readonly size: {
    readonly width: Micrometres;
    readonly depth: Micrometres;
    readonly height: Micrometres;
  };
  readonly clearance: Micrometres;
  /** `null`: a custom container. It has no list of mounts. */
  readonly mounts: readonly Mount[] | null;
  /** The cells of a custom container. */
  readonly cells?: CellSize;
};

type ContainerResult =
  | { readonly ok: true; readonly container: Container }
  | {
      readonly ok: false;
      readonly reason: "unknown-part" | "not-a-container";
      readonly partId: PartId;
    };

export const findContainer = (
  item: PartContent,
  parts: readonly Part[],
): ContainerResult => {
  if (item.kind === "custom") {
    const { width, depth, height, clearancePerSide, cells } = item;
    const clearance = clearancePerSide ?? micrometres(0);
    const size = { width, depth, height };
    return { ok: true, container: { size, clearance, mounts: null, cells } };
  }
  const { partId } = item;
  const part = findPartById(parts, partId);
  if (part === undefined) return { ok: false, reason: "unknown-part", partId };
  if (part.kind !== "container") {
    return { ok: false, reason: "not-a-container", partId };
  }
  const { size, clearancePerSide: clearance, mounts } = part;
  return { ok: true, container: { size, clearance, mounts } };
};

type GridKind = Pick<LayoutGrid, "gridId" | "base">;

const isMountOn = (mount: Mount, { gridId, base }: GridKind): boolean => {
  switch (mount.kind) {
    case "loose":
      return false;
    case "grid":
      return base === undefined && mount.gridId === gridId;
    case "base":
      return mount.basePartId === base?.partId;
  }
};

/**
 * How a container sits on this layout grid, or `null` when no mount permits it.
 * A custom container with a size in cells fits each grid and each base.
 */
export const mountKindOn = (
  { mounts, cells }: Container,
  grid: GridKind,
): Exclude<PlacedMount["kind"], "loose"> | null => {
  const kind = grid.base === undefined ? "grid" : "base";
  const isPermitted =
    mounts === null
      ? cells !== undefined
      : mounts.some((mount) => isMountOn(mount, grid));
  return isPermitted ? kind : null;
};

const isTurned = (rotation: RotationQuarterTurns): boolean =>
  rotation === 90 || rotation === 270;

/** The body plus its clearance, before a rotation. */
export const nominalSize = ({
  size,
  clearance,
}: Pick<Container, "size" | "clearance">) => ({
  width: occupiedLength(size.width, clearance),
  depth: occupiedLength(size.depth, clearance),
});

const cellSizeOn = (container: Container, grid: GridKind): CellSize => {
  const { mounts, cells } = container;
  if (cells !== undefined) return cells;
  const sizes = (mounts ?? []).flatMap((mount) =>
    mount.kind === "loose" ? [] : [{ mount, size: mount.cells }],
  );
  // A part that the user keeps can be on a grid that it does not permit.
  const found = sizes.find(({ mount }) => isMountOn(mount, grid)) ?? sizes[0];
  return found?.size ?? { x: 1, y: 1 };
};

/** The full cells below a body. A body that is too large uses more of them. */
export const cellSpan = (
  container: Pick<Container, "size" | "clearance">,
  cells: CellSize,
  pitch: number,
): CellSize => {
  const { width, depth } = nominalSize(container);
  return {
    x: Math.max(cells.x, Math.ceil(width / pitch)),
    y: Math.max(cells.y, Math.ceil(depth / pitch)),
  };
};

/**
 * The full cells that a container uses on a grid, for its rotation relative to
 * that grid.
 */
export const cellsOnGrid = (
  container: Container,
  grid: GridKind,
  pitch: number,
  rotation: RotationQuarterTurns,
): Pick<CellRect, "columns" | "rows"> => {
  const { x, y } = cellSpan(container, cellSizeOn(container, grid), pitch);
  return isTurned(rotation) ? { columns: y, rows: x } : { columns: x, rows: y };
};

/**
 * From the space to the top of a container, with the base below it. A part can
 * go into its base, so the two heights are not always added. Without a height
 * offset in the catalog, the full base counts, because the part then fits also
 * when it does not go into the base.
 */
export const installedHeight = (
  { size, mounts }: Pick<Container, "size" | "mounts">,
  base: BasePart | undefined,
): Micrometres => {
  if (base === undefined) return size.height;
  const mount = mounts?.find(
    (item) => item.kind === "base" && item.basePartId === base.id,
  );
  const offset =
    (mount?.kind === "base" ? mount.heightOffset?.length : undefined) ??
    base.thickness;
  return micrometres(Math.max(base.thickness, offset + size.height));
};
