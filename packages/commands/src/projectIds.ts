import type { Project } from "@storagemaxxing/domain/Project";
import { newIds } from "@storagemaxxing/fill/NewIds";

const idsOf = (items: readonly { readonly id: string }[]): readonly string[] =>
  items.map((item) => item.id);

const usedIds = (project: Project): ReadonlySet<string> =>
  new Set([
    ...idsOf(project.groups),
    ...idsOf(project.spaceTypes),
    ...idsOf(project.spaces),
    ...idsOf(project.rules),
    ...idsOf(project.inventory),
    ...project.spaces.flatMap(({ areas, obstructions, layout }) => [
      ...idsOf(areas),
      ...idsOf(obstructions),
      ...idsOf(layout.gridInstallations),
      ...idsOf(layout.placedParts),
      ...layout.placedParts.flatMap(
        (placedPart) => placedPart.settings.keepTogether?.groupId ?? [],
      ),
    ]),
  ]);

/**
 * IDs that no entity of the project has. Fill puts `-` after the seed, so the
 * `.` keeps these IDs different from the IDs of the refill.
 */
export const newProjectIds =
  (project: Project, idSeed: string) =>
  (count: number): readonly string[] =>
    newIds(`${idSeed}.`, count, usedIds(project));
