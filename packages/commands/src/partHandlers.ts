import {
  placedPartId as toPlacedPartId,
  type PlacedPartId,
} from "@storagemaxxing/domain/Ids";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  type FixedPosition,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { hasSameSize, refusePartChoice, sharedFields } from "./partContent";
import { draftOf, type CommandHandlers, type Draft } from "./CommandHandler";
import {
  dissolveSmallGroups,
  findSpace,
  mapPlacedParts,
  updateSpace,
  withPlacedParts,
} from "./editProject";
import { failure, unknownTarget, type PlanFailure } from "./PlanFailure";

type FoundPart = { readonly space: Space; readonly placedPart: PlacedPart };

const findPart = (project: Project, id: PlacedPartId): FoundPart | undefined =>
  project.spaces
    .flatMap((space) =>
      space.layout.placedParts.map((placedPart) => ({ space, placedPart })),
    )
    .find((item) => item.placedPart.id === id);

/** Replace one part, if `refuse` has no reason against it. */
const editPart = (
  project: Project,
  id: PlacedPartId,
  change: (placedPart: PlacedPart) => PlacedPart,
  refuse: (placedPart: PlacedPart) => PlanFailure | null = () => null,
): Draft => {
  const found = findPart(project, id);
  if (found === undefined) return unknownTarget("placedPart", id);
  return (
    refuse(found.placedPart) ??
    draftOf(
      mapPlacedParts(project, (placedPart) =>
        placedPart.id === id ? change(placedPart) : placedPart,
      ),
    )
  );
};

/** A label or a color does not change where a part can be. */
const withoutRefill = (draft: Draft): Draft =>
  draft.ok ? { ...draft, refill: "none" } : draft;

const withFixedPosition = (
  placedPart: PlacedPart,
  fixedPosition: FixedPosition,
): PlacedPart => ({
  ...placedPart,
  settings: { ...placedPart.settings, fixedPosition },
});

/** A released part goes back to what it was: placed by the user, or by fill. */
const releasePin = (placedPart: PlacedPart): PlacedPart =>
  placedPart.settings.fixedPosition === "must"
    ? withFixedPosition(
        placedPart,
        placedPart.origin === "user" ? "prefer" : "none",
      )
    : placedPart;

const refusePinned = ({ id, settings }: PlacedPart): PlanFailure | null =>
  settings.fixedPosition === "must"
    ? failure({ reason: "fixed-position", placedPartId: id })
    : null;

export const partHandlers: Pick<
  CommandHandlers,
  | "addPart"
  | "movePart"
  | "rotatePart"
  | "swapPart"
  | "setPartLabel"
  | "setPartColor"
  | "setPartPinned"
  | "setPartSetting"
  | "removePart"
> = {
  addPart: (project, command, { catalog, newIds }) => {
    const { spaceId, part, position, rotation } = command;
    if (findSpace(project, spaceId) === undefined) {
      return unknownTarget("space", spaceId);
    }
    const added: PlacedPart = {
      ...part,
      id: toPlacedPartId(newIds(1)[0]),
      origin: "user",
      position,
      rotation: rotation ?? 0,
      settings: DEFAULT_PLACED_PART_SETTINGS,
    };
    return (
      refusePartChoice(part, catalog) ??
      draftOf(
        updateSpace(project, spaceId, (space) =>
          withPlacedParts(space, [...space.layout.placedParts, added]),
        ),
      )
    );
  },

  movePart: (project, { placedPartId, position, spaceId }) => {
    const found = findPart(project, placedPartId);
    if (found === undefined) return unknownTarget("placedPart", placedPartId);
    const { placedPart, space } = found;
    const moved: PlacedPart = {
      ...withFixedPosition(placedPart, "prefer"),
      origin: "user",
      position,
    };
    if (spaceId === undefined || spaceId === space.id) {
      return editPart(project, placedPartId, () => moved, refusePinned);
    }
    if (findSpace(project, spaceId) === undefined) {
      return unknownTarget("space", spaceId);
    }
    if (placedPart.settings.fixedSpace) {
      return failure({ reason: "fixed-space", placedPartId });
    }
    const removed = updateSpace(project, space.id, (from) =>
      withPlacedParts(
        from,
        from.layout.placedParts.filter((item) => item.id !== placedPartId),
      ),
    );
    return (
      refusePinned(placedPart) ??
      draftOf(
        updateSpace(removed, spaceId, (to) =>
          withPlacedParts(to, [...to.layout.placedParts, moved]),
        ),
      )
    );
  },

  rotatePart: (project, { placedPartId, rotation }) =>
    editPart(
      project,
      placedPartId,
      (placedPart) => ({ ...placedPart, origin: "user", rotation }),
      refusePinned,
    ),

  swapPart: (project, { placedPartId, part }, { catalog }) =>
    editPart(
      project,
      placedPartId,
      (placedPart) => ({
        ...part,
        ...sharedFields(placedPart),
        origin: "user",
      }),
      (placedPart) =>
        refusePartChoice(part, catalog) ??
        refusePinned(placedPart) ??
        (placedPart.settings.fixedSize &&
        !hasSameSize(placedPart, part, catalog)
          ? failure({ reason: "fixed-size", placedPartId })
          : null),
    ),

  setPartLabel: (project, { placedPartId, label }) =>
    withoutRefill(
      editPart(project, placedPartId, ({ label: _old, ...placedPart }) =>
        label === null ? placedPart : { ...placedPart, label },
      ),
    ),

  setPartColor: (project, { placedPartId, partColor }) =>
    withoutRefill(
      editPart(project, placedPartId, ({ partColor: _old, ...placedPart }) =>
        partColor === null ? placedPart : { ...placedPart, partColor },
      ),
    ),

  setPartPinned: (project, { placedPartId, pinned }) =>
    editPart(project, placedPartId, (placedPart) =>
      pinned ? withFixedPosition(placedPart, "must") : releasePin(placedPart),
    ),

  setPartSetting: (project, { placedPartId, setting, value }) =>
    editPart(project, placedPartId, (placedPart) => ({
      ...placedPart,
      settings: { ...placedPart.settings, [setting]: value },
    })),

  removePart: (project, { placedPartId }) => {
    const found = findPart(project, placedPartId);
    return found === undefined
      ? unknownTarget("placedPart", placedPartId)
      : draftOf(
          dissolveSmallGroups(
            updateSpace(project, found.space.id, (space) =>
              withPlacedParts(
                space,
                space.layout.placedParts.filter(
                  (item) => item.id !== placedPartId,
                ),
              ),
            ),
          ),
        );
  },
};
