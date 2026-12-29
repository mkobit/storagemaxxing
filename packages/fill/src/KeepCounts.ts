import { placedPartFootprint } from "@storagemaxxing/catalog/placedPartFootprint";
import {
  listKeepAtLeastTotals,
  type KeepAtLeastRule,
} from "@storagemaxxing/domain/Rules";
import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { PlacedPartId, RuleId, SpaceId } from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Space } from "@storagemaxxing/domain/Planning";
import { listScopeSpaces, type Project } from "@storagemaxxing/domain/Project";
import { scopeMatchesContext, type Scope } from "@storagemaxxing/domain/Scope";
import { outlineContains } from "@storagemaxxing/geometry/Region";
import type { FillCatalog } from "./FillInput";
import type { PartDemand } from "./Pack";
import type { FillRegion } from "./Regions";
import { zoneContext } from "./SpaceModel";

/** The placed parts of one space that count for a rule. */
type SpaceQuantity = {
  readonly spaceId: SpaceId;
  readonly placedPartIds: readonly PlacedPartId[];
};

/** How a "keep at least" rule is met, or not met. */
export type QuantityResult = {
  readonly ruleId: RuleId;
  readonly isMet: boolean;
  /** Each space of the rule in project order, also a space that has none. */
  readonly spaces: readonly SpaceQuantity[];
};

/** A part is in a zone only with its complete footprint, not by its corner. */
const isInScope = (
  scope: Scope,
  space: Space,
  placedPart: PlacedPart,
  catalog: FillCatalog,
): boolean => {
  if (scope.kind !== "zone") return true;
  const zone = space.zones.find((item) => item.id === scope.zoneId);
  // Only a custom container needs the grids, and it does not count.
  const footprint = placedPartFootprint(placedPart, catalog, []);
  return (
    zone !== undefined &&
    footprint.ok &&
    outlineContains(zone.outline, footprint.nominal)
  );
};

const quantitiesOf = (
  project: Project,
  { scope, content }: KeepAtLeastRule,
  catalog: FillCatalog,
): readonly SpaceQuantity[] =>
  listScopeSpaces(project, scope).map((space) => ({
    spaceId: space.id,
    placedPartIds: space.layout.placedParts
      .filter(
        (placedPart) =>
          placedPart.kind === "catalog" &&
          placedPart.partId === content.partId &&
          isInScope(scope, space, placedPart, catalog),
      )
      .map((placedPart) => placedPart.id),
  }));

const partIdsIn = (spaces: readonly SpaceQuantity[]): readonly PlacedPartId[] =>
  spaces.flatMap((item) => item.placedPartIds);

/** What the rules still need from one region. */
export const regionDemands = (
  project: Project,
  space: Space,
  {
    region,
    placed,
  }: { readonly region: FillRegion; readonly placed: readonly PlacedPart[] },
  catalog: FillCatalog,
): readonly PartDemand[] => {
  const context = zoneContext(project, space, region.zoneIds);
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
    .map((item) => {
      const { partId, count, per } = item.content;
      const counted = quantitiesOf(current, item, catalog).filter(
        ({ spaceId }) => per === "total" || spaceId === space.id,
      );
      return { partId, count: count - partIdsIn(counted).length };
    });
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

const rulesOn = (
  project: Project,
  spaceIds: readonly SpaceId[],
): readonly KeepAtLeastRule[] =>
  listKeepAtLeastTotals(project.rules).filter((item) =>
    listScopeSpaces(project, item.scope).some((space) =>
      spaceIds.includes(space.id),
    ),
  );

/** The parts of each group that has too few. A total has only one group. */
const shortOf = (
  { scope, content }: KeepAtLeastRule,
  spaces: readonly SpaceQuantity[],
): readonly {
  readonly spaceId: SpaceId | undefined;
  readonly placedPartIds: readonly PlacedPartId[];
}[] => {
  const total = {
    spaceId:
      scope.kind === "space" || scope.kind === "zone"
        ? scope.spaceId
        : undefined,
    placedPartIds: partIdsIn(spaces),
  };
  return (content.per === "space" ? spaces : [total]).filter(
    ({ placedPartIds }) => placedPartIds.length < content.count,
  );
};

/**
 * The result of each quantity rule that covers one of these spaces. A result
 * has all spaces of its rule, because the other ones can have the parts.
 */
export const quantityResults = (
  project: Project,
  spaceIds: readonly SpaceId[],
  catalog: FillCatalog,
): readonly QuantityResult[] =>
  rulesOn(project, spaceIds).map((item) => {
    const spaces = quantitiesOf(project, item, catalog);
    return {
      ruleId: item.id,
      isMet: shortOf(item, spaces).length === 0,
      spaces,
    };
  });

/** The totals that are not met, and each of these spaces with too few parts. */
export const countEffects = (
  project: Project,
  spaceIds: readonly SpaceId[],
  catalog: FillCatalog,
): readonly ConstraintEffect[] =>
  rulesOn(project, spaceIds).flatMap((item) =>
    shortOf(item, quantitiesOf(project, item, catalog))
      .filter(
        ({ spaceId }) => spaceId === undefined || spaceIds.includes(spaceId),
      )
      .map((short): ConstraintEffect => ({
        status: "violated",
        reason: "count-not-met",
        target: { kind: "rule", ruleId: item.id },
        ...short,
      })),
  );
