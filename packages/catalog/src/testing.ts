import { cellBounds } from "@storagemaxxing/domain/gridFrame";
import {
  gridId,
  layoutGridId,
  partId,
  placedPartId,
} from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import { createUmPoint } from "@storagemaxxing/domain/UmPoint";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";

const PITCH = 42;

/**
 * The mount of a part for a test, with the corner of the part at this place in
 * millimetres. A Gridfinity bin is on a baseplate with a cell corner there. Give
 * the space the grids of {@link gridsBelow}.
 */
export const mountAt = (
  part: string,
  x: number,
  y: number,
): PlacedPart["mount"] =>
  part.startsWith("gridfinity")
    ? {
        kind: "base",
        layoutGridId: layoutGridId(`kept_${x % PITCH}_${y % PITCH}`),
        cell: { x: Math.floor(x / PITCH), y: Math.floor(y / PITCH) },
      }
    : { kind: "loose", position: createUmPoint(mmToUm(x), mmToUm(y)) };

/** An automatic grid with a baseplate for each group of aligned parts. */
export const gridsBelow = (
  parts: readonly PlacedPart[],
): readonly LayoutGrid[] => {
  const mounts = parts.flatMap(({ mount }) =>
    mount.kind === "loose" ? [] : [mount],
  );
  return [...new Set(mounts.map((mount) => mount.layoutGridId))].map((id) => {
    const [, x, y] = id.split("_").map(Number);
    const cells = cellBounds(
      mounts
        .filter((mount) => mount.layoutGridId === id)
        .map(({ cell }) => ({ ...cell, columns: 1, rows: 1 })),
    );
    return {
      id,
      origin: "auto",
      gridId: gridId("gridfinity"),
      position: createUmPoint(
        mmToUm(x + cells.x * PITCH),
        mmToUm(y + cells.y * PITCH),
      ),
      rotation: 0,
      cells: [cells],
      base: {
        id: placedPartId(`base-of-${parts[0].id}-${id}`),
        partId: partId("gridfinity-baseplate-thin"),
      },
    };
  });
};
