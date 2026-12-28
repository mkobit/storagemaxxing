import type { AreaId } from "@storagemaxxing/domain/Ids";
import type { Area } from "@storagemaxxing/domain/Planning";
import {
  micrometres,
  minUm,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";
import {
  createRect,
  rectBottom,
  rectRight,
  type Rect,
} from "@storagemaxxing/geometry/Outline";

type FittedAreas = {
  readonly areas: readonly Area[];
  /** The areas that have no space in the new outline. */
  readonly lost: readonly AreaId[];
};

/**
 * An edge at the old border goes to the new border. Other edges stay, but not
 * past the new border. The order of the edges does not change, so areas that
 * cover the old outline without an overlap also cover the new one.
 */
const moveEdge =
  (oldBorder: Micrometres, newBorder: Micrometres) =>
  (edge: Micrometres): Micrometres =>
    edge === oldBorder ? newBorder : minUm(edge, newBorder);

/** Cut or extend areas from `old` to `next`, which has the same first corner. */
export const fitAreas = (
  areas: readonly Area[],
  old: Rect,
  next: Rect,
): FittedAreas => {
  if (areas.length === 1) {
    return { areas: [{ ...areas[0], outline: next }], lost: [] };
  }
  const moveX = moveEdge(rectRight(old), rectRight(next));
  const moveY = moveEdge(rectBottom(old), rectBottom(next));
  const fitted = areas.map((area): Area => {
    const x = moveX(area.outline.x);
    const y = moveY(area.outline.y);
    const right = moveX(rectRight(area.outline));
    const bottom = moveY(rectBottom(area.outline));
    return {
      ...area,
      outline: createRect(
        x,
        y,
        micrometres(right - x),
        micrometres(bottom - y),
      ),
    };
  });
  return {
    areas: fitted,
    lost: fitted
      .filter(({ outline }) => outline.width === 0 || outline.height === 0)
      .map((area) => area.id),
  };
};
