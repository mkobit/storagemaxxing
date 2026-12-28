import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { Gap } from "@storagemaxxing/domain/Gap";
import { isGridKeptOnRefill } from "@storagemaxxing/domain/GridInstallation";
import type { SurfaceId } from "@storagemaxxing/domain/Ids";
import { isKeptOnRefill } from "@storagemaxxing/domain/Placement";
import {
  listScopeSurfaces,
  type Project,
} from "@storagemaxxing/domain/Project";
import type { Scope } from "@storagemaxxing/domain/Scope";
import { boxConflicts } from "./Conflicts";
import type { FillCatalog, FillSettings } from "./FillInput";
import { fillLayout, layoutGaps, type SurfaceFill } from "./FillLayout";
import { countEffects } from "./KeepCounts";
import { resolveBoxes } from "./KeptBoxes";
import { modelSurface, withoutReplaced } from "./SurfaceModel";

/** A surface, a group, or the project. */
export type FillScope = Exclude<Scope, { readonly kind: "area" }>;

export type ScopeFill = {
  /** In project order. A surface without a known shape is not in the list. */
  readonly surfaces: readonly SurfaceFill[];
  /** The "keep at least" rules that are not met after all surfaces. */
  readonly effects: readonly ConstraintEffect[];
};

const idsOf = (project: Project): readonly string[] =>
  project.surfaces.flatMap(({ layout }) => [
    ...layout.placements.map((placement) => placement.id),
    ...layout.gridInstallations.map((grid) => grid.id),
  ]);

const withFill = (project: Project, fill: SurfaceFill): Project => ({
  ...project,
  surfaces: project.surfaces.map((surface) =>
    surface.id === fill.surfaceId
      ? {
          ...surface,
          layout: {
            ...surface.layout,
            placements: fill.placements,
            gridInstallations: fill.gridInstallations,
          },
        }
      : surface,
  ),
});

type Progress = {
  readonly project: Project;
  readonly surfaces: readonly SurfaceFill[];
};

const fillSurfaces = (
  project: Project,
  surfaceIds: readonly SurfaceId[],
  input: { readonly catalog: FillCatalog; readonly settings: FillSettings },
): Progress =>
  surfaceIds.reduce<Progress>(
    (progress, surfaceId) => {
      const model = modelSurface(progress.project, surfaceId);
      const original = project.surfaces.find((item) => item.id === surfaceId);
      if (model === null || original === undefined) return progress;
      const fill = fillLayout({
        project: progress.project,
        model,
        input,
        replaced: original.layout.placements.filter(
          (placement) => !isKeptOnRefill(placement),
        ),
        replacedGrids: original.layout.gridInstallations.filter(
          (grid) => !isGridKeptOnRefill(grid),
        ),
        taken: new Set([...idsOf(project), ...idsOf(progress.project)]),
      });
      return {
        project: withFill(progress.project, fill),
        surfaces: [...progress.surfaces, fill],
      };
    },
    { project: withoutReplaced(project, surfaceIds), surfaces: [] },
  );

/**
 * Fill one surface. A "keep at least" rule counts the boxes that the other
 * surfaces of its scope have now. Returns `null` for an unknown surface or
 * shape.
 */
export const fillSurface = (
  project: Project,
  surfaceId: SurfaceId,
  catalog: FillCatalog,
  settings: FillSettings,
): SurfaceFill | null => {
  const done = fillSurfaces(project, [surfaceId], { catalog, settings });
  const fill = done.surfaces[0];
  return fill === undefined
    ? null
    : {
        ...fill,
        effects: [...fill.effects, ...countEffects(done.project, [surfaceId])],
      };
};

/**
 * Fill these surfaces in project order, so that a "keep at least" count goes
 * from one surface to the next.
 */
export const fillSurfaceList = (
  project: Project,
  surfaceIds: readonly SurfaceId[],
  catalog: FillCatalog,
  settings: FillSettings,
): ScopeFill => {
  const ordered = project.surfaces
    .map((surface) => surface.id)
    .filter((id) => surfaceIds.includes(id));
  const done = fillSurfaces(project, ordered, { catalog, settings });
  return {
    surfaces: done.surfaces,
    effects: countEffects(done.project, ordered),
  };
};

/** Fill the surfaces of a scope in project order. */
export const fillScope = (
  project: Project,
  scope: FillScope,
  catalog: FillCatalog,
  settings: FillSettings,
): ScopeFill =>
  fillSurfaceList(
    project,
    listScopeSurfaces(project, scope).map((item) => item.id),
    catalog,
    settings,
  );

/** The problems of the saved layouts of these surfaces, without a refill. */
export const layoutEffects = (
  project: Project,
  surfaceIds: readonly SurfaceId[],
  catalog: FillCatalog,
): readonly ConstraintEffect[] => [
  ...surfaceIds.flatMap((surfaceId) => {
    const model = modelSurface(project, surfaceId);
    if (model === null) return [];
    const { placements, gridInstallations } = model.surface.layout;
    const { boxes } = resolveBoxes(placements, catalog, gridInstallations);
    return boxConflicts({ project, model, catalog }, boxes);
  }),
  ...countEffects(project, surfaceIds),
];

/** The gaps of the saved layout of one surface, without a refill. */
export const surfaceGaps = (
  project: Project,
  surfaceId: SurfaceId,
  catalog: FillCatalog,
  settings: Pick<FillSettings, "includeIllustrative">,
): readonly Gap[] | null => {
  const model = modelSurface(project, surfaceId);
  if (model === null) return null;
  const { placements, gridInstallations } = model.surface.layout;
  return layoutGaps(
    {
      project,
      model,
      input: { catalog, settings: { idSeed: "", ...settings } },
    },
    placements,
    gridInstallations,
  );
};
