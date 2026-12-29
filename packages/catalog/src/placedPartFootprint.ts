import type { GridInstallation } from "@storagemaxxing/domain/GridInstallation";
import type { PartId } from "@storagemaxxing/domain/Ids";
import type {
  CatalogPlacedPart,
  CustomPlacedPart,
  PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import {
  micrometres,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";
import { createRect, type Rect } from "@storagemaxxing/geometry/Outline";
import { rectContains } from "@storagemaxxing/geometry/Partition";
import { findGridById, findPartById } from "./catalogLookup";
import { occupiedLength } from "./Clearance";
import type { Grid } from "./Grid";
import type { Part } from "@storagemaxxing/domain/Part";

/** The catalog data that a footprint needs. */
export type FootprintCatalog = {
  readonly parts: readonly Part[];
  readonly grids: readonly Grid[];
};

/** `nominal` is the body plus its clearance, after rotation. */
export type PlacedPartFootprint =
  | {
      readonly ok: true;
      readonly nominal: Rect;
      readonly body: Rect;
      readonly height: Micrometres;
    }
  | {
      readonly ok: false;
      readonly reason: "unknown-part" | "not-a-container";
      readonly partId: PartId;
    };

type BodySize = {
  readonly width: Micrometres;
  readonly depth: Micrometres;
  readonly height: Micrometres;
};

const footprintOf = (
  placedPart: PlacedPart,
  size: BodySize,
  clearance: Micrometres,
) => {
  const turned = placedPart.rotation === 90 || placedPart.rotation === 270;
  const width = turned ? size.depth : size.width;
  const depth = turned ? size.width : size.depth;
  const { x, y } = placedPart.position;
  return {
    ok: true as const,
    nominal: createRect(
      x,
      y,
      occupiedLength(width, clearance),
      occupiedLength(depth, clearance),
    ),
    body: createRect(
      micrometres(x + clearance),
      micrometres(y + clearance),
      width,
      depth,
    ),
    height: size.height,
  };
};

/**
 * A custom container has the clearance of a grid only when its footprint is
 * inside one installation of that grid. With two different values, it is zero.
 */
const customClearance = (
  placedPart: CustomPlacedPart,
  grids: readonly Grid[],
  installations: readonly GridInstallation[],
): Micrometres => {
  const values = installations.flatMap(({ gridId, extent }) => {
    const grid = findGridById(grids, gridId);
    if (grid === undefined) return [];
    const { nominal } = footprintOf(
      placedPart,
      placedPart,
      grid.clearancePerSide,
    );
    return rectContains(extent, nominal) ? [grid.clearancePerSide] : [];
  });
  const distinct = [...new Set(values)];
  return distinct.length === 1 ? distinct[0] : micrometres(0);
};

const catalogFootprint = (
  placedPart: CatalogPlacedPart,
  parts: readonly Part[],
): PlacedPartFootprint => {
  const { partId } = placedPart;
  const part = findPartById(parts, partId);
  if (part === undefined) return { ok: false, reason: "unknown-part", partId };
  return part.kind === "container"
    ? footprintOf(placedPart, part.size, part.clearancePerSide)
    : { ok: false, reason: "not-a-container", partId };
};

/**
 * The region that a placed container uses. `installations` are the grids of
 * the same space; only a custom container needs them.
 */
export const placedPartFootprint = (
  placedPart: PlacedPart,
  catalog: FootprintCatalog,
  installations: readonly GridInstallation[],
): PlacedPartFootprint =>
  placedPart.kind === "catalog"
    ? catalogFootprint(placedPart, catalog.parts)
    : footprintOf(
        placedPart,
        placedPart,
        customClearance(placedPart, catalog.grids, installations),
      );
