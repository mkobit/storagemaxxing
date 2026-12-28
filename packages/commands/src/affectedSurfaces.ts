import {
  listKeepAtLeastTotals,
  type Constraint,
} from "@storagemaxxing/domain/Constraints";
import type { SurfaceId } from "@storagemaxxing/domain/Ids";
import type { Surface } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSameData } from "@storagemaxxing/domain/SameData";
import { scopeMatchesContext } from "@storagemaxxing/domain/Scope";
import { areaContext } from "@storagemaxxing/fill/SurfaceModel";

export const coversSurface = (
  project: Project,
  surface: Surface,
  { scope }: Constraint,
): boolean =>
  [undefined, ...surface.areas.map((area) => area.id)].some((areaId) =>
    scopeMatchesContext(scope, areaContext(project, surface, areaId)),
  );

/** All that the layout and the gaps of a surface depend on. No names. */
const layoutInputs = (project: Project, id: SurfaceId) => {
  const surface = project.surfaces.find((item) => item.id === id);
  if (surface === undefined) return null;
  const shape = project.surfaceShapes.find(
    (item) => item.id === surface.shapeId,
  );
  return {
    outline: shape?.outline,
    usableHeight: shape?.usableHeight,
    areas: surface.areas.map((area) => [area.id, area.outline]),
    obstructions: surface.obstructions.map(({ outline, maxAllowedHeight }) => [
      outline,
      maxAllowedHeight,
    ]),
    layout: surface.layout,
    rules: project.constraints
      .filter((constraint) => coversSurface(project, surface, constraint))
      .map(({ scope, strength, rule }) => [scope, strength, rule]),
  };
};

/** The surfaces of the two projects, in project order. */
export const allSurfaceIds = (
  before: Project,
  after: Project,
): readonly SurfaceId[] => [
  ...new Set(
    [...before.surfaces, ...after.surfaces].map((surface) => surface.id),
  ),
];

/** The surfaces whose layout, or a thing that it depends on, is different. */
export const changedSurfaces = (
  before: Project,
  after: Project,
): readonly SurfaceId[] =>
  allSurfaceIds(before, after).filter(
    (id) => !isSameData(layoutInputs(before, id), layoutInputs(after, id)),
  );

const countPartners = (
  project: Project,
  ids: readonly SurfaceId[],
): readonly SurfaceId[] =>
  listKeepAtLeastTotals(project.constraints).flatMap((rule) => {
    const covered = project.surfaces
      .filter((surface) => coversSurface(project, surface, rule))
      .map((surface) => surface.id);
    return covered.some((id) => ids.includes(id)) ? covered : [];
  });

/**
 * `ids` and the surfaces that share a "keep at least" total with one of them,
 * before or after the change, in the project order of `after`.
 */
export const withCountPartners = (
  before: Project,
  after: Project,
  ids: readonly SurfaceId[],
): readonly SurfaceId[] => {
  const all = new Set([
    ...ids,
    ...countPartners(before, ids),
    ...countPartners(after, ids),
  ]);
  return after.surfaces
    .map((surface) => surface.id)
    .filter((id) => all.has(id));
};
