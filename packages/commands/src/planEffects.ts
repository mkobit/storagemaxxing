import {
  listKeepAtLeastTotals,
  type Constraint,
} from "@storagemaxxing/domain/Constraints";
import type {
  ConstraintEffect,
  SurfaceChange,
  SurfaceEffect,
} from "@storagemaxxing/domain/Effects";
import { GAP_REASON_PRECEDENCE } from "@storagemaxxing/domain/Gap";
import type { SurfaceId } from "@storagemaxxing/domain/Ids";
import type { Placement } from "@storagemaxxing/domain/Placement";
import type { Surface, SurfaceShape } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSameData } from "@storagemaxxing/domain/SameData";
import { resolveNearestScoped } from "@storagemaxxing/domain/Scope";
import { layoutEffects, surfaceGaps } from "@storagemaxxing/fill/Fill";
import { areaContext } from "@storagemaxxing/fill/SurfaceModel";
import { outlineArea } from "@storagemaxxing/geometry/Outline";
import {
  allSurfaceIds,
  changedSurfaces,
  coversSurface,
  withCountPartners,
} from "./affectedSurfaces";
import type { LayoutView, PlanEffects } from "./Plan";

type ShapedSurface = {
  readonly surface: Surface;
  readonly shape: SurfaceShape | undefined;
};

const shaped = (project: Project, id: SurfaceId): ShapedSurface | undefined => {
  const surface = project.surfaces.find((item) => item.id === id);
  return (
    surface && {
      surface,
      shape: project.surfaceShapes.find((item) => item.id === surface.shapeId),
    }
  );
};

const isSameSize = (a: ShapedSurface, b: ShapedSurface): boolean =>
  isSameData(a.shape?.outline, b.shape?.outline) &&
  a.shape?.usableHeight === b.shape?.usableHeight;

const changeOf = (
  old: ShapedSurface | undefined,
  next: ShapedSurface | undefined,
): SurfaceChange | null => {
  if (old === undefined) return "added";
  if (next === undefined) return "removed";
  if (!isSameSize(old, next)) return "resized";
  return isSameData(old.surface, next.surface) ? null : "changed";
};

const placementsOf = (item: ShapedSurface | undefined): readonly Placement[] =>
  item?.surface.layout.placements ?? [];

const placementCounts = (
  oldSurface: ShapedSurface | undefined,
  nextSurface: ShapedSurface | undefined,
) => {
  const old = placementsOf(oldSurface);
  const next = placementsOf(nextSurface);
  const before = new Map(old.map((item) => [item.id, item]));
  const after = new Set(next.map((item) => item.id));
  return {
    placementsAdded: next.filter((item) => !before.has(item.id)).length,
    placementsRemoved: old.filter((item) => !after.has(item.id)).length,
    placementsMoved: next.filter((item) => {
      const from = before.get(item.id);
      return (
        from !== undefined &&
        (from.rotation !== item.rotation ||
          !isSameData(from.position, item.position))
      );
    }).length,
  };
};

/** The total area of each gap reason, in the order of precedence. */
const gapAreas = (
  project: Project,
  id: SurfaceId,
  { catalog, includeIllustrative }: LayoutView,
): readonly number[] => {
  const gaps = surfaceGaps(project, id, catalog, { includeIllustrative }) ?? [];
  return GAP_REASON_PRECEDENCE.map((reason) =>
    gaps
      .filter((gap) => gap.reason === reason)
      .reduce((total, gap) => total + outlineArea(gap.outline), 0),
  );
};

const surfaceEffects = (
  before: Project,
  after: Project,
  changed: readonly SurfaceId[],
  view: LayoutView,
): readonly SurfaceEffect[] =>
  allSurfaceIds(before, after).flatMap((surfaceId) => {
    const old = shaped(before, surfaceId);
    const next = shaped(after, surfaceId);
    const change = changeOf(old, next);
    const gapAreaChanged =
      changed.includes(surfaceId) &&
      !isSameData(
        gapAreas(before, surfaceId, view),
        gapAreas(after, surfaceId, view),
      );
    return change === null && !gapAreaChanged
      ? []
      : [
          {
            surfaceId,
            change: change ?? "changed",
            ...placementCounts(old, next),
            gapAreaChanged,
          },
        ];
  });

/** The hard systems rules and the counts that apply to these surfaces. */
const rulesInForce = (
  project: Project,
  surfaces: readonly Surface[],
): readonly Constraint[] => {
  const systems = project.constraints.filter(
    ({ strength, rule }) =>
      strength === "hard" && rule.kind === "allowedSystems",
  );
  const nearest = surfaces.flatMap((surface) =>
    surface.areas.map(({ id }) =>
      resolveNearestScoped(systems, areaContext(project, surface, id)),
    ),
  );
  const counts = listKeepAtLeastTotals(project.constraints).filter((rule) =>
    surfaces.some((surface) => coversSurface(project, surface, rule)),
  );
  const ids = new Set([...nearest, ...counts].map((rule) => rule?.id));
  return project.constraints.filter((rule) => ids.has(rule.id));
};

/** The conflicts of these surfaces, and the rules in force that are met. */
const constraintEffects = (
  project: Project,
  surfaceIds: readonly SurfaceId[],
  { catalog }: LayoutView,
): readonly ConstraintEffect[] => {
  // A rule can be met here and broken on another surface of its scope.
  const broken = new Set(
    layoutEffects(
      project,
      project.surfaces.map((surface) => surface.id),
      catalog,
    ).flatMap(({ target }) =>
      target.kind === "rule" ? [target.constraintId] : [],
    ),
  );
  const surfaces = project.surfaces.filter((item) =>
    surfaceIds.includes(item.id),
  );
  return [
    ...layoutEffects(project, surfaceIds, catalog),
    ...rulesInForce(project, surfaces)
      .filter((rule) => !broken.has(rule.id))
      .map((rule): ConstraintEffect => ({
        status: "satisfied",
        target: { kind: "rule", constraintId: rule.id },
        placementIds: [],
      })),
  ];
};

/** What is different between two versions of a project. */
export const planEffects = (
  before: Project,
  after: Project,
  view: LayoutView,
): PlanEffects => {
  const changed = changedSurfaces(before, after);
  const affected = withCountPartners(before, after, changed);
  return {
    surfaceEffects: surfaceEffects(before, after, changed, view),
    constraintEffects:
      affected.length === 0 ? [] : constraintEffects(after, affected, view),
  };
};
