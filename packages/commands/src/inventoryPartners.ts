import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import type { PartId, SpaceId } from "@storagemaxxing/domain/Ids";
import type { ContainerPart } from "@storagemaxxing/domain/Part";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSameData } from "@storagemaxxing/domain/SameData";
import type { System } from "@storagemaxxing/domain/System";
import { allowedContainers } from "@storagemaxxing/fill/AllowedParts";
import { modelSpace } from "@storagemaxxing/fill/SpaceModel";
import { withCountPartners } from "./affectedSpaces";
import type { CommandContext } from "./Plan";

/** The parts whose count is not the same in the two versions. */
const recountedParts = (
  before: Project,
  after: Project,
  systems: readonly System[],
): readonly PartId[] => {
  const [old, next] = [before, after].map(
    (project) =>
      new Map(
        listPartCounts(project, systems).map(({ partId, count }) => [
          partId,
          count,
        ]),
      ),
  );
  return [...new Set([...old.keys(), ...next.keys()])].filter(
    (partId) => old.get(partId) !== next.get(partId),
  );
};

/** The spaces that have a part whose count changed. */
export const recountedSpaces = (
  before: Project,
  after: Project,
  systems: readonly System[],
): readonly SpaceId[] => {
  const recounted = recountedParts(before, after, systems);
  return listPartCounts(after, systems)
    .filter(({ partId }) => recounted.includes(partId))
    .flatMap(({ spaces }) => spaces.map((space) => space.spaceId));
};

type Share = {
  readonly partId: PartId;
  readonly spaceIds: readonly SpaceId[];
};

/** The part, and each base that fill can put below it. */
const withBases = ({ id, mounts }: ContainerPart): readonly PartId[] => [
  id,
  ...mounts.flatMap((mount) =>
    mount.kind === "base" ? [mount.basePartId] : [],
  ),
];

/** For each part with a count: the spaces that have it, or can get it. */
const listShares = (
  project: Project,
  { catalog: builtIn, idSeed, includeIllustrative }: CommandContext,
): readonly Share[] => {
  const catalog = projectCatalog(project, builtIn);
  const settings = { idSeed, includeIllustrative };
  const counts = listPartCounts(project, catalog.systems);
  if (counts.length === 0) return [];
  const possible = project.spaces.map((space) => {
    const model = modelSpace(project, space.id);
    const parts = (model?.regions ?? []).flatMap((region) =>
      model === null
        ? []
        : allowedContainers(project, model, region, { catalog, settings }),
    );
    return { spaceId: space.id, partIds: new Set(parts.flatMap(withBases)) };
  });
  return counts.map(({ partId, spaces }) => ({
    partId,
    spaceIds: [...spaces, ...possible.filter((s) => s.partIds.has(partId))].map(
      (space) => space.spaceId,
    ),
  }));
};

/**
 * The spaces to refill when `ids` change. Spaces that can use the same part of
 * the inventory share its count, and spaces with the same "keep at least" rule
 * share its total. A part that one of them frees or uses can thus change the
 * others, also through a third space.
 */
export const withRefillPartners = (
  before: Project,
  after: Project,
  ids: readonly SpaceId[],
  context: CommandContext,
): readonly SpaceId[] => {
  const shares = [before, after].flatMap((item) => listShares(item, context));
  const extend = (current: readonly SpaceId[]): readonly SpaceId[] => {
    const shared = shares.filter(({ spaceIds }) =>
      spaceIds.some((id) => current.includes(id)),
    );
    const next = withCountPartners(before, after, [
      ...current,
      ...shared.flatMap(({ spaceIds }) => spaceIds),
    ]);
    return isSameData(next, current) ? next : extend(next);
  };
  const recounted = recountedParts(before, after, context.catalog.systems);
  return extend([
    ...ids,
    ...shares
      .filter(({ partId }) => recounted.includes(partId))
      .flatMap(({ spaceIds }) => spaceIds),
  ]);
};
