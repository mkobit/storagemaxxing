import { placedPartFootprint } from "@storagemaxxing/catalog/placedPartFootprint";
import {
  placedPartId as toPlacedPartId,
  type PlacedPartId,
  type SpaceId,
} from "@storagemaxxing/domain/Ids";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  type FixedPosition,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import { hasSameSize, refusePartChoice, sharedFields } from "./partContent";
import { draftOf, type CommandHandlers, type Draft } from "./CommandHandler";
import {
  dissolveSmallGroups,
  findSpace,
  mapPlacedParts,
  updateSpace,
  withPlacedParts,
} from "./editProject";
import type { PartChoice } from "./PlanCommand";
import {
  chooseMount,
  settleMount,
  withoutOwnGrid,
  type MountRequest,
  type Placement,
} from "./partMount";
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

/** The user changes one part by hand, and the others stay. */
const keepingOthers = (
  { keepOthers }: { readonly keepOthers?: boolean },
  draft: Draft,
): Draft => (keepOthers === true ? withoutRefill(draft) : draft);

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

/** Put a part on a space, on the grid or at the position nearest to a place. */
const putPart = (
  project: Project,
  spaceId: SpaceId,
  {
    part,
    placement,
  }: { readonly part: PlacedPart; readonly placement: Placement },
  { catalog, ids }: Pick<MountRequest, "catalog" | "ids">,
): Draft => {
  const space = findSpace(project, spaceId);
  if (space === undefined) return unknownTarget("space", spaceId);
  const counts = listPartCounts(project, catalog.systems);
  const chosen = chooseMount({
    space,
    content: part,
    placement,
    catalog,
    ids,
    hasBase: (partId) =>
      counts.find((item) => item.partId === partId)?.left !== 0,
  });
  if (chosen === null) return failure({ reason: "no-mount" });
  const { mount, rotation, newGrid } = chosen;
  const { layout } = space;
  const put: PlacedPart = { ...part, mount, rotation };
  const isHere = layout.placedParts.some((item) => item.id === part.id);
  return draftOf(
    updateSpace(project, spaceId, () => ({
      ...space,
      layout: {
        ...layout,
        grids: [...layout.grids, ...(newGrid ? [newGrid] : [])],
        placedParts: isHere
          ? layout.placedParts.map((item) => (item.id === part.id ? put : item))
          : [...layout.placedParts, put],
      },
    })),
  );
};

/** The corner and the rotation of a part on its space. */
const placementOf = (
  { space, placedPart }: FoundPart,
  catalog: FillCatalog,
): Placement | null => {
  const footprint = placedPartFootprint(
    placedPart,
    catalog,
    space.layout.grids,
  );
  if (!footprint.ok) return null;
  const { occupied, rotation } = footprint;
  return { position: { x: occupied.x, y: occupied.y }, rotation };
};

const refuseMove = (
  { space, placedPart }: FoundPart,
  toSpaceId: SpaceId,
): PlanFailure | null =>
  toSpaceId !== space.id && placedPart.settings.fixedSpace
    ? failure({ reason: "fixed-space", placedPartId: placedPart.id })
    : refusePinned(placedPart);

const refuseSwap = (
  placedPart: PlacedPart,
  part: PartChoice,
  catalog: FillCatalog,
): PlanFailure | null =>
  refusePartChoice(part, catalog) ??
  refusePinned(placedPart) ??
  (placedPart.settings.fixedSize && !hasSameSize(placedPart, part, catalog)
    ? failure({ reason: "fixed-size", placedPartId: placedPart.id })
    : null);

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
    const { spaceId, part, position, rotation = 0 } = command;
    const [id, gridId, baseId] = newIds(3);
    const added: PlacedPart = {
      ...part,
      id: toPlacedPartId(id),
      origin: "user",
      mount: { kind: "loose", position },
      rotation,
      settings: DEFAULT_PLACED_PART_SETTINGS,
    };
    if (findSpace(project, spaceId) === undefined) {
      return unknownTarget("space", spaceId);
    }
    return (
      refusePartChoice(part, catalog) ??
      keepingOthers(
        command,
        putPart(
          project,
          spaceId,
          { part: added, placement: { position, rotation } },
          { catalog, ids: [gridId, baseId] },
        ),
      )
    );
  },

  movePart: (project, command, { catalog, newIds }) => {
    const { placedPartId, position } = command;
    const found = findPart(project, placedPartId);
    if (found === undefined) return unknownTarget("placedPart", placedPartId);
    const { space, placedPart } = found;
    const spaceId = command.spaceId ?? space.id;
    if (findSpace(project, spaceId) === undefined) {
      return unknownTarget("space", spaceId);
    }
    const [gridId, baseId] = newIds(2);
    const from = withoutOwnGrid(space, placedPart, catalog);
    const removed = updateSpace(project, space.id, () =>
      spaceId === space.id
        ? from
        : withPlacedParts(
            from,
            from.layout.placedParts.filter((item) => item.id !== placedPartId),
          ),
    );
    return (
      refuseMove(found, spaceId) ??
      keepingOthers(
        command,
        putPart(
          removed,
          spaceId,
          {
            part: {
              ...withFixedPosition(placedPart, "prefer"),
              origin: "user",
            },
            placement: {
              position,
              rotation:
                command.rotation ?? placementOf(found, catalog)?.rotation ?? 0,
            },
          },
          { catalog, ids: [gridId, baseId] },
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

  swapPart: (project, { placedPartId, part }, { catalog, newIds }) => {
    const found = findPart(project, placedPartId);
    if (found === undefined) return unknownTarget("placedPart", placedPartId);
    const { space, placedPart } = found;
    const refusal = refuseSwap(placedPart, part, catalog);
    if (refusal !== null) return refusal;
    const swapped: PlacedPart = {
      ...part,
      ...sharedFields(placedPart),
      origin: "user",
    };
    const mount = settleMount(placedPart, part, space.layout.grids, catalog);
    const placement = placementOf(found, catalog);
    if (mount !== null || placement === null) {
      return editPart(project, placedPartId, () => ({
        ...swapped,
        mount: mount ?? placedPart.mount,
      }));
    }
    const [gridId, baseId] = newIds(2);
    return putPart(
      updateSpace(project, space.id, (item) =>
        withoutOwnGrid(item, placedPart, catalog),
      ),
      space.id,
      { part: swapped, placement },
      { catalog, ids: [gridId, baseId] },
    );
  },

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

  setPartPinned: (project, command) =>
    keepingOthers(
      command,
      editPart(project, command.placedPartId, (placedPart) =>
        command.pinned
          ? withFixedPosition(placedPart, "must")
          : releasePin(placedPart),
      ),
    ),

  setPartSetting: (project, { placedPartId, setting, value }) =>
    editPart(project, placedPartId, (placedPart) => ({
      ...placedPart,
      settings: { ...placedPart.settings, [setting]: value },
    })),

  removePart: (project, command) => {
    const { placedPartId } = command;
    const found = findPart(project, placedPartId);
    return found === undefined
      ? unknownTarget("placedPart", placedPartId)
      : keepingOthers(
          command,
          draftOf(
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
          ),
        );
  },
};
