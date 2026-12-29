import { zoneId as toZoneId } from "@storagemaxxing/domain/Ids";
import {
  outlineSpan,
  splitOutline,
  uniteOutlines,
  type Axis,
} from "@storagemaxxing/geometry/OutlineEdit";
import type { CommandHandlers } from "./CommandHandler";
import { findSpace } from "./editProject";
import { editZone, findZone, withoutZoneRules, withZones } from "./editZone";
import { failure, unknownTarget } from "./PlanFailure";
import { moveEdge } from "./zoneEdges";

const SIDES = {
  left: { axis: "x", end: "from" },
  right: { axis: "x", end: "to" },
  front: { axis: "y", end: "from" },
  back: { axis: "y", end: "to" },
} as const;

const axisOf = (across: "width" | "depth"): Axis =>
  across === "width" ? "x" : "y";

/** Actions that make zones quickly. They do not limit which zones can exist. */
export const zoneEdgeHandlers: Pick<
  CommandHandlers,
  "splitSpace" | "splitZone" | "moveZoneEdge" | "mergeZones"
> = {
  /** Two new zones cover the space. */
  splitSpace: (project, command, { newIds }) => {
    const { spaceId, across, at, names } = command;
    const space = findSpace(project, spaceId);
    if (space === undefined) return unknownTarget("space", spaceId);
    const spaceType = project.spaceTypes.find(
      (item) => item.id === space.spaceTypeId,
    );
    if (spaceType === undefined) {
      return unknownTarget("spaceType", space.spaceTypeId);
    }
    const parts = splitOutline(spaceType.outline, axisOf(across), at);
    if (parts === null) {
      return failure({ reason: "split-outside", spaceId, zoneId: null });
    }
    const ids = newIds(2);
    return withZones(project, space, [
      ...space.zones,
      ...parts.map((outline, index) => ({
        id: toZoneId(ids[index]),
        name: names[index],
        outline,
      })),
    ]);
  },

  /** The first part keeps the ID and the rules. The second part has no rule. */
  splitZone: (project, command, { newIds }) =>
    editZone(project, command, (space, zone) => {
      const { across, at, name } = command;
      const parts = splitOutline(zone.outline, axisOf(across), at);
      if (parts === null) {
        return failure({
          reason: "split-outside",
          spaceId: space.id,
          zoneId: zone.id,
        });
      }
      const [first, second] = parts;
      return withZones(project, space, [
        ...space.zones.map((item) =>
          item === zone ? { ...zone, outline: first } : item,
        ),
        { id: toZoneId(newIds(1)[0]), name, outline: second },
      ]);
    }),

  moveZoneEdge: (project, command) =>
    editZone(project, command, (space, zone) => {
      const { axis, end } = SIDES[command.side];
      const { zones, lost } = moveEdge(
        { zones: space.zones, rules: project.rules, spaceId: space.id },
        zone,
        { axis, at: outlineSpan(zone.outline, axis)[end] },
        command.to,
      );
      return lost.length > 0
        ? failure({
            reason: "zone-would-disappear",
            spaceId: space.id,
            zoneIds: lost,
          })
        : withZones(project, space, zones);
    }),

  /** The rules of the removed zone go away. */
  mergeZones: (project, { spaceId, keepZoneId, removeZoneId }) =>
    editZone(project, { spaceId, zoneId: keepZoneId }, (space, kept) => {
      const removed = findZone(space, removeZoneId);
      if (removed === undefined) return unknownTarget("zone", removeZoneId);
      const outline =
        kept === removed ? null : uniteOutlines(kept.outline, removed.outline);
      return outline === null
        ? failure({
            reason: "cannot-merge-zones",
            zoneIds: [keepZoneId, removeZoneId],
          })
        : withZones(
            withoutZoneRules(project, spaceId, removeZoneId),
            space,
            space.zones.flatMap((zone) => {
              if (zone === removed) return [];
              return zone === kept ? [{ ...kept, outline }] : [zone];
            }),
          );
    }),
};
