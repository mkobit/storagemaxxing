import type { SurfaceId } from "@storagemaxxing/domain/Ids";
import {
  listScopeSurfaces,
  type Project,
} from "@storagemaxxing/domain/Project";
import { fillSurfaceList } from "@storagemaxxing/fill/Fill";
import { changedSurfaces, withCountPartners } from "./affectedSurfaces";
import type { Draft } from "./CommandHandler";
import type { CommandContext } from "./Plan";

type ReadyDraft = Extract<Draft, { readonly ok: true }>;

const refillIds = (
  before: Project,
  { project, refill }: ReadyDraft,
): readonly SurfaceId[] => {
  if (refill === "none") return [];
  return withCountPartners(
    before,
    project,
    refill === "affected"
      ? changedSurfaces(before, project)
      : listScopeSurfaces(project, refill).map((surface) => surface.id),
  );
};

/** Fill the affected surfaces one time, all in one pass. */
export const refillDraft = (
  before: Project,
  draft: ReadyDraft,
  { catalog, idSeed, includeIllustrative }: CommandContext,
): Project => {
  const { project } = draft;
  const { surfaces: fills } = fillSurfaceList(
    project,
    refillIds(before, draft),
    catalog,
    { idSeed, includeIllustrative },
  );
  return {
    ...project,
    surfaces: project.surfaces.map((surface) => {
      const fill = fills.find((item) => item.surfaceId === surface.id);
      return fill === undefined
        ? surface
        : {
            ...surface,
            layout: {
              ...surface.layout,
              gridInstallations: fill.gridInstallations,
              placements: fill.placements,
            },
          };
    }),
  };
};
