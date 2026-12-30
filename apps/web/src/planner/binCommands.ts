import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import type { PartId, SpaceId } from "@storagemaxxing/domain/Ids";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import {
  clamp,
  nearestFreePlace,
  plainSize,
  type Box,
  type Scene,
  type SceneBin,
} from "./plannerScene";

const corner = ({ x, y }: Pick<Box, "x" | "y">) => ({
  x: micrometres(Math.round(x)),
  y: micrometres(Math.round(y)),
});

export const moveBin = (
  bin: Pick<SceneBin, "id">,
  to: Pick<Box, "x" | "y">,
  rotation?: 0 | 90,
): PlanCommand => ({
  kind: "movePart",
  placedPartId: bin.id,
  position: corner(to),
  ...(rotation === undefined ? {} : { rotation }),
  keepOthers: true,
});

export const addBin = (
  spaceId: SpaceId,
  partId: PartId,
  at: Pick<Box, "x" | "y"> & { readonly rotation?: 0 | 90 },
): PlanCommand => ({
  kind: "addPart",
  spaceId,
  part: { kind: "catalog", partId },
  position: corner(at),
  rotation: at.rotation ?? 0,
  keepOthers: true,
});

export const removeBin = ({ id }: Pick<SceneBin, "id">): PlanCommand => ({
  kind: "removePart",
  placedPartId: id,
  keepOthers: true,
});

/** Turn a bin about its middle, and keep it in the drawer. */
export const turnBin = (scene: Scene, bin: SceneBin): PlanCommand => {
  const { x, y, width, depth } = bin;
  const at = (start: number, old: number, next: number, room: number) =>
    clamp(start + (old - next) / 2, 0, Math.max(0, room - next));
  return moveBin(
    bin,
    {
      x: at(x, width, depth, scene.width),
      y: at(y, depth, width, scene.depth),
    },
    bin.isTurned ? 0 : 90,
  );
};

/** Move a bin to the nearest free place, or out of the drawer without one. */
export const moveAside = (scene: Scene, bin: SceneBin): PlanCommand => {
  const place = nearestFreePlace(scene, plainSize(bin), {
    near: bin,
    ignore: bin.id,
  });
  return place === null ? removeBin(bin) : moveBin(bin, place, place.rotation);
};
