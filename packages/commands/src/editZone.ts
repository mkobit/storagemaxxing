import type { SpaceId, ZoneId } from "@storagemaxxing/domain/Ids";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import type { Zone } from "@storagemaxxing/domain/Zone";
import { draftOf, type Draft } from "./CommandHandler";
import { findSpace, updateSpace } from "./editProject";
import { unknownTarget } from "./PlanFailure";

export const findZone = ({ zones }: Space, id: ZoneId): Zone | undefined =>
  zones.find((zone) => zone.id === id);

export const withZones = (
  project: Project,
  { id }: Space,
  zones: readonly Zone[],
): Draft => draftOf(updateSpace(project, id, (space) => ({ ...space, zones })));

/** Run `edit` for a zone that exists. */
export const editZone = (
  project: Project,
  { spaceId, zoneId }: { readonly spaceId: SpaceId; readonly zoneId: ZoneId },
  edit: (space: Space, zone: Zone) => Draft,
): Draft => {
  const space = findSpace(project, spaceId);
  if (space === undefined) return unknownTarget("space", spaceId);
  const zone = findZone(space, zoneId);
  return zone === undefined ? unknownTarget("zone", zoneId) : edit(space, zone);
};

/** Put `next` in the place of `zone`: none, one, or more zones. */
export const replaceZone = (
  project: Project,
  space: Space,
  zone: Zone,
  next: readonly Zone[],
): Draft =>
  withZones(
    project,
    space,
    space.zones.flatMap((item) => (item === zone ? next : [item])),
  );

export const withoutZoneRules = (
  project: Project,
  spaceId: SpaceId,
  zoneId: ZoneId,
): Project => ({
  ...project,
  rules: project.rules.filter(
    ({ scope }) =>
      scope.kind !== "zone" ||
      scope.spaceId !== spaceId ||
      scope.zoneId !== zoneId,
  ),
});
