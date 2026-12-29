import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import type { SpaceId } from "@storagemaxxing/domain/Ids";
import { listScopeSpaces, type Project } from "@storagemaxxing/domain/Project";
import { fillSpaceList } from "@storagemaxxing/fill/Fill";
import { changedSpaces, withCountPartners } from "./affectedSpaces";
import type { Draft } from "./CommandHandler";
import type { CommandContext } from "./Plan";

type ReadyDraft = Extract<Draft, { readonly ok: true }>;

const refillIds = (
  before: Project,
  { project, refill }: ReadyDraft,
): readonly SpaceId[] => {
  if (refill === "none") return [];
  return withCountPartners(
    before,
    project,
    refill === "affected"
      ? changedSpaces(before, project)
      : listScopeSpaces(project, refill).map((space) => space.id),
  );
};

/** Fill the affected spaces one time, all in one pass. */
export const refillDraft = (
  before: Project,
  draft: ReadyDraft,
  { catalog, idSeed, includeIllustrative }: CommandContext,
): Project => {
  const { project } = draft;
  const { spaces: fills } = fillSpaceList(
    project,
    refillIds(before, draft),
    projectCatalog(project, catalog),
    { idSeed, includeIllustrative },
  );
  return {
    ...project,
    spaces: project.spaces.map((space) => {
      const fill = fills.find((item) => item.spaceId === space.id);
      return fill === undefined
        ? space
        : {
            ...space,
            layout: {
              ...space.layout,
              gridInstallations: fill.gridInstallations,
              placedParts: fill.placedParts,
            },
          };
    }),
  };
};
