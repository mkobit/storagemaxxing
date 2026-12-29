import { placedPartFootprint } from "@storagemaxxing/catalog/placedPartFootprint";
import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import {
  listKeepAtLeastTotals,
  resolveHardChoice,
  type Rule,
} from "@storagemaxxing/domain/Rules";
import type {
  ConstraintEffect,
  SpaceChange,
  SpaceEffect,
} from "@storagemaxxing/domain/Effects";
import { GAP_REASON_PRECEDENCE } from "@storagemaxxing/domain/Gap";
import type { SpaceId } from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Space, SpaceType } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSameData } from "@storagemaxxing/domain/SameData";
import { layoutEffects, spaceGaps } from "@storagemaxxing/fill/Fill";
import { modelSpace, zoneContext } from "@storagemaxxing/fill/SpaceModel";
import { outlineArea } from "@storagemaxxing/geometry/Outline";
import {
  allSpaceIds,
  changedSpaces,
  coversSpace,
  withCountPartners,
} from "./affectedSpaces";
import { recountedSpaces } from "./inventoryPartners";
import type { LayoutView, PlanEffects } from "./Plan";

type SizedSpace = {
  readonly space: Space;
  readonly spaceType: SpaceType | undefined;
};

const sized = (project: Project, id: SpaceId): SizedSpace | undefined => {
  const space = project.spaces.find((item) => item.id === id);
  return (
    space && {
      space,
      spaceType: project.spaceTypes.find(
        (item) => item.id === space.spaceTypeId,
      ),
    }
  );
};

const isSameSize = (a: SizedSpace, b: SizedSpace): boolean =>
  isSameData(a.spaceType?.outline, b.spaceType?.outline) &&
  a.spaceType?.usableHeight === b.spaceType?.usableHeight;

const changeOf = (
  old: SizedSpace | undefined,
  next: SizedSpace | undefined,
): SpaceChange | null => {
  if (old === undefined) return "added";
  if (next === undefined) return "removed";
  if (!isSameSize(old, next)) return "resized";
  return isSameData(old.space, next.space) ? null : "changed";
};

const placedPartsOf = (item: SizedSpace | undefined): readonly PlacedPart[] =>
  item?.space.layout.placedParts ?? [];

/** The corner and the rotation of a part on the space, also with its base. */
const placeOf = (
  item: SizedSpace | undefined,
  placedPart: PlacedPart,
  { catalog }: LayoutView,
) => {
  const footprint = placedPartFootprint(
    placedPart,
    catalog,
    item?.space.layout.grids ?? [],
  );
  return footprint.ok
    ? [footprint.occupied.x, footprint.occupied.y, footprint.rotation]
    : [placedPart.mount, placedPart.rotation];
};

const placedPartCounts = (
  oldSpace: SizedSpace | undefined,
  nextSpace: SizedSpace | undefined,
  view: LayoutView,
) => {
  const old = placedPartsOf(oldSpace);
  const next = placedPartsOf(nextSpace);
  const before = new Map(old.map((item) => [item.id, item]));
  const after = new Set(next.map((item) => item.id));
  return {
    placedPartsAdded: next.filter((item) => !before.has(item.id)).length,
    placedPartsRemoved: old.filter((item) => !after.has(item.id)).length,
    placedPartsMoved: next.filter((item) => {
      const from = before.get(item.id);
      return (
        from !== undefined &&
        !isSameData(
          placeOf(oldSpace, from, view),
          placeOf(nextSpace, item, view),
        )
      );
    }).length,
  };
};

/** The total area of each gap reason, in the order of precedence. */
const gapAreas = (
  project: Project,
  id: SpaceId,
  { catalog, includeIllustrative }: LayoutView,
): readonly number[] => {
  const gaps =
    spaceGaps(project, id, projectCatalog(project, catalog), {
      includeIllustrative,
    }) ?? [];
  return GAP_REASON_PRECEDENCE.map((reason) =>
    gaps
      .filter((gap) => gap.reason === reason)
      .reduce((total, gap) => total + outlineArea(gap.outline), 0),
  );
};

const spaceEffects = (
  before: Project,
  after: Project,
  changed: readonly SpaceId[],
  view: LayoutView,
): readonly SpaceEffect[] =>
  allSpaceIds(before, after).flatMap((spaceId) => {
    const old = sized(before, spaceId);
    const next = sized(after, spaceId);
    const change = changeOf(old, next);
    const gapAreaChanged =
      changed.includes(spaceId) &&
      !isSameData(
        gapAreas(before, spaceId, view),
        gapAreas(after, spaceId, view),
      );
    return change === null && !gapAreaChanged
      ? []
      : [
          {
            spaceId,
            change: change ?? "changed",
            ...placedPartCounts(old, next, view),
            gapAreaChanged,
          },
        ];
  });

/** The hard choices and the counts that apply to these spaces. */
const rulesInForce = (
  project: Project,
  spaces: readonly Space[],
): readonly Rule[] => {
  const nearest = spaces.flatMap((space) =>
    (modelSpace(project, space.id)?.regions ?? []).map(({ zoneIds }) =>
      resolveHardChoice(project.rules, zoneContext(project, space, zoneIds)),
    ),
  );
  const counts = listKeepAtLeastTotals(project.rules).filter((rule) =>
    spaces.some((space) => coversSpace(project, space, rule)),
  );
  const ids = new Set([...nearest, ...counts].map((rule) => rule?.id));
  return project.rules.filter((rule) => ids.has(rule.id));
};

/** The conflicts of these spaces, and the rules in force that are met. */
const constraintEffects = (
  project: Project,
  spaceIds: readonly SpaceId[],
  view: LayoutView,
): readonly ConstraintEffect[] => {
  const catalog = projectCatalog(project, view.catalog);
  // A rule can be met here and broken on another space of its scope.
  const broken = new Set(
    layoutEffects(
      project,
      project.spaces.map((space) => space.id),
      catalog,
    ).flatMap(({ target }) => (target.kind === "rule" ? [target.ruleId] : [])),
  );
  const spaces = project.spaces.filter((item) => spaceIds.includes(item.id));
  return [
    ...layoutEffects(project, spaceIds, catalog),
    ...rulesInForce(project, spaces)
      .filter((rule) => !broken.has(rule.id))
      .map((rule): ConstraintEffect => ({
        status: "satisfied",
        target: { kind: "rule", ruleId: rule.id },
        placedPartIds: [],
      })),
  ];
};

/** What is different between two versions of a project. */
export const planEffects = (
  before: Project,
  after: Project,
  view: LayoutView,
): PlanEffects => {
  const changed = changedSpaces(before, after);
  const affected = withCountPartners(before, after, [
    ...changed,
    ...recountedSpaces(before, after, view.catalog.systems),
  ]);
  return {
    spaceEffects: spaceEffects(before, after, changed, view),
    constraintEffects:
      affected.length === 0 ? [] : constraintEffects(after, affected, view),
  };
};
