import {
  placementId as toPlacementId,
  type PlacementId,
} from "@storagemaxxing/domain/Ids";
import {
  DEFAULT_PLACEMENT_CONSTRAINTS,
  type Placement,
} from "@storagemaxxing/domain/Placement";
import type { Surface } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { hasSameSize, refuseBoxPart, sharedFields } from "./boxContent";
import { draftOf, type CommandHandlers, type Draft } from "./CommandHandler";
import {
  dissolveSmallGroups,
  findSurface,
  mapPlacements,
  updateSurface,
  withPlacements,
} from "./editProject";
import { failure, unknownTarget, type PlanFailure } from "./PlanFailure";

type FoundBox = { readonly surface: Surface; readonly placement: Placement };

const findBox = (project: Project, id: PlacementId): FoundBox | undefined =>
  project.surfaces
    .flatMap((surface) =>
      surface.layout.placements.map((placement) => ({ surface, placement })),
    )
    .find((item) => item.placement.id === id);

/** Replace one box, if `refuse` has no reason against it. */
const editBox = (
  project: Project,
  id: PlacementId,
  change: (placement: Placement) => Placement,
  refuse: (placement: Placement) => PlanFailure | null = () => null,
): Draft => {
  const found = findBox(project, id);
  if (found === undefined) return unknownTarget("placement", id);
  return (
    refuse(found.placement) ??
    draftOf(
      mapPlacements(project, (placement) =>
        placement.id === id ? change(placement) : placement,
      ),
    )
  );
};

/** A label or a color does not change where a box can be. */
const withoutRefill = (draft: Draft): Draft =>
  draft.ok ? { ...draft, refill: "none" } : draft;

const refuseFixedPosition = ({
  id,
  constraints,
}: Placement): PlanFailure | null =>
  constraints.fixedPosition
    ? failure({ reason: "fixed-position", placementId: id })
    : null;

export const boxHandlers: Pick<
  CommandHandlers,
  | "addBox"
  | "moveBox"
  | "rotateBox"
  | "swapBox"
  | "setBoxLabel"
  | "setBoxColor"
  | "setBoxConstraint"
  | "removeBox"
> = {
  addBox: (project, command, { catalog, newIds }) => {
    const { surfaceId, part, position, rotation } = command;
    if (findSurface(project, surfaceId) === undefined) {
      return unknownTarget("surface", surfaceId);
    }
    const added: Placement = {
      ...part,
      id: toPlacementId(newIds(1)[0]),
      origin: "user",
      position,
      rotation: rotation ?? 0,
      constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
    };
    return (
      refuseBoxPart(part, catalog) ??
      draftOf(
        updateSurface(project, surfaceId, (surface) =>
          withPlacements(surface, [...surface.layout.placements, added]),
        ),
      )
    );
  },

  moveBox: (project, { placementId, position, surfaceId }) => {
    const found = findBox(project, placementId);
    if (found === undefined) return unknownTarget("placement", placementId);
    const { placement, surface } = found;
    const moved: Placement = { ...placement, origin: "user", position };
    if (surfaceId === undefined || surfaceId === surface.id) {
      return editBox(project, placementId, () => moved, refuseFixedPosition);
    }
    if (findSurface(project, surfaceId) === undefined) {
      return unknownTarget("surface", surfaceId);
    }
    if (placement.constraints.fixedSurface) {
      return failure({ reason: "fixed-surface", placementId });
    }
    const removed = updateSurface(project, surface.id, (from) =>
      withPlacements(
        from,
        from.layout.placements.filter((item) => item.id !== placementId),
      ),
    );
    return (
      refuseFixedPosition(placement) ??
      draftOf(
        updateSurface(removed, surfaceId, (to) =>
          withPlacements(to, [...to.layout.placements, moved]),
        ),
      )
    );
  },

  rotateBox: (project, { placementId, rotation }) =>
    editBox(
      project,
      placementId,
      (placement) => ({ ...placement, origin: "user", rotation }),
      refuseFixedPosition,
    ),

  swapBox: (project, { placementId, part }, { catalog }) =>
    editBox(
      project,
      placementId,
      (placement) => ({
        ...part,
        ...sharedFields(placement),
        origin: "user",
      }),
      (placement) =>
        refuseBoxPart(part, catalog) ??
        (placement.constraints.fixedSize &&
        !hasSameSize(placement, part, catalog)
          ? failure({ reason: "fixed-size", placementId })
          : null),
    ),

  setBoxLabel: (project, { placementId, label }) =>
    withoutRefill(
      editBox(project, placementId, ({ label: _old, ...placement }) =>
        label === null ? placement : { ...placement, label },
      ),
    ),

  setBoxColor: (project, { placementId, partColor }) =>
    withoutRefill(
      editBox(project, placementId, ({ partColor: _old, ...placement }) =>
        partColor === null ? placement : { ...placement, partColor },
      ),
    ),

  setBoxConstraint: (project, { placementId, constraint, value }) =>
    editBox(project, placementId, (placement) => ({
      ...placement,
      constraints: { ...placement.constraints, [constraint]: value },
    })),

  removeBox: (project, { placementId }) => {
    const found = findBox(project, placementId);
    return found === undefined
      ? unknownTarget("placement", placementId)
      : draftOf(
          dissolveSmallGroups(
            updateSurface(project, found.surface.id, (surface) =>
              withPlacements(
                surface,
                surface.layout.placements.filter(
                  (item) => item.id !== placementId,
                ),
              ),
            ),
          ),
        );
  },
};
