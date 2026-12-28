import {
  listKeepAtLeastTotals,
  type KeepAtLeastConstraint,
} from "@storagemaxxing/domain/Constraints";
import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { AreaId, SurfaceId } from "@storagemaxxing/domain/Ids";
import type { Placement } from "@storagemaxxing/domain/Placement";
import type { Surface } from "@storagemaxxing/domain/Planning";
import {
  listScopeSurfaces,
  type Project,
} from "@storagemaxxing/domain/Project";
import { scopeMatchesContext, type Scope } from "@storagemaxxing/domain/Scope";
import { boxContains, toFillBox } from "./Boxes";
import type { PartDemand } from "./Pack";
import { areaContext } from "./SurfaceModel";

const areaOf = (surface: Surface, placement: Placement): AreaId | undefined => {
  const { x, y } = placement.position;
  return surface.areas.find((area) =>
    boxContains(toFillBox(area.outline), { x0: x, y0: y, x1: x, y1: y }),
  )?.id;
};

/** The placements that count for one rule. */
const countedFor = (
  project: Project,
  { scope, rule }: KeepAtLeastConstraint,
): readonly Placement[] =>
  project.surfaces.flatMap((surface) =>
    surface.layout.placements.filter(
      (placement) =>
        placement.kind === "catalog" &&
        placement.partId === rule.partId &&
        scopeMatchesContext(
          scope,
          areaContext(project, surface, areaOf(surface, placement)),
        ),
    ),
  );

/** What the rules still need from one area. */
export const areaDemands = (
  project: Project,
  surface: Surface,
  areaId: AreaId,
  placed: readonly Placement[],
): readonly PartDemand[] => {
  const context = areaContext(project, surface, areaId);
  const current: Project = {
    ...project,
    surfaces: project.surfaces.map((item) =>
      item.id === surface.id
        ? {
            ...item,
            layout: {
              ...item.layout,
              placements: [...item.layout.placements, ...placed],
            },
          }
        : item,
    ),
  };
  const open = listKeepAtLeastTotals(project.constraints)
    .filter((item) => scopeMatchesContext(item.scope, context))
    .map((item) => ({
      partId: item.rule.partId,
      count: item.rule.count - countedFor(current, item).length,
    }));
  return [...new Set(open.map((demand) => demand.partId))].map((partId) => ({
    partId,
    count: Math.max(
      0,
      ...open
        .filter((demand) => demand.partId === partId)
        .map((demand) => demand.count),
    ),
  }));
};

const surfaceOfScope = (scope: Scope): SurfaceId | undefined =>
  scope.kind === "surface" || scope.kind === "area"
    ? scope.surfaceId
    : undefined;

/** The rules that cover one of these surfaces and do not have their count. */
export const countEffects = (
  project: Project,
  surfaceIds: readonly SurfaceId[],
): readonly ConstraintEffect[] =>
  listKeepAtLeastTotals(project.constraints)
    .filter((item) =>
      listScopeSurfaces(project, item.scope).some((surface) =>
        surfaceIds.includes(surface.id),
      ),
    )
    .flatMap((item): readonly ConstraintEffect[] => {
      const counted = countedFor(project, item);
      return counted.length >= item.rule.count
        ? []
        : [
            {
              status: "violated",
              reason: "count-not-met",
              target: { kind: "rule", constraintId: item.id },
              surfaceId: surfaceOfScope(item.scope),
              placementIds: counted.map((placement) => placement.id),
            },
          ];
    });
