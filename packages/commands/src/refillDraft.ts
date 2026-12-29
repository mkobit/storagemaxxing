import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import type { SpaceId } from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import { listScopeSpaces, type Project } from "@storagemaxxing/domain/Project";
import { fillSpaceList } from "@storagemaxxing/fill/Fill";
import { changedSpaces, withCountPartners } from "./affectedSpaces";
import type { Draft } from "./CommandHandler";
import { updateSpace, withPlacedParts } from "./editProject";
import { withRefillPartners } from "./inventoryPartners";
import type { CommandContext } from "./Plan";

type ReadyDraft = Extract<Draft, { readonly ok: true }>;

const refillIds = (
  before: Project,
  { project, refill }: ReadyDraft,
  context: CommandContext,
): readonly SpaceId[] => {
  if (refill === "none") return [];
  // An import fills its own spaces. The spaces that were there do not take its
  // parts, although they can share the count.
  if (refill !== "affected" && refill.kind === "spaces") {
    return withCountPartners(before, project, refill.spaceIds);
  }
  return withRefillPartners(
    before,
    project,
    refill === "affected"
      ? changedSpaces(before, project)
      : listScopeSpaces(project, refill).map((space) => space.id),
    context,
  );
};

/** Give each part on the held grid this origin. */
export const withHeld = (
  { project, hold }: Pick<ReadyDraft, "project" | "hold">,
  originOf: (placedPart: PlacedPart) => PlacedPart["origin"] = () => "user",
): Project =>
  hold === undefined
    ? project
    : updateSpace(project, hold.spaceId, (space) =>
        withPlacedParts(
          space,
          space.layout.placedParts.map((item) =>
            item.mount.kind !== "loose" &&
            item.mount.layoutGridId === hold.layoutGridId
              ? { ...item, origin: originOf(item) }
              : item,
          ),
        ),
      );

/** Fill the affected spaces one time, all in one pass. */
export const refillDraft = (
  before: Project,
  draft: ReadyDraft,
  context: CommandContext,
): Project => {
  const { catalog, idSeed, includeIllustrative } = context;
  const project = withHeld(draft);
  const { spaces: fills } = fillSpaceList(
    project,
    refillIds(before, draft, context),
    projectCatalog(project, catalog),
    { idSeed, includeIllustrative },
  );
  const filled = {
    ...project,
    spaces: project.spaces.map((space) => {
      const fill = fills.find((item) => item.spaceId === space.id);
      return fill === undefined
        ? space
        : {
            ...space,
            layout: {
              ...space.layout,
              grids: fill.grids,
              placedParts: fill.placedParts,
            },
          };
    }),
  };
  const origins = new Map(
    draft.project.spaces.flatMap((space) =>
      space.layout.placedParts.map((item) => [item.id, item.origin] as const),
    ),
  );
  return withHeld(
    { ...draft, project: filled },
    ({ id, origin }) => origins.get(id) ?? origin,
  );
};
