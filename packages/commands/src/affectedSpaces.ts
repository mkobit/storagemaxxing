import { listKeepAtLeastTotals, type Rule } from "@storagemaxxing/domain/Rules";
import type { SpaceId } from "@storagemaxxing/domain/Ids";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSameData } from "@storagemaxxing/domain/SameData";
import { scopeMatchesContext } from "@storagemaxxing/domain/Scope";
import { areaContext } from "@storagemaxxing/fill/SpaceModel";

export const coversSpace = (
  project: Project,
  space: Space,
  { scope }: Rule,
): boolean =>
  [undefined, ...space.areas.map((area) => area.id)].some((areaId) =>
    scopeMatchesContext(scope, areaContext(project, space, areaId)),
  );

/** All that the layout and the gaps of a space depend on. No names. */
const layoutInputs = (project: Project, id: SpaceId) => {
  const space = project.spaces.find((item) => item.id === id);
  if (space === undefined) return null;
  const spaceType = project.spaceTypes.find(
    (item) => item.id === space.spaceTypeId,
  );
  return {
    outline: spaceType?.outline,
    usableHeight: spaceType?.usableHeight,
    areas: space.areas.map((area) => [area.id, area.outline]),
    obstructions: space.obstructions.map(({ outline, maxAllowedHeight }) => [
      outline,
      maxAllowedHeight,
    ]),
    layout: space.layout,
    // A new part or a corrected size can change the layout of each space.
    importedParts: project.importedSystems.flatMap(({ parts }) =>
      parts.map(({ id, size, clearancePerSide, gridFootprint }) => [
        id,
        size,
        clearancePerSide,
        gridFootprint,
      ]),
    ),
    rules: project.rules
      .filter((rule) => coversSpace(project, space, rule))
      .map(({ scope, strength, content }) => [scope, strength, content]),
  };
};

/** The spaces of the two projects, in project order. */
export const allSpaceIds = (
  before: Project,
  after: Project,
): readonly SpaceId[] => [
  ...new Set([...before.spaces, ...after.spaces].map((space) => space.id)),
];

/** The spaces whose layout, or a thing that it depends on, is different. */
export const changedSpaces = (
  before: Project,
  after: Project,
): readonly SpaceId[] =>
  allSpaceIds(before, after).filter(
    (id) => !isSameData(layoutInputs(before, id), layoutInputs(after, id)),
  );

const countPartners = (
  project: Project,
  ids: readonly SpaceId[],
): readonly SpaceId[] =>
  listKeepAtLeastTotals(project.rules).flatMap((rule) => {
    const covered = project.spaces
      .filter((space) => coversSpace(project, space, rule))
      .map((space) => space.id);
    return covered.some((id) => ids.includes(id)) ? covered : [];
  });

/**
 * `ids` and the spaces that share a "keep at least" total with one of them,
 * before or after the change, in the project order of `after`.
 */
export const withCountPartners = (
  before: Project,
  after: Project,
  ids: readonly SpaceId[],
): readonly SpaceId[] => {
  const all = new Set([
    ...ids,
    ...countPartners(before, ids),
    ...countPartners(after, ids),
  ]);
  return after.spaces.map((space) => space.id).filter((id) => all.has(id));
};
