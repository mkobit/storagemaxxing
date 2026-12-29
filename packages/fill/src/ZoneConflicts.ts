import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import { outlineRegion } from "@storagemaxxing/geometry/Region";
import { coverBox, toFillBox } from "./Boxes";
import type { SpaceModel } from "./SpaceModel";

/**
 * The zones that go outside the space. A zone with a height limit stays where
 * it is when the space becomes smaller. The part outside has no effect.
 */
export const zoneConflicts = ({
  space,
  boxes,
}: SpaceModel): readonly ConstraintEffect[] =>
  space.zones
    .filter(({ outline }) =>
      outlineRegion(outline).some((rect) => !coverBox(boxes, toFillBox(rect))),
    )
    .map(({ id, outline }) => ({
      status: "conflict",
      reason: "outside-space",
      target: { kind: "zone", spaceId: space.id, zoneId: id },
      spaceId: space.id,
      placedPartIds: [],
      outline,
    }));
