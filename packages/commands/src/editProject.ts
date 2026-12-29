import type { SpaceId, SpaceTypeId } from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";

export const findSpace = (project: Project, id: SpaceId): Space | undefined =>
  project.spaces.find((item) => item.id === id);

export const updateSpace = (
  project: Project,
  id: SpaceId,
  change: (space: Space) => Space,
): Project => ({
  ...project,
  spaces: project.spaces.map((space) =>
    space.id === id ? change(space) : space,
  ),
});

export const withPlacedParts = (
  space: Space,
  placedParts: readonly PlacedPart[],
): Space => ({ ...space, layout: { ...space.layout, placedParts } });

/** Change each placed part. A space without a changed placed part stays the same. */
export const mapPlacedParts = (
  project: Project,
  change: (placedPart: PlacedPart) => PlacedPart,
): Project => ({
  ...project,
  spaces: project.spaces.map((space) => {
    const { placedParts } = space.layout;
    const next = placedParts.map(change);
    return next.every((placedPart, index) => placedPart === placedParts[index])
      ? space
      : withPlacedParts(space, next);
  }),
});

export const withoutKeepTogether = (placedPart: PlacedPart): PlacedPart => {
  const { keepTogether, ...settings } = placedPart.settings;
  return keepTogether === undefined ? placedPart : { ...placedPart, settings };
};

/** A keep-together group needs two parts, so the last part leaves its group. */
export const dissolveSmallGroups = (project: Project): Project => {
  const groupIds = project.spaces.flatMap(({ layout }) =>
    layout.placedParts.flatMap(
      (placedPart) => placedPart.settings.keepTogether?.groupId ?? [],
    ),
  );
  const small = new Set(
    groupIds.filter((id) => groupIds.indexOf(id) === groupIds.lastIndexOf(id)),
  );
  return mapPlacedParts(project, (placedPart) => {
    const id = placedPart.settings.keepTogether?.groupId;
    return id !== undefined && small.has(id)
      ? withoutKeepTogether(placedPart)
      : placedPart;
  });
};

export const dropUnusedSpaceType = (
  project: Project,
  spaceTypeId: SpaceTypeId,
): Project =>
  project.spaces.some((space) => space.spaceTypeId === spaceTypeId)
    ? project
    : {
        ...project,
        spaceTypes: project.spaceTypes.filter(
          (spaceType) => spaceType.id !== spaceTypeId,
        ),
      };
