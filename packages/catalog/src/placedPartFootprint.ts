import type { PartId } from "@storagemaxxing/domain/Ids";
import { rectOfCells } from "@storagemaxxing/domain/gridFrame";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { Part } from "@storagemaxxing/domain/Part";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { RotationQuarterTurns } from "@storagemaxxing/domain/Rotation";
import {
  micrometres,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";
import { createRect, type Rect } from "@storagemaxxing/geometry/Outline";
import {
  addTurns,
  turnRect,
  turnSize,
} from "@storagemaxxing/geometry/QuarterTurn";
import { findBaseById, findGridById } from "./catalogLookup";
import type { Grid } from "./Grid";
import {
  cellsOnGrid,
  findContainer,
  installedHeight,
  nominalSize,
} from "./mounting";

/** The catalog data that a footprint needs. */
export type FootprintCatalog = {
  readonly parts: readonly Part[];
  readonly grids: readonly Grid[];
};

/** All rectangles are on the space, after the rotations. */
export type PlacedPartFootprint =
  | {
      readonly ok: true;
      /**
       * The full cells of a part on a grid. For a loose part, it is equal to
       * `nominal`. No other part goes here.
       */
      readonly occupied: Rect;
      /** The body plus its clearance. */
      readonly nominal: Rect;
      readonly body: Rect;
      /** From the space to the top of the part, with the base below it. */
      readonly height: Micrometres;
      /** Relative to the space. */
      readonly rotation: RotationQuarterTurns;
    }
  | {
      readonly ok: false;
      readonly reason: "unknown-part" | "not-a-container";
      readonly partId: PartId;
    }
  | {
      readonly ok: false;
      /** The space or the catalog does not have the grid of the part. */
      readonly reason: "unknown-grid";
      /** Absent for a custom container. */
      readonly partId?: PartId;
    };

/** The room of a part, with its rotation relative to the space. */
type Place = {
  readonly occupied: Rect;
  readonly rotation: RotationQuarterTurns;
  readonly height: Micrometres;
};

type Container = Extract<
  ReturnType<typeof findContainer>,
  { readonly ok: true }
>["container"];

const placeOf = (
  { mount, rotation }: PlacedPart,
  container: Container,
  catalog: FootprintCatalog,
  layoutGrids: readonly LayoutGrid[],
): Place | null => {
  if (mount.kind === "loose") {
    const { width, depth } = nominalSize(container);
    const size = turnSize({ width, height: depth }, rotation);
    const { x, y } = mount.position;
    return {
      occupied: createRect(x, y, size.width, size.height),
      rotation,
      height: container.size.height,
    };
  }
  const grid = layoutGrids.find((item) => item.id === mount.layoutGridId);
  const pitch =
    grid === undefined
      ? undefined
      : findGridById(catalog.grids, grid.gridId)?.pitch;
  if (grid === undefined || pitch === undefined) return null;
  return {
    occupied: rectOfCells(grid, pitch, {
      ...mount.cell,
      ...cellsOnGrid(container, grid, pitch, rotation),
    }),
    rotation: addTurns(rotation, grid.rotation),
    height: installedHeight(
      container,
      grid.base && findBaseById(catalog.parts, grid.base.partId),
    ),
  };
};

/** `rect` before the rotation of the part, as a rectangle on the space. */
const onSpace = ({ occupied, rotation }: Place, rect: Rect): Rect => {
  const turned = turnRect(rect, turnSize(occupied, rotation), rotation);
  return createRect(
    micrometres(occupied.x + turned.x),
    micrometres(occupied.y + turned.y),
    turned.width,
    turned.height,
  );
};

/**
 * The region that a placed container uses. `layoutGrids` are the grids of the
 * same space. A body that does not fill its cells is at their first corner,
 * and that corner turns with the part.
 */
export const placedPartFootprint = (
  placedPart: PlacedPart,
  catalog: FootprintCatalog,
  layoutGrids: readonly LayoutGrid[],
): PlacedPartFootprint => {
  const found = findContainer(placedPart, catalog.parts);
  if (!found.ok) return found;
  const { container } = found;
  const place = placeOf(placedPart, container, catalog, layoutGrids);
  if (place === null) {
    return {
      ok: false,
      reason: "unknown-grid",
      ...(placedPart.kind === "catalog" ? { partId: placedPart.partId } : {}),
    };
  }
  const { size, clearance } = container;
  const { width, depth } = nominalSize(container);
  const zero = micrometres(0);
  return {
    ok: true,
    ...place,
    nominal: onSpace(place, createRect(zero, zero, width, depth)),
    body: onSpace(
      place,
      createRect(clearance, clearance, size.width, size.depth),
    ),
  };
};
