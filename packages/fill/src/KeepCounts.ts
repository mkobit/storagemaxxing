import {
  listKeepAtLeastTotals,
  type KeepAtLeastRule,
} from "@storagemaxxing/domain/Rules";
import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { AreaId, SpaceId } from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Space } from "@storagemaxxing/domain/Planning";
import { listScopeSpaces, type Project } from "@storagemaxxing/domain/Project";
import { scopeMatchesContext, type Scope } from "@storagemaxxing/domain/Scope";
import { boxContains, toFillBox } from "./Boxes";
import type { PartDemand } from "./Pack";
import { areaContext } from "./SpaceModel";

const areaOf = (space: Space, placedPart: PlacedPart): AreaId | undefined => {
  const { x, y } = placedPart.position;
  return space.areas.find((area) =>
    boxContains(toFillBox(area.outline), { x0: x, y0: y, x1: x, y1: y }),
  )?.id;
};

/** The placed parts that count for one rule. */
const countedFor = (
  project: Project,
  { scope, content }: KeepAtLeastRule,
): readonly PlacedPart[] =>
  project.spaces.flatMap((space) =>
    space.layout.placedParts.filter(
      (placedPart) =>
        placedPart.kind === "catalog" &&
        placedPart.partId === content.partId &&
        scopeMatchesContext(
          scope,
          areaContext(project, space, areaOf(space, placedPart)),
        ),
    ),
  );

/** What the rules still need from one area. */
export const areaDemands = (
  project: Project,
  space: Space,
  areaId: AreaId,
  placed: readonly PlacedPart[],
): readonly PartDemand[] => {
  const context = areaContext(project, space, areaId);
  const current: Project = {
    ...project,
    spaces: project.spaces.map((item) =>
      item.id === space.id
        ? {
            ...item,
            layout: {
              ...item.layout,
              placedParts: [...item.layout.placedParts, ...placed],
            },
          }
        : item,
    ),
  };
  const open = listKeepAtLeastTotals(project.rules)
    .filter((item) => scopeMatchesContext(item.scope, context))
    .map((item) => ({
      partId: item.content.partId,
      count: item.content.count - countedFor(current, item).length,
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

const spaceOfScope = (scope: Scope): SpaceId | undefined =>
  scope.kind === "space" || scope.kind === "area" ? scope.spaceId : undefined;

/** The rules that cover one of these spaces and do not have their count. */
export const countEffects = (
  project: Project,
  spaceIds: readonly SpaceId[],
): readonly ConstraintEffect[] =>
  listKeepAtLeastTotals(project.rules)
    .filter((item) =>
      listScopeSpaces(project, item.scope).some((space) =>
        spaceIds.includes(space.id),
      ),
    )
    .flatMap((item): readonly ConstraintEffect[] => {
      const counted = countedFor(project, item);
      return counted.length >= item.content.count
        ? []
        : [
            {
              status: "violated",
              reason: "count-not-met",
              target: { kind: "rule", ruleId: item.id },
              spaceId: spaceOfScope(item.scope),
              placedPartIds: counted.map((placedPart) => placedPart.id),
            },
          ];
    });
