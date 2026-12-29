import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { Gap } from "@storagemaxxing/domain/Gap";
import { isGridKeptOnRefill } from "@storagemaxxing/domain/GridInstallation";
import type { SpaceId } from "@storagemaxxing/domain/Ids";
import { isKeptOnRefill } from "@storagemaxxing/domain/PlacedPart";
import { listScopeSpaces, type Project } from "@storagemaxxing/domain/Project";
import type { Scope } from "@storagemaxxing/domain/Scope";
import { partConflicts } from "./Conflicts";
import type { FillCatalog, FillSettings } from "./FillInput";
import { fillLayout, layoutGaps, type SpaceFill } from "./FillLayout";
import { countEffects } from "./KeepCounts";
import { resolveParts } from "./KeptParts";
import { modelSpace, withoutReplaced } from "./SpaceModel";
import { zoneConflicts } from "./ZoneConflicts";

/** A space, a group, or the project. */
export type FillScope = Exclude<Scope, { readonly kind: "zone" }>;

export type ScopeFill = {
  /** In project order. A space without a known space type is not in the list. */
  readonly spaces: readonly SpaceFill[];
  /** The "keep at least" rules that are not met after all spaces. */
  readonly effects: readonly ConstraintEffect[];
};

const idsOf = (project: Project): readonly string[] =>
  project.spaces.flatMap(({ layout }) => [
    ...layout.placedParts.map((placedPart) => placedPart.id),
    ...layout.gridInstallations.map((grid) => grid.id),
  ]);

const withFill = (project: Project, fill: SpaceFill): Project => ({
  ...project,
  spaces: project.spaces.map((space) =>
    space.id === fill.spaceId
      ? {
          ...space,
          layout: {
            ...space.layout,
            placedParts: fill.placedParts,
            gridInstallations: fill.gridInstallations,
          },
        }
      : space,
  ),
});

type Progress = {
  readonly project: Project;
  readonly spaces: readonly SpaceFill[];
};

const fillSpaces = (
  project: Project,
  spaceIds: readonly SpaceId[],
  input: { readonly catalog: FillCatalog; readonly settings: FillSettings },
): Progress =>
  spaceIds.reduce<Progress>(
    (progress, spaceId) => {
      const model = modelSpace(progress.project, spaceId);
      const original = project.spaces.find((item) => item.id === spaceId);
      if (model === null || original === undefined) return progress;
      const fill = fillLayout({
        project: progress.project,
        model,
        input,
        replaced: original.layout.placedParts.filter(
          (placedPart) => !isKeptOnRefill(placedPart),
        ),
        replacedGrids: original.layout.gridInstallations.filter(
          (grid) => !isGridKeptOnRefill(grid),
        ),
        taken: new Set([...idsOf(project), ...idsOf(progress.project)]),
      });
      return {
        project: withFill(progress.project, fill),
        spaces: [...progress.spaces, fill],
      };
    },
    { project: withoutReplaced(project, spaceIds), spaces: [] },
  );

/**
 * Fill one space. A "keep at least" rule counts the parts that the other
 * spaces of its scope have now. Returns `null` for an unknown space or
 * space type.
 */
export const fillSpace = (
  project: Project,
  spaceId: SpaceId,
  catalog: FillCatalog,
  settings: FillSettings,
): SpaceFill | null => {
  const done = fillSpaces(project, [spaceId], { catalog, settings });
  const fill = done.spaces[0];
  return fill === undefined
    ? null
    : {
        ...fill,
        effects: [
          ...fill.effects,
          ...countEffects(done.project, [spaceId], catalog),
        ],
      };
};

/**
 * Fill these spaces in project order, so that a "keep at least" count goes
 * from one space to the next.
 */
export const fillSpaceList = (
  project: Project,
  spaceIds: readonly SpaceId[],
  catalog: FillCatalog,
  settings: FillSettings,
): ScopeFill => {
  const ordered = project.spaces
    .map((space) => space.id)
    .filter((id) => spaceIds.includes(id));
  const done = fillSpaces(project, ordered, { catalog, settings });
  return {
    spaces: done.spaces,
    effects: countEffects(done.project, ordered, catalog),
  };
};

/** Fill the spaces of a scope in project order. */
export const fillScope = (
  project: Project,
  scope: FillScope,
  catalog: FillCatalog,
  settings: FillSettings,
): ScopeFill =>
  fillSpaceList(
    project,
    listScopeSpaces(project, scope).map((item) => item.id),
    catalog,
    settings,
  );

/** The problems of the saved layouts of these spaces, without a refill. */
export const layoutEffects = (
  project: Project,
  spaceIds: readonly SpaceId[],
  catalog: FillCatalog,
): readonly ConstraintEffect[] => [
  ...spaceIds.flatMap((spaceId) => {
    const model = modelSpace(project, spaceId);
    if (model === null) return [];
    const { placedParts, gridInstallations } = model.space.layout;
    const { parts } = resolveParts(placedParts, catalog, gridInstallations);
    return [
      ...partConflicts({ project, model, catalog }, parts),
      ...zoneConflicts(model),
    ];
  }),
  ...countEffects(project, spaceIds, catalog),
];

/** The gaps of the saved layout of one space, without a refill. */
export const spaceGaps = (
  project: Project,
  spaceId: SpaceId,
  catalog: FillCatalog,
  settings: Pick<FillSettings, "includeIllustrative">,
): readonly Gap[] | null => {
  const model = modelSpace(project, spaceId);
  if (model === null) return null;
  const { placedParts, gridInstallations } = model.space.layout;
  return layoutGaps(
    {
      project,
      model,
      input: { catalog, settings: { idSeed: "", ...settings } },
    },
    placedParts,
    gridInstallations,
  );
};
